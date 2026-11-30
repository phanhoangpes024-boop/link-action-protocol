"""LAP for Blender: read an ops link, check it against the scene, describe it, summarize the scene.

Shared by the add-on (the live scene) and the preview runner (a background Blender working on a copy),
so both reach the same result for the same link. Nothing here changes the scene (INV-1): it only reads.
The vocabulary comes from ops.json, the one source that the public guide is generated from too (INV-9).
"""
import difflib
import hashlib
import json
import os
import re
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, 'ops.json'), encoding='utf-8') as _f:
    SPEC = json.load(_f)

VERSION = SPEC['version']
LIM = SPEC['limits']
OPS = SPEC['ops']
SHAPES = SPEC['shapes']
KITS = SPEC['kits']
PRESETS = SPEC['presets']
COLORS = SPEC['colors']
SKIES = SPEC['skies']
LIGHT_KINDS = ('sun', 'point', 'spot', 'area')
MOTIONS = ('spin', 'bounce', 'float')

# Names people read on the preview page. Codes stay English in links (PROTOCOL 3.4).
VI = {
    'cube': 'khối hộp', 'sphere': 'quả cầu', 'cylinder': 'khối trụ', 'cone': 'khối nón', 'torus': 'vòng xuyến',
    'plane': 'mặt phẳng', 'monkey': 'đầu khỉ Suzanne', 'text': 'chữ 3D',
    'table': 'cái bàn', 'chair': 'cái ghế', 'stool': 'ghế đẩu', 'sofa': 'ghế sofa', 'bed': 'cái giường',
    'shelf': 'kệ sách', 'lamp': 'đèn cây', 'laptop': 'laptop', 'mug': 'cốc', 'plant': 'chậu cây',
    'tree': 'cái cây', 'rock': 'tảng đá', 'room': 'căn phòng',
    'plastic': 'nhựa', 'matte': 'sơn mờ', 'wood': 'gỗ sáng', 'oak': 'gỗ sồi', 'walnut': 'gỗ óc chó', 'metal': 'thép xước',
    'chrome': 'crom gương', 'gold': 'vàng', 'copper': 'đồng', 'glass': 'kính trong', 'concrete': 'bê tông',
    'marble': 'đá cẩm thạch', 'fabric': 'vải', 'leather': 'da', 'rubber': 'cao su đen', 'ceramic': 'gốm men', 'glow': 'phát sáng',
    'sun': 'mặt trời', 'point': 'đèn điểm', 'spot': 'đèn rọi', 'area': 'đèn mảng',
    'day': 'trời sáng', 'sunset': 'hoàng hôn', 'night': 'ban đêm', 'studio': 'ánh sáng studio', 'white': 'nền trắng',
    'spin': 'xoay tròn', 'bounce': 'nảy lên xuống', 'float': 'lơ lửng',
}


def fold(text):
    """Case- and accent-insensitive key: "Ghế Gỗ" and "ghe go" match."""
    s = unicodedata.normalize('NFD', str(text)).replace('đ', 'd').replace('Đ', 'D')
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower().strip()


def closest(word, options, n=1):
    keys = {fold(o): o for o in options}
    found = difflib.get_close_matches(fold(word), list(keys), n=n, cutoff=0.5)
    return [keys[k] for k in found]


def fmt(x):
    """Short number: 1.5, 2, -0.25."""
    x = round(float(x), 3)
    return str(int(x)) if x == int(x) else ('%g' % x)


def fvec(v):
    return '/'.join(fmt(c) for c in v)


# ---------------------------------------------------------------- issues
class Issues(list):
    """Each issue: code, step (1-based, 0 for the whole link), param, value, message {en, vi}, severity, fix."""

    def add(self, code, step, param, value, en, vi, severity='error', fix=None):
        self.append({'code': code, 'step': step, 'param': param, 'value': value, 'message': {'en': en, 'vi': vi},
                     'severity': severity, **({'fix': fix} if fix else {})})

    @property
    def errors(self):
        return [i for i in self if i['severity'] == 'error']


# ---------------------------------------------------------------- parse
def split_steps(text):
    return [p.strip() for p in re.split(r'[;\n]+', text or '') if p.strip()]


def parse(text, issues):
    """Split "op:target,key=value,...;..." into raw steps. Never raises; problems go to issues."""
    steps = []
    if len(text or '') > LIM['link_chars']:
        issues.add('too_long', 0, 'ops', len(text), f"The link is longer than {LIM['link_chars']} characters.",
                   f"Link dài quá {LIM['link_chars']} ký tự.")
    for raw in split_steps(text)[:LIM['steps'] + 1]:
        n = len(steps) + 1
        if n > LIM['steps']:
            issues.add('too_many_steps', 0, 'ops', n, f"Only the first {LIM['steps']} steps are used.",
                       f"Chỉ dùng {LIM['steps']} bước đầu.", 'warning')
            break
        op, _, rest = raw.partition(':')
        op = op.strip().lower()
        tokens = [t.strip() for t in rest.split(',')]
        target = tokens.pop(0) if tokens and '=' not in tokens[0] else ''
        params = {}
        for t in tokens:
            if not t:
                continue
            k, eq, v = t.partition('=')
            k = k.strip().lower()
            if not eq or not k:
                issues.add('bad_param', n, k or t, t, f'Write "{t}" as key=value.', f'Viết "{t}" theo dạng khóa=giá trị.')
                continue
            params[k] = v.strip()
        steps.append({'n': n, 'raw': raw, 'op': op, 'target': target.strip(), 'params': params})
    return steps


# ---------------------------------------------------------------- values
def _num(v):
    try:
        x = float(str(v).strip())
    except ValueError:
        return None
    return x if x == x and abs(x) != float('inf') else None


def _vec(v, n_default_z=True):
    parts = [p for p in re.split(r'[/|]', str(v).strip()) if p.strip() != '']
    if not 1 <= len(parts) <= 3:
        return None
    nums = [_num(p) for p in parts]
    if any(x is None for x in nums):
        return None
    if len(nums) == 1:
        return None
    if len(nums) == 2:
        nums.append(0.0)
    return nums


def _hex(v):
    s = str(v).strip().lower().lstrip('#')
    if s in COLORS:
        return COLORS[s]
    if re.fullmatch(r'[0-9a-f]{6}', s):
        return s
    if re.fullmatch(r'[0-9a-f]{3}', s):
        return ''.join(c * 2 for c in s)
    return None


NAME_RE = re.compile(r"[^\w .\-]", re.UNICODE)


def clean_name(v):
    return NAME_RE.sub('', str(v)).strip()[:LIM['name_chars']]


# ---------------------------------------------------------------- scene snapshot (read-only)
def snapshot(scene):
    """What validation needs to know about the scene: names, types, kinds, selection."""
    objs = {}
    for ob in scene.objects:
        objs[ob.name] = {
            'type': ob.type,
            'kind': ob.get('lap_kind', ''),
            'selected': bool(ob.select_get()) if hasattr(ob, 'select_get') else False,
            'materials': hasattr(ob.data, 'materials') if ob.data is not None else False,
        }
    return {'objects': objs, 'camera': scene.camera.name if scene.camera else ''}


# ---------------------------------------------------------------- validate
class Resolver:
    """Resolves object names in a link: exact, then case- and accent-insensitive, then suggestions.
    Objects added earlier in the same link count, under the name they will really get."""

    def __init__(self, snap):
        self.objs = dict(snap['objects'])
        self.alias = {}

    def unique(self, wanted):
        base = clean_name(wanted) or 'Object'
        name, i = base, 2
        while name in self.objs:
            name, i = f'{base}{i}', i + 1
        return name

    def register(self, wanted, real, info):
        self.objs[real] = info
        if wanted:
            self.alias[fold(wanted)] = real

    def find(self, name):
        if not name:
            return None, []
        key = fold(name)
        if key in self.alias:
            return self.alias[key], []
        if name in self.objs:
            return name, []
        hits = [o for o in self.objs if fold(o) == key]
        if len(hits) == 1:
            return hits[0], []
        return None, closest(name, self.objs, 3)


def _fix(step, old, new):
    """The step's text with one value replaced: used to build a corrected link (INV-5)."""
    return step['raw'].replace(old, new, 1) if old else step['raw']


def _points(text, n):
    """'0/0|4/0|2/3' -> [[0,0],[4,0],[2,3]]; None when malformed."""
    out = []
    for part in [p for p in str(text).split('|') if p.strip()]:
        nums = [_num(x) for x in part.split('/')]
        if len(nums) != n or None in nums:
            return None
        out.append(nums)
    return out


def _faces(text):
    out = []
    for part in [p for p in str(text).split('|') if p.strip()]:
        try:
            out.append([int(x) for x in part.split('.')])
        except ValueError:
            return None
    return out


def validate(text, snap, issues=None, scene=None):
    """Parse and check a link against a scene snapshot. Returns (steps, issues, fixed_ops).
    Each usable step carries typed values in step['v'] and resolved object names in step['obj'].
    With scene (main thread only), open-ended steps (modifier, set, keyframe) are also checked against
    Blender's own type information."""
    issues = issues if issues is not None else Issues()
    raw_steps = parse(text, issues)
    res = Resolver(snap)
    added = 0
    out = []
    fixes = {}

    def err(step, code, param, value, en, vi, fix=None, severity='error'):
        issues.add(code, step['n'], param, value, en, vi, severity, fix)
        if fix:
            fixes[step['n']] = fix

    for s in raw_steps:
        op = s['op']
        if op not in OPS:
            sug = closest(op, OPS)
            err(s, 'unknown_op', 'ops', op, f'Unknown operation "{op}".' + (f' Did you mean "{sug[0]}"?' if sug else ''),
                f'Không có thao tác "{op}".' + (f' Ý bạn là "{sug[0]}"?' if sug else ''), _fix(s, op, sug[0]) if sug else None)
            continue
        spec = OPS[op]
        declared = spec['params']
        for k in list(s['params']):
            if k not in declared and not spec.get('free'):
                sug = closest(k, declared)
                err(s, 'unknown_param', k, s['params'][k], f'"{op}" has no "{k}".' + (f' Did you mean "{sug[0]}"?' if sug else ''),
                    f'"{op}" không có "{k}".' + (f' Ý bạn là "{sug[0]}"?' if sug else ''),
                    _fix(s, k + '=', sug[0] + '=') if sug else None, 'warning')
                del s['params'][k]
        v = {}
        ok = True
        for k, typ in declared.items():
            if k not in s['params']:
                continue
            got, good = _typed(s, k, typ, s['params'][k], res, err)
            if good:
                v[k] = got
            elif typ not in ('number', 'unit', 'int'):
                ok = False
        s['v'] = v

        # Target: a shape or kit, a light kind, an object, or nothing.
        t = s['target']
        if op == 'add':
            kind = t.lower()
            if kind not in SHAPES and kind not in KITS:
                sug = closest(kind or '?', list(SHAPES) + list(KITS))
                err(s, 'unknown_shape', 'ops', t, f'Cannot add "{t}". Shapes: {", ".join(SHAPES)}. Ready-made: {", ".join(KITS)}.',
                    f'Không thêm được "{t}". Hình: {", ".join(SHAPES)}. Đồ dựng sẵn: {", ".join(KITS)}.',
                    _fix(s, t, sug[0]) if sug and t else None)
                continue
            if kind == 'text' and not v.get('text'):
                err(s, 'missing_param', 'text', '', 'add:text needs text=.', 'add:text cần text=.')
                continue
            if kind == 'profile':
                pts = _points(v.get('points', ''), 2)
                if not pts or len(pts) < 3 or len(pts) > LIM['verts_max']:
                    err(s, 'bad_value', 'points', v.get('points', ''), 'profile needs points=x/y|x/y|x/y (at least 3).', 'profile cần points=x/y|x/y|x/y (ít nhất 3 điểm).')
                    continue
                v['_points'] = pts
            if kind == 'mesh':
                verts, faces = _points(v.get('verts', ''), 3), _faces(v.get('faces', ''))
                if not verts or len(verts) < 3 or len(verts) > LIM['verts_max']:
                    err(s, 'bad_value', 'verts', v.get('verts', ''), 'mesh needs verts=x/y/z|x/y/z|x/y/z.', 'mesh cần verts=x/y/z|x/y/z|x/y/z.')
                    continue
                if faces is None or len(faces) > LIM['faces_max'] or any(len(f) < 3 or min(f) < 0 or max(f) >= len(verts) for f in faces):
                    err(s, 'bad_value', 'faces', v.get('faces', ''), f'faces=0.1.2|... with vertex numbers from 0 to {len(verts) - 1}.', f'faces=0.1.2|... với số đỉnh từ 0 đến {len(verts) - 1}.')
                    continue
                v['_verts'], v['_faces'] = verts, faces
            added += 1
            if added > LIM['objects_added']:
                err(s, 'too_many_objects', 'ops', added, f"At most {LIM['objects_added']} new objects per link.",
                    f"Mỗi link thêm tối đa {LIM['objects_added']} vật thể.")
                continue
            wanted = v.get('name') or (kind.capitalize() if kind != 'text' else 'Text')
            real = res.unique(wanted)
            if v.get('name') and real != clean_name(v['name']):
                err(s, 'name_taken', 'name', v['name'], f'"{v["name"]}" already exists; the new one will be "{real}".',
                    f'Đã có "{v["name"]}"; vật mới sẽ tên "{real}".', severity='warning')
            res.register(wanted, real, {'type': 'FONT' if kind == 'text' else 'MESH', 'kind': kind, 'selected': False, 'materials': True})
            s['kind'], s['new'] = kind, real
        elif op == 'light':
            kind = (t or 'point').lower()
            if kind not in LIGHT_KINDS:
                sug = closest(kind, LIGHT_KINDS)
                err(s, 'unknown_light', 'ops', t, f'Light kinds: {", ".join(LIGHT_KINDS)}.', f'Loại đèn: {", ".join(LIGHT_KINDS)}.',
                    _fix(s, t, sug[0]) if sug else None)
                continue
            real = res.unique(v.get('name') or kind.capitalize())
            res.register(v.get('name') or '', real, {'type': 'LIGHT', 'kind': kind, 'selected': False, 'materials': False})
            s['kind'], s['new'] = kind, real
        elif op == 'camera':
            if t.lower() == 'auto':
                s['auto'] = True
                s['cam'] = snap['camera'] or res.alias.get('camera') or None
            else:
                found, _ = res.find(t) if t else (snap['camera'] or None, [])
                if found and res.objs.get(found, {}).get('type') != 'CAMERA':
                    err(s, 'not_camera', 'ops', t, f'"{found}" is not a camera.', f'"{found}" không phải camera.')
                    continue
                s['cam'] = found
                if not found:
                    real = res.unique(t or 'Camera')
                    res.register(t or 'camera', real, {'type': 'CAMERA', 'kind': '', 'selected': False, 'materials': False})
                    s['new'] = real
        elif op == 'world':
            if 'hdri' in v and not re.fullmatch(r'[A-Za-z0-9_]{2,80}', v['hdri']):
                err(s, 'bad_value', 'hdri', v['hdri'], 'hdri= is a Poly Haven HDRI id like kloofendal_48d_partly_cloudy_puresky.', 'hdri= là mã HDRI của Poly Haven.')
                continue
        elif op == 'import':
            if t.lower() != 'polyhaven':
                err(s, 'bad_value', 'ops', t, 'import:polyhaven,id=... is the only source for now.', 'Hiện chỉ có import:polyhaven,id=...')
                continue
            if not re.fullmatch(r'[A-Za-z0-9_]{2,80}', v.get('id', '')):
                err(s, 'missing_param', 'id', v.get('id', ''), 'import needs id= from /assets.txt.', 'import cần id= lấy từ /assets.txt.')
                continue
            real = res.unique(v.get('name') or v['id'].replace('_', ' ').title().replace(' ', ''))
            res.register(v.get('name') or '', real, {'type': 'EMPTY', 'kind': 'import', 'selected': False, 'materials': False})
            s['new'] = real
        elif op == 'set' and t.lower() in ('scene', 'world'):
            if not v.get('path') or 'value' not in v:
                err(s, 'missing_param', 'path', '', 'set needs path= and value=.', 'set cần path= và value=.')
                continue
            s['root'] = t.lower()
            if scene is not None and not _rna_ok(s, scene, t.lower(), v, err):
                continue
        else:
            if not t:
                err(s, 'missing_target', 'ops', '', f'"{op}" needs an object name, like {op}:Box.', f'"{op}" cần tên vật thể, ví dụ {op}:Box.')
                continue
            if t.lower() == 'selected':
                names = [n for n, o in res.objs.items() if o.get('selected')]
                if not names:
                    err(s, 'nothing_selected', 'ops', t, 'Nothing is selected in Blender.', 'Trong Blender chưa chọn vật thể nào.')
                    continue
                s['obj'] = names
            else:
                found, sug = res.find(t)
                if not found:
                    err(s, 'unknown_object', 'ops', t, f'No object named "{t}".' + (f' Did you mean "{sug[0]}"?' if sug else ''),
                        f'Không có vật thể tên "{t}".' + (f' Ý bạn là "{sug[0]}"?' if sug else ''), _fix(s, t, sug[0]) if sug else None)
                    continue
                s['obj'] = [found]
            infos = [res.objs[n] for n in s['obj']]
            if op in ('bevel', 'smooth', 'array', 'mirror') and any(i['type'] != 'MESH' for i in infos):
                err(s, 'not_mesh', 'ops', t, f'"{op}" works on mesh objects only.', f'"{op}" chỉ dùng cho vật thể dạng lưới (mesh).')
                continue
            if op == 'cut':
                other = v.get('with')
                if not other or other in s['obj'] or res.objs.get(other, {}).get('type') != 'MESH' or any(i['type'] != 'MESH' for i in infos):
                    err(s, 'bad_value', 'with', other or '', 'cut needs with=another mesh object, like cut:Wall,with=Door.', 'cut cần with=một vật thể lưới khác, ví dụ cut:Wall,with=Door.')
                    continue
                if v.get('mode', 'difference').lower() not in ('difference', 'union', 'intersect'):
                    err(s, 'bad_value', 'mode', v['mode'], 'mode is difference, union or intersect.', 'mode là difference, union hoặc intersect.')
                    continue
            if op == 'modifier':
                if any(i['type'] != 'MESH' for i in infos):
                    err(s, 'not_mesh', 'ops', t, 'modifier works on mesh objects.', 'modifier chỉ dùng cho vật thể lưới.')
                    continue
                if not v.get('type'):
                    err(s, 'missing_param', 'type', '', 'modifier needs type=, like type=solidify.', 'modifier cần type=, ví dụ type=solidify.')
                    continue
                free = {k: val for k, val in s['params'].items() if k not in declared}
                from . import extra
                mtype, good, problems = extra.check_modifier(v['type'], free, set(res.objs))
                for msg in problems:
                    err(s, 'bad_value', 'type', v['type'], msg, msg)
                if mtype is None or problems:
                    continue
                s['mod'] = (mtype, good)
            if op in ('set', 'keyframe'):
                if not v.get('path') or (op == 'set' and 'value' not in v):
                    err(s, 'missing_param', 'path', '', f'{op} needs path=' + (' and value=.' if op == 'set' else '.'), f'{op} cần path=' + (' và value=.' if op == 'set' else '.'))
                    continue
                if scene is not None and s['obj'][0] in scene.objects and not _rna_ok(s, scene, s['obj'][0], v, err):
                    continue
            if op == 'material' and not all(i['materials'] for i in infos):
                err(s, 'no_material', 'ops', t, f'"{t}" cannot have a material.', f'"{t}" không gắn vật liệu được.')
                continue
            if op == 'material' and 'part' in v:
                kind = infos[0].get('kind')
                parts = KITS.get(kind, {}).get('parts', [])
                if v['part'] not in parts:
                    sug = closest(v['part'], parts) if parts else []
                    err(s, 'unknown_part', 'part', v['part'],
                        f'"{t}" has no part "{v["part"]}".' + (f' Parts: {", ".join(parts)}.' if parts else ' Only ready-made objects have parts.'),
                        f'"{t}" không có phần "{v["part"]}".' + (f' Các phần: {", ".join(parts)}.' if parts else ' Chỉ đồ dựng sẵn mới có các phần.'),
                        _fix(s, v['part'], sug[0]) if sug else None)
                    continue
            if op == 'rename':
                if not v.get('to'):
                    err(s, 'missing_param', 'to', '', 'rename needs to=.', 'rename cần to=.')
                    continue
                real = res.unique(v['to'])
                res.objs[real] = res.objs.pop(s['obj'][0])
                res.alias[fold(v['to'])] = real
                res.alias[fold(t)] = real
                s['new'] = real
            if op == 'copy':
                real = res.unique(v.get('name') or s['obj'][0])
                res.register(v.get('name') or '', real, dict(res.objs[s['obj'][0]], selected=False))
                s['new'] = real
            if op == 'delete':
                for n in s['obj']:
                    res.objs.pop(n, None)
            if op in ('move', 'rotate') and 'to' not in v and 'by' not in v:
                err(s, 'missing_param', 'to', '', f'{op} needs to= or by=.', f'{op} cần to= hoặc by=.')
                continue
            if op == 'resize' and 'size' not in v and 'factor' not in v:
                err(s, 'missing_param', 'size', '', 'resize needs size= or factor=.', 'resize cần size= hoặc factor=.')
                continue
            if op == 'animate' and 'motion' not in v:
                v['motion'] = 'spin'
        if not ok:
            continue
        out.append(s)

    fixed = None
    if fixes:
        fixed = ';'.join(fixes.get(s['n'], s['raw']) for s in raw_steps)
    return out, issues, fixed


def _typed(step, key, typ, raw, res, err):
    """Turn one parameter into its typed value. Returns (value, ok). Out-of-range values are clamped
    with a warning; unusable values are errors."""
    op = step['op']
    if typ in ('number', 'unit', 'int'):
        x = _num(raw)
        if x is None:
            err(step, 'bad_value', key, raw, f'{key}= needs a number.', f'{key}= cần một con số.')
            return None, False
        lo, hi = {'unit': (0, 1), 'int': (0, 1000)}.get(typ, (-LIM['coord_max'], LIM['coord_max']))
        if key == 'frame':
            lo, hi = -100000, 1000000
        elif key == 'levels':
            lo, hi = 1, LIM['subdiv_levels']
        elif key == 'count':
            lo, hi = 1, LIM['array_count']
        elif key == 'segments':
            lo, hi = 1, 8
        elif key in ('width', 'size', 'factor'):
            lo, hi = 0.001, LIM['size_max']
        elif key == 'seconds':
            lo, hi = 0.5, LIM['seconds_max']
        elif key == 'lens':
            lo, hi = 8, 300
        elif key in ('power', 'strength', 'glow'):
            lo, hi = 0, 100000
        elif key == 'hour':
            lo, hi = 0, 24
        y = min(max(x, lo), hi)
        if y != x:
            err(step, 'out_of_range', key, raw, f'{key} must be between {fmt(lo)} and {fmt(hi)}; using {fmt(y)}.',
                f'{key} phải từ {fmt(lo)} đến {fmt(hi)}; dùng {fmt(y)}.', severity='warning')
        return (int(round(y)) if typ == 'int' or key in ('levels', 'count', 'segments') else y), True
    if typ == 'vec':
        vec = _vec(raw)
        if vec is None:
            err(step, 'bad_value', key, raw, f'{key}= is x/y/z in meters, like 1/0/0.5.', f'{key}= là x/y/z (mét), ví dụ 1/0/0.5.')
            return None, False
        clamped = [min(max(c, -LIM['coord_max']), LIM['coord_max']) for c in vec]
        return clamped, True
    if typ == 'size':
        vec = _vec(raw)
        if vec is None:
            x = _num(raw)
            if x is None or x <= 0:
                err(step, 'bad_value', key, raw, 'size= is one number or w/d/h in meters.', 'size= là một số hoặc rộng/sâu/cao (mét).')
                return None, False
            return min(max(x, LIM['size_min']), LIM['size_max']), True
        return [min(max(abs(c), 0), LIM['size_max']) for c in vec], True
    if typ == 'color':
        h = _hex(raw)
        if h is None:
            sug = closest(raw, COLORS)
            err(step, 'unknown_color', key, raw, f'Unknown color "{raw}". Use a name ({", ".join(list(COLORS)[:8])}...) or 6 hex digits.',
                f'Không hiểu màu "{raw}". Dùng tên màu hoặc 6 chữ số hex.', _fix(step, raw, sug[0]) if sug else None, 'warning')
            return None, False
        return h, True
    if typ == 'preset':
        p = str(raw).strip().lower()
        if p not in PRESETS:
            sug = closest(p, PRESETS)
            err(step, 'unknown_preset', key, raw, f'Unknown material "{raw}". Materials: {", ".join(PRESETS)}.',
                f'Không có vật liệu "{raw}". Các vật liệu: {", ".join(PRESETS)}.', _fix(step, raw, sug[0]) if sug else None, 'warning')
            return None, False
        return p, True
    if typ == 'name':
        n = clean_name(raw)
        if not n:
            err(step, 'bad_value', key, raw, 'Names use letters, digits, spaces, - and _.', 'Tên chỉ gồm chữ, số, khoảng trắng, - và _.')
            return None, False
        return n, True
    if typ == 'text':
        return str(raw)[:LIM['text_chars']], True
    if typ == 'aim':
        vec = _vec(raw)
        if vec is not None:
            return vec, True
        found, sug = res.find(raw)
        if not found:
            err(step, 'unknown_object', key, raw, f'No object named "{raw}" to aim at.' + (f' Did you mean "{sug[0]}"?' if sug else ''),
                f'Không có vật thể "{raw}" để hướng tới.' + (f' Ý bạn là "{sug[0]}"?' if sug else ''), _fix(step, raw, sug[0]) if sug else None)
            return None, False
        return found, True
    if typ == 'object':
        found, sug = res.find(raw)
        if not found:
            err(step, 'unknown_object', key, raw, f'No object named "{raw}".' + (f' Did you mean "{sug[0]}"?' if sug else ''),
                f'Không có vật thể tên "{raw}".' + (f' Ý bạn là "{sug[0]}"?' if sug else ''), _fix(step, raw, sug[0]) if sug else None)
            return None, False
        return found, True
    if typ == 'axis':
        a = str(raw).strip().lower()
        if a not in ('x', 'y', 'z'):
            err(step, 'bad_value', key, raw, 'axis is x, y or z.', 'axis là x, y hoặc z.')
            return None, False
        return a, True
    if typ == 'sky':
        k = str(raw).strip().lower()
        if k not in SKIES:
            sug = closest(k, SKIES)
            err(step, 'unknown_sky', key, raw, f'Skies: {", ".join(SKIES)}.', f'Các kiểu trời: {", ".join(SKIES)}.', _fix(step, raw, sug[0]) if sug else None)
            return None, False
        return k, True
    if typ == 'motion':
        k = str(raw).strip().lower()
        if k not in MOTIONS:
            err(step, 'bad_value', key, raw, f'motion is {", ".join(MOTIONS)}.', f'motion là {", ".join(MOTIONS)}.')
            return None, False
        return k, True
    if typ == 'part':
        return str(raw).strip().lower(), True
    return raw, True


def _rna_ok(s, scene, target, v, err):
    """Check set/keyframe paths and values against the real property (main thread only)."""
    from . import extra
    root = extra.root_of(scene, target)
    if root is None:
        return True
    try:
        owner, name, prop = extra.owner_and_prop(root, v['path'])
        if 'value' in v:
            extra.convert(prop, v['value'])
    except ValueError as exc:
        err(s, 'bad_value', 'path', v['path'], f'{v["path"]}: {exc}. See /props.txt?target={target}.', f'{v["path"]}: {exc}. Xem /props.txt?target={target}.')
        return False
    return True


# ---------------------------------------------------------------- describe
def _look(v, lang):
    bits = []
    if v.get('preset') or v.get('material'):
        p = v.get('preset') or v.get('material')
        bits.append(VI.get(p, p) if lang == 'vi' else PRESETS[p]['en'])
    if v.get('color'):
        bits.append(('màu #' if lang == 'vi' else 'color #') + v['color'])
    for k, vi_label in (('rough', 'độ nhám'), ('metal', 'kim loại'), ('glow', 'phát sáng')):
        if k in v:
            bits.append(f"{vi_label if lang == 'vi' else k} {fmt(v[k])}")
    return ', '.join(bits)


def describe(s, lang='vi'):
    """One line a person can check: what this step will do."""
    op, v = s['op'], s.get('v', {})
    vi = lang == 'vi'
    names = ', '.join(s.get('obj') or [])
    where = lambda key: f" {'tại' if vi else 'at'} {fvec(v[key])}" if key in v else ''
    if op == 'add':
        kind = s['kind']
        what = (VI.get(kind, kind) if vi else (SHAPES.get(kind) or KITS.get(kind))['en'].split(':')[0].split(',')[0])
        if kind == 'profile':
            what = (f'khối đùn từ {len(v["_points"])} điểm' if vi else f'an outline of {len(v["_points"])} points extruded')
        elif kind == 'mesh':
            what = (f'lưới {len(v["_verts"])} đỉnh, {len(v["_faces"])} mặt' if vi else f'a mesh of {len(v["_verts"])} vertices and {len(v["_faces"])} faces')
        size = f", {'cỡ' if vi else 'size'} {fvec(v['size']) if isinstance(v['size'], list) else fmt(v['size'])} m" if 'size' in v else ''
        look = _look(v, lang)
        text = f' "{v["text"]}"' if v.get('text') else ''
        return (f'Thêm {what}{text} "{s["new"]}"' if vi else f'Add {what}{text} "{s["new"]}"') + where('at') + size + (f', {look}' if look else '')
    if op == 'move':
        return (f'Dời {names} ' if vi else f'Move {names} ') + (f"{'tới' if vi else 'to'} {fvec(v['to'])}" if 'to' in v else f"{'thêm' if vi else 'by'} {fvec(v['by'])}")
    if op == 'rotate':
        return (f'Xoay {names} ' if vi else f'Rotate {names} ') + (f"{'thành' if vi else 'to'} {fvec(v['to'])}°" if 'to' in v else f"{'thêm' if vi else 'by'} {fvec(v['by'])}°")
    if op == 'resize':
        if 'size' in v:
            sz = fvec(v['size']) if isinstance(v['size'], list) else fmt(v['size'])
            return f'Đổi cỡ {names} thành {sz} m' if vi else f'Resize {names} to {sz} m'
        return f'Phóng {names} lên {fmt(v["factor"])} lần' if vi else f'Scale {names} by {fmt(v["factor"])}'
    if op == 'material':
        part = f" ({'phần' if vi else 'part'} {v['part']})" if v.get('part') else ''
        return (f'Đổi vật liệu {names}{part}: ' if vi else f'Material of {names}{part}: ') + (_look(v, lang) or '-')
    if op == 'bevel':
        return f'Bo cạnh {names}' + (f" {fmt(v['width'])} m" if 'width' in v else '') if vi else f'Round the edges of {names}'
    if op == 'smooth':
        return f'Làm mịn {names} (mức {v.get("levels", 2)})' if vi else f'Smooth {names} (level {v.get("levels", 2)})'
    if op == 'array':
        return (f'Nhân {names} thành {v.get("count", 3)} bản' if vi else f'Repeat {names} {v.get("count", 3)} times') + (f", {'cách nhau' if vi else 'offset'} {fvec(v['offset'])}" if 'offset' in v else '')
    if op == 'mirror':
        return f'Đối xứng {names} theo trục {v.get("axis", "x")}' if vi else f'Mirror {names} on {v.get("axis", "x")}'
    if op == 'copy':
        return (f'Nhân bản {names} thành "{s["new"]}"' if vi else f'Copy {names} as "{s["new"]}"') + where('to') + (f" {'dời' if vi else 'by'} {fvec(v['by'])}" if 'by' in v else '')
    if op == 'rename':
        return f'Đổi tên {names} thành "{s["new"]}"' if vi else f'Rename {names} to "{s["new"]}"'
    if op == 'delete':
        return f'Xóa {names}' if vi else f'Delete {names}'
    if op == 'light':
        kind = s['kind']
        extra = []
        if 'power' in v:
            extra.append(f"{'công suất' if vi else 'power'} {fmt(v['power'])}")
        if 'hour' in v:
            extra.append(f"{'lúc' if vi else 'at'} {fmt(v['hour'])}h")
        if 'aim' in v:
            extra.append(f"{'hướng về' if vi else 'aimed at'} {v['aim'] if isinstance(v['aim'], str) else fvec(v['aim'])}")
        return (f'Thêm {VI[kind]} "{s["new"]}"' if vi else f'Add {kind} light "{s["new"]}"') + where('at') + (', ' + ', '.join(extra) if extra else '')
    if op == 'camera':
        if s.get('auto'):
            return 'Đặt camera nhìn toàn cảnh' if vi else 'Frame everything with the camera'
        name = s.get('cam') or s.get('new')
        extra = []
        if 'look' in v:
            extra.append(f"{'nhìn về' if vi else 'looking at'} {v['look'] if isinstance(v['look'], str) else fvec(v['look'])}")
        if 'lens' in v:
            extra.append(f"{'ống kính' if vi else 'lens'} {fmt(v['lens'])} mm")
        return (f'Camera "{name}"' if not s.get('new') else (f'Thêm camera "{name}"' if vi else f'Add camera "{name}"')) + where('at') + (', ' + ', '.join(extra) if extra else '')
    if op == 'world':
        if 'hdri' in v:
            return f'Bầu trời HDRI Poly Haven: {v["hdri"]}' if vi else f'Poly Haven HDRI sky: {v["hdri"]}'
        if 'sky' in v:
            return f'Bầu trời: {VI[v["sky"]]}' if vi else f'Sky: {SKIES[v["sky"]]["en"]}'
        return (f'Nền: ' if vi else 'Background: ') + _look(v, lang)
    if op == 'animate':
        return (f'Cho {names} {VI[v["motion"]]}' if vi else f'Animate {names}: {v["motion"]}') + f' ({fmt(v.get("seconds", 4))} s)'
    if op == 'cut':
        mode = v.get('mode', 'difference').lower()
        if mode == 'difference':
            return f'Khoét {v["with"]} ra khỏi {names}' if vi else f'Cut {v["with"]} out of {names}'
        return f'Ghép {names} với {v["with"]} ({mode})' if vi else f'Combine {names} with {v["with"]} ({mode})'
    if op == 'modifier':
        mtype, good = s.get('mod', (v.get('type', '?'), {}))
        more = ', '.join(f'{k}={val}' for k, val in good.items())
        return (f'Thêm modifier {mtype.lower()} cho {names}' if vi else f'Add a {mtype.lower()} modifier to {names}') + (f' ({more})' if more else '')
    if op == 'set':
        who = s.get('root') or names
        return f'Đặt {who}.{v["path"]} = {v["value"]}' if vi else f'Set {who}.{v["path"]} to {v["value"]}'
    if op == 'keyframe':
        val = f" = {v['value']}" if 'value' in v else ''
        return f'Keyframe {names}.{v["path"]}{val} ở khung {v.get("frame", 1)}' if vi else f'Key {names}.{v["path"]}{val} at frame {v.get("frame", 1)}'
    if op == 'import':
        size = f", {'cỡ' if vi else 'size'} {fvec(v['size']) if isinstance(v['size'], list) else fmt(v['size'])} m" if 'size' in v else ''
        return (f'Nhập model Poly Haven "{v["id"]}" thành "{s["new"]}"' if vi else f'Import Poly Haven model "{v["id"]}" as "{s["new"]}"') + where('at') + size
    return s['raw']


# ---------------------------------------------------------------- scene summary (read action)
def _base(ob):
    """World bounding box: bottom center and size. Objects added by LAP have their origin there already."""
    from mathutils import Vector
    if ob.type in ('LIGHT', 'CAMERA', 'EMPTY') or not ob.bound_box:
        return list(ob.matrix_world.translation), [0, 0, 0]
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]], [hi[i] - lo[i] for i in range(3)]


def summary(scene, limit=80):
    """The scene as short text for an AI: names to use in links, where things are, how big."""
    lines = [f'Blender scene "{scene.name}" (LAP for Blender {VERSION}; meters, Z up, floor at z=0)']
    objs = [o for o in scene.objects if o.type not in ('LIGHT', 'CAMERA')]
    lines.append(f'Objects ({len(objs)}):')
    for ob in sorted(objs, key=lambda o: o.name)[:limit]:
        base, size = _base(ob)
        kind = ob.get('lap_kind', '')
        what = f'{kind} (ready-made)' if kind in KITS else (kind or ob.type.lower())
        mats = [m.name for m in getattr(ob.data, 'materials', []) if m] if ob.data is not None else []
        hidden = ', hidden' if (hasattr(ob, 'hide_get') and ob.hide_get()) else ''
        lines.append(f'- {ob.name}: {what}, base at {fvec(base)}, size {fvec(size)}' + (f', materials: {", ".join(mats[:4])}' if mats else '') + hidden)
    if len(objs) > limit:
        lines.append(f'... and {len(objs) - limit} more')
    lights = [o for o in scene.objects if o.type == 'LIGHT']
    if lights:
        lines.append('Lights: ' + '; '.join(f'{o.name} ({o.data.type.lower()}, power {fmt(o.data.energy)}) at {fvec(o.location)}' for o in lights[:20]))
    cams = [o for o in scene.objects if o.type == 'CAMERA']
    if cams:
        lines.append('Cameras: ' + '; '.join(f'{o.name} at {fvec(o.location)}, lens {fmt(o.data.lens)} mm' + (' (active)' if scene.camera == o else '') for o in cams[:10]))
    sel = [o.name for o in scene.objects if hasattr(o, 'select_get') and o.select_get()]
    if sel:
        lines.append('Selected: ' + ', '.join(sel[:20]) + ' (use target "selected")')
    return '\n'.join(lines)


def scene_hash(scene):
    """Changes when anything a link could depend on changes (INV-3: stale previews are refused)."""
    h = hashlib.sha256(summary(scene, limit=100000).encode('utf-8'))
    h.update(repr([(o.name, [round(x, 4) for x in o.location], [round(x, 3) for x in o.rotation_euler], [round(x, 3) for x in o.scale])
                   for o in scene.objects]).encode())
    h.update((scene.world.name if scene.world else '').encode())
    return h.hexdigest()[:16]
