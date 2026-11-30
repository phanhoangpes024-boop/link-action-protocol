"""LAP for Blender: the open-ended parts. Any modifier, any property by its data path, keyframes, Poly Haven
assets, and the read pages that let an agent see everything (object detail, property lists).

Values still arrive as plain text in a link and are checked against Blender's own type information (RNA)
before anything happens, so a link can reach almost everything without being able to run code. Paths that
could touch files, scripts or drivers are refused.
"""
import json
import os
import re
import urllib.request

import bpy

from . import engine

# ---------------------------------------------------------------- RNA: types, paths, values
_PHYSICS = {'CLOTH', 'COLLISION', 'DYNAMIC_PAINT', 'EXPLODE', 'FLUID', 'OCEAN', 'PARTICLE_INSTANCE', 'PARTICLE_SYSTEM', 'SOFT_BODY', 'SURFACE'}
MOD_TYPES = [i.identifier for i in bpy.types.Modifier.bl_rna.properties['type'].enum_items
             if not i.identifier.startswith('GREASE_PENCIL') and i.identifier not in _PHYSICS and i.identifier != 'LINEART']
_MOD_CLASSES = {n.lower(): getattr(bpy.types, n) for n in dir(bpy.types) if n.endswith('Modifier')}
# Words in a property path that may reach files, code or other programs: never settable from a link.
DENY = ('filepath', 'directory', 'script', 'python', 'driver', 'expression', 'library', 'use_autopack', 'cache_file', 'image_user', 'packed')


def modifier_class(type_):
    return _MOD_CLASSES.get(type_.lower().replace('_', '') + 'modifier')


def norm_path(path):
    """modifiers[LAP bevel].width -> modifiers["LAP bevel"].width ; data.energy stays."""
    def fix(m):
        inner = m.group(1).strip()
        return f'[{inner}]' if re.fullmatch(r'-?\d+', inner) or inner[:1] in '"\'' else f'["{inner}"]'
    return re.sub(r'\[([^\]]*)\]', fix, str(path).strip())


def split_path(path):
    """'modifiers["A"].width' -> ('modifiers["A"]', 'width')."""
    depth = 0
    for i in range(len(path) - 1, -1, -1):
        c = path[i]
        if c == ']':
            depth += 1
        elif c == '[':
            depth -= 1
        elif c == '.' and depth == 0:
            return path[:i], path[i + 1:]
    return '', path


def denied(path):
    low = path.lower()
    return next((w for w in DENY if w in low), None)


def owner_and_prop(root, path):
    """Resolve a settable property under root. Returns (owner, prop_name, rna_prop) or raises ValueError."""
    path = norm_path(path)
    bad = denied(path)
    if bad:
        raise ValueError(f'paths with "{bad}" cannot be set from a link')
    head, name = split_path(path)
    try:
        owner = root.path_resolve(head) if head else root
    except ValueError:
        raise ValueError(f'"{head}" does not exist on {root.name if hasattr(root, "name") else root}')
    if owner is None or not hasattr(owner, 'bl_rna'):
        raise ValueError(f'"{head}" is not something with properties')
    prop = owner.bl_rna.properties.get(name)
    if prop is None:
        near = engine.closest(name, [p.identifier for p in owner.bl_rna.properties], 3)
        raise ValueError(f'"{name}" is not a property here' + (f'; did you mean {", ".join(near)}?' if near else ''))
    if prop.is_readonly and prop.type != 'POINTER':
        raise ValueError(f'"{name}" is read-only')
    return owner, name, prop


def convert(prop, raw):
    """Text from a link to a value Blender accepts for this property; raises ValueError."""
    t = prop.type
    s = str(raw).strip()
    if t == 'BOOLEAN':
        if s.lower() in ('1', 'yes', 'true', 'on'):
            return True
        if s.lower() in ('0', 'no', 'false', 'off'):
            return False
        raise ValueError('use yes or no')
    if t in ('INT', 'FLOAT'):
        n = getattr(prop, 'array_length', 0)
        if n:
            if prop.subtype in ('COLOR', 'COLOR_GAMMA') and engine._hex(s):
                from .build import srgb
                c = srgb(engine._hex(s))
                return tuple(c[:n])
            parts = [engine._num(p) for p in re.split(r'[/|]', s)]
            if None in parts or len(parts) not in (1, n):
                raise ValueError(f'needs {n} numbers like {"/".join(["0"] * n)}')
            vals = parts * n if len(parts) == 1 else parts
            if prop.subtype == 'EULER' or getattr(prop, 'unit', 'NONE') == 'ROTATION':
                import math
                vals = [math.radians(v) for v in vals]
            return tuple(int(v) if t == 'INT' else v for v in vals)
        x = engine._num(s)
        if x is None:
            raise ValueError('needs a number')
        if getattr(prop, 'unit', 'NONE') == 'ROTATION':
            import math
            x = math.radians(x)
        lo, hi = prop.hard_min, prop.hard_max
        x = min(max(x, lo), hi)
        return int(round(x)) if t == 'INT' else x
    if t == 'ENUM':
        items = [i.identifier for i in prop.enum_items]
        hit = next((i for i in items if i.lower() == s.lower()), None)
        if hit is None:
            raise ValueError(f'one of {", ".join(items[:14])}')
        return {hit} if prop.is_enum_flag else hit
    if t == 'POINTER':
        target = bpy.data.objects.get(s) if prop.fixed_type.identifier == 'Object' else None
        if prop.fixed_type.identifier == 'Material':
            target = bpy.data.materials.get(s)
        if target is None:
            raise ValueError(f'no {prop.fixed_type.identifier.lower()} named "{s}"')
        return target
    if t == 'STRING':
        if prop.subtype in ('FILE_PATH', 'DIR_PATH', 'FILE_NAME', 'BYTE_STRING'):
            raise ValueError('file paths cannot be set from a link')
        return s[:200]
    raise ValueError(f'{t.lower()} properties cannot be set from a link')


def root_of(scene, target):
    if target.lower() == 'scene':
        return scene
    if target.lower() == 'world':
        return scene.world
    return scene.objects.get(target)


def check_modifier(type_, params, objects):
    """Validate a modifier and its settings without creating it. Returns (TYPE, {name: raw}, [problems])."""
    t = type_.strip().upper()
    if t not in MOD_TYPES:
        near = engine.closest(type_, [m.lower() for m in MOD_TYPES], 3)
        return None, {}, [f'unknown modifier "{type_}"' + (f'; did you mean {", ".join(near)}?' if near else '')]
    cls = modifier_class(t)
    problems, ok = [], {}
    for k, raw in params.items():
        prop = cls.bl_rna.properties.get(k) if cls else None
        if prop is None or prop.is_readonly and prop.type != 'POINTER' or denied(k):
            near = engine.closest(k, [p.identifier for p in cls.bl_rna.properties], 2) if cls else []
            problems.append(f'{t.lower()} has no setting "{k}"' + (f'; did you mean {", ".join(near)}?' if near else ''))
            continue
        if prop.type == 'POINTER' and str(raw) not in objects:
            problems.append(f'no object named "{raw}" for {k}')
            continue
        if prop.type != 'POINTER':
            try:
                convert(prop, raw)
            except ValueError as exc:
                problems.append(f'{k}: {exc}')
                continue
        ok[k] = raw
    return t, ok, problems


# ---------------------------------------------------------------- read pages
def _fmt_value(v):
    try:
        if hasattr(v, '__len__') and not isinstance(v, str):
            return '/'.join(engine.fmt(x) for x in v)
        if isinstance(v, float):
            return engine.fmt(v)
        if hasattr(v, 'name'):
            return v.name
        return str(v)
    except Exception:
        return '?'


def props_text(owner, path_label, limit=150):
    """Settable properties of something, with current values: what set= paths an agent can use."""
    lines = [f'Properties of {path_label} (use them as path= in set: and keyframe:)']
    n = 0
    admin = {q.identifier for q in bpy.types.ID.bl_rna.properties} - {'name'}
    for p in owner.bl_rna.properties:
        if p.identifier in ('rna_type',) or p.identifier in admin or denied(p.identifier):
            continue
        if p.is_readonly and p.type != 'POINTER':
            continue
        try:
            val = getattr(owner, p.identifier)
        except Exception:
            continue
        extra = ''
        if p.type == 'ENUM':
            extra = ' [' + ', '.join(i.identifier for i in list(p.enum_items)[:10]) + ']'
        elif p.type in ('INT', 'FLOAT') and not getattr(p, 'array_length', 0):
            extra = f' [{engine.fmt(max(p.hard_min, -1e9))}..{engine.fmt(min(p.hard_max, 1e9))}]'
        elif p.type == 'POINTER':
            extra = f' ({p.fixed_type.identifier})'
        lines.append(f'- {p.identifier} = {_fmt_value(val)} : {p.type.lower()}{extra}')
        n += 1
        if n >= limit:
            break
    for coll in ('modifiers', 'material_slots', 'nodes', 'inputs'):
        if hasattr(owner, coll):
            items = list(getattr(owner, coll))[:40]
            if items:
                lines.append(f'{coll}: ' + ', '.join(f'{coll}["{getattr(i, "name", i)}"]' if hasattr(i, 'name') else f'{coll}[{k}]' for k, i in enumerate(items)))
    return '\n'.join(lines)


def object_text(ob):
    base, size = engine._base(ob)
    lines = [f'{ob.name}: {ob.type.lower()}' + (f', {ob["lap_kind"]} (ready-made, parts: {", ".join(engine.KITS[ob["lap_kind"]]["parts"])})' if ob.get('lap_kind') in engine.KITS else ''),
             f'base at {engine.fvec(base)}, size {engine.fvec(size)}',
             f'location {engine.fvec(ob.location)}, rotation {engine.fvec([round(__import__("math").degrees(a), 2) for a in ob.rotation_euler])} deg, scale {engine.fvec(ob.scale)}']
    if ob.parent:
        lines.append(f'parent: {ob.parent.name}')
    if ob.children:
        lines.append('children: ' + ', '.join(c.name for c in ob.children[:30]))
    if ob.type == 'MESH':
        me = ob.data
        lines.append(f'mesh: {len(me.vertices)} vertices, {len(me.polygons)} faces')
    if hasattr(ob.data, 'materials'):
        for i, m in enumerate(ob.data.materials):
            if not m:
                continue
            bits = []
            if m.node_tree:
                b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                if b:
                    for k in ('Base Color', 'Roughness', 'Metallic', 'Transmission Weight', 'Emission Strength'):
                        if k in b.inputs and not b.inputs[k].is_linked:
                            bits.append(f'{k} {_fmt_value(b.inputs[k].default_value)}')
            lines.append(f'material_slots[{i}]: {m.name}' + (f' ({"; ".join(bits)})' if bits else ''))
    for mod in ob.modifiers:
        props = []
        for p in mod.bl_rna.properties:
            if p.identifier in ('rna_type', 'name', 'type', 'show_expanded', 'is_override_data', 'persistent_uid', 'is_active', 'use_pin_to_last') or p.is_readonly:
                continue
            try:
                props.append(f'{p.identifier}={_fmt_value(getattr(mod, p.identifier))}')
            except Exception:
                pass
            if len(props) >= 12:
                break
        lines.append(f'modifiers["{mod.name}"] ({mod.type.lower()}): ' + ', '.join(props))
    if ob.type == 'LIGHT':
        lines.append(f'light: {ob.data.type.lower()}, energy {engine.fmt(ob.data.energy)}, color {_fmt_value(ob.data.color)}')
    if ob.type == 'CAMERA':
        lines.append(f'camera: lens {engine.fmt(ob.data.lens)} mm')
    if ob.animation_data and ob.animation_data.action:
        lines.append(f'animated: action {ob.animation_data.action.name}')
    lines.append(f'More: /props.txt?target={ob.name}  /props.txt?target={ob.name}&path=data')
    return '\n'.join(lines)


# ---------------------------------------------------------------- Poly Haven (CC0 assets)
CACHE = os.path.join(os.path.expanduser('~'), '.cache', 'lap_blender')
API = 'https://api.polyhaven.com'
UA = {'User-Agent': 'LAP-for-Blender/1.0 (+https://linkactionprotocol.com/blender)'}
ID_RE = re.compile(r'^[A-Za-z0-9_]{2,80}$')


def _get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()


def _download(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    if not url.startswith('https://dl.polyhaven.org/') and not url.startswith(API):
        raise ValueError('only Poly Haven downloads are allowed')
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    data = _get(url, timeout=90)
    if len(data) > 200 * 1024 * 1024:
        raise ValueError('file too large')
    tmp = dest + '.part'
    with open(tmp, 'wb') as f:
        f.write(data)
    os.replace(tmp, dest)
    return dest


def ensure_model(asset_id, res='1k'):
    """Download a Poly Haven model (glTF and its textures) once; returns the .gltf path."""
    if not ID_RE.match(asset_id):
        raise ValueError('bad asset id')
    files = json.loads(_get(f'{API}/files/{asset_id}'))
    g = (files.get('gltf') or {}).get(res, {}).get('gltf')
    if not g:
        raise ValueError(f'"{asset_id}" is not a Poly Haven model')
    root = os.path.join(CACHE, 'models', asset_id, res)
    main = _download(g['url'], os.path.join(root, os.path.basename(g['url'])))
    for rel, inc in (g.get('include') or {}).items():
        safe = os.path.normpath(rel)
        if safe.startswith('..') or os.path.isabs(safe):
            continue
        _download(inc['url'], os.path.join(root, safe))
    return main


def ensure_hdri(asset_id, res='1k'):
    if not ID_RE.match(asset_id):
        raise ValueError('bad asset id')
    files = json.loads(_get(f'{API}/files/{asset_id}'))
    h = (files.get('hdri') or {}).get(res, {}).get('hdr')
    if not h:
        raise ValueError(f'"{asset_id}" is not a Poly Haven HDRI')
    return _download(h['url'], os.path.join(CACHE, 'hdris', f'{asset_id}_{res}.hdr'))


def search_assets(kind, q, limit=30):
    """Poly Haven search for /assets.txt: kind models|hdris|textures, words matched in name, tags, categories."""
    kind = kind if kind in ('models', 'hdris', 'textures') else 'models'
    data = json.loads(_get(f'{API}/assets?t={kind}'))
    words = [w for w in engine.fold(q).split() if w]
    rows = []
    for aid, info in data.items():
        text = engine.fold(' '.join([aid, info.get('name', ''), ' '.join(info.get('tags', [])), ' '.join(info.get('categories', []))]))
        if all(w in text for w in words):
            dims = info.get('dimensions')
            rows.append((info.get('download_count', 0), aid, info.get('name', aid), dims))
    rows.sort(reverse=True)
    use = 'import:polyhaven,id=ID' if kind == 'models' else ('world:hdri=ID' if kind == 'hdris' else 'texture (not supported yet)')
    lines = [f'Poly Haven {kind} matching "{q}" (CC0). Use: {use}']
    for _, aid, name, dims in rows[:limit]:
        size = f', about {"/".join(engine.fmt(d / 1000) for d in dims)} m' if dims else ''
        lines.append(f'- {aid}: {name}{size}')
    if not rows:
        lines.append('(nothing found; try one simple word, like chair, plant, lamp)')
    return '\n'.join(lines)
