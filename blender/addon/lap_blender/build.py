"""LAP for Blender: carry out checked steps on a scene, and take them back.

Only bpy data APIs, no operators: the same code runs in the live Blender (from a timer on the main
thread) and in the background preview runner. apply() returns a record that undo() uses to restore
exactly what changed, so every receipt has a working "Undo" even if Blender's own undo stack moved on.
"""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise

from . import engine
from .engine import KITS, PRESETS, SHAPES, SKIES

COLLECTION = 'LAP'


# ---------------------------------------------------------------- colors and materials
def srgb(hexs):
    """6-digit sRGB hex to linear RGBA (what shader sockets expect)."""
    c = [int(hexs[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, 1.0)


def _set(node, names, value):
    for n in names:
        if n in node.inputs:
            node.inputs[n].default_value = value
            return True
    return False


def _principled(mat):
    if not mat.node_tree:
        try:
            mat.use_nodes = True
        except AttributeError:
            pass
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(bsdf.outputs[0], out.inputs[0])
    return nt, bsdf


def _ramp(nt, fac_socket, c1, c2, target, pos=(0.0, 1.0)):
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = pos
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = c1, c2
    nt.links.new(fac_socket, ramp.inputs[0])
    nt.links.new(ramp.outputs[0], target)
    return ramp


def _shade(c, k):
    return (c[0] * k, c[1] * k, c[2] * k, 1.0)


def material(look):
    """A material for a look {preset, color, rough, metal, glow}. Equal looks share one material."""
    preset = look.get('preset') or 'plastic'
    p = PRESETS[preset]
    color = look.get('color') or p['color']
    rough = look.get('rough', p.get('rough', 0.5))
    metal = look.get('metal', p.get('metal', 0))
    emit = look.get('glow', p.get('emit', 0))
    name = f'LAP {preset}' + ('' if color == p['color'] else f' {color}')
    extra = [f'r{engine.fmt(rough)}' for _ in [0] if 'rough' in look] + [f'm{engine.fmt(metal)}' for _ in [0] if 'metal' in look] + [f'g{engine.fmt(emit)}' for _ in [0] if 'glow' in look]
    if extra:
        name += ' ' + ' '.join(extra)
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    nt, bsdf = _principled(mat)
    base = srgb(color)
    mat.diffuse_color = base
    _set(bsdf, ['Base Color'], base)
    _set(bsdf, ['Roughness'], rough)
    _set(bsdf, ['Metallic'], metal)
    coord = None
    if p.get('grain') or p.get('veins') or p.get('noise'):
        coord = nt.nodes.new('ShaderNodeTexCoord')
    if p.get('grain'):
        # Long grain: bands stretched along the board, broken up by noise.
        mapping = nt.nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = (1.0, 0.12, 1.0)
        nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
        wave = nt.nodes.new('ShaderNodeTexWave')
        wave.wave_type = 'BANDS'
        wave.bands_direction = 'X'
        _set(wave, ['Scale'], 9.0)
        _set(wave, ['Distortion'], 3.0)
        _set(wave, ['Detail'], 4.0)
        _set(wave, ['Detail Scale'], 1.5)
        nt.links.new(mapping.outputs['Vector'], wave.inputs['Vector'])
        _ramp(nt, wave.outputs['Fac'], _shade(base, 0.84), _shade(base, 1.06), bsdf.inputs['Base Color'])
    if p.get('veins'):
        wave = nt.nodes.new('ShaderNodeTexWave')
        _set(wave, ['Scale'], 1.6)
        _set(wave, ['Distortion'], 14.0)
        _set(wave, ['Detail'], 6.0)
        nt.links.new(coord.outputs['Object'], wave.inputs['Vector'])
        _ramp(nt, wave.outputs['Fac'], _shade(base, 0.55), base, bsdf.inputs['Base Color'], (0.0, 0.18))
    if p.get('noise'):
        tex = nt.nodes.new('ShaderNodeTexNoise')
        _set(tex, ['Scale'], 9.0)
        _set(tex, ['Detail'], 8.0)
        nt.links.new(coord.outputs['Object'], tex.inputs['Vector'])
        _ramp(nt, tex.outputs['Fac'], _shade(base, 0.8), _shade(base, 1.1), bsdf.inputs['Base Color'], (0.35, 0.65))
    if p.get('glass'):
        _set(bsdf, ['Transmission Weight', 'Transmission'], 1.0)
        _set(bsdf, ['IOR'], 1.45)
    if p.get('sheen'):
        _set(bsdf, ['Sheen Weight', 'Sheen'], 0.6)
    if emit:
        _set(bsdf, ['Emission Color', 'Emission'], base)
        _set(bsdf, ['Emission Strength'], emit)
    return mat


def books_material():
    """Books get one color per book from a face attribute, so a shelf looks lived in with one material."""
    name = 'LAP books'
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    nt, bsdf = _principled(mat)
    attr = nt.nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'lap_book'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    _set(bsdf, ['Roughness'], 0.6)
    return mat


# ---------------------------------------------------------------- geometry helpers (all with the base at z=0)
def _faces_of(verts):
    return list({f for v in verts for f in v.link_faces})


def _tag(verts, mat_index, smooth=False):
    faces = _faces_of(verts)
    for f in faces:
        f.material_index = mat_index
        f.smooth = smooth
    return faces


def box(bm, c, size, mat=0, rot=None):
    m = Matrix.Translation(Vector(c)) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((*size, 1.0))
    return _tag(bmesh.ops.create_cube(bm, size=1.0, matrix=m)['verts'], mat)


def cyl(bm, c, r1, r2, h, mat=0, seg=24, rot=None):
    """Cylinder or cone standing on c (bottom center); r1 bottom radius, r2 top radius."""
    m = Matrix.Translation(Vector(c) + Vector((0, 0, h / 2))) @ (rot or Matrix.Identity(4))
    verts = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=m)['verts']
    faces = _tag(verts, mat)
    bm.normal_update()
    for f in faces:
        f.smooth = abs(f.normal.z) < 0.7
    return faces


def ball(bm, c, r, mat=0, scale=(1, 1, 1), ico=False, rot=None):
    m = Matrix.Translation(Vector(c)) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((*scale, 1.0))
    if ico:
        verts = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r, matrix=m)['verts']
    else:
        verts = bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=r, matrix=m)['verts']
    _tag(verts, mat, smooth=True)
    return verts


def torus(bm, c, R, r, mat=0, seg=40, ring=14, rot=None):
    m = Matrix.Translation(Vector(c)) @ (rot or Matrix.Identity(4))
    grid = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        row = []
        for j in range(ring):
            b = 2 * math.pi * j / ring
            p = Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
            row.append(bm.verts.new(m @ p))
        grid.append(row)
    for i in range(seg):
        for j in range(ring):
            f = bm.faces.new((grid[i][j], grid[(i + 1) % seg][j], grid[(i + 1) % seg][(j + 1) % ring], grid[i][(j + 1) % ring]))
            f.material_index, f.smooth = mat, True
    return [v for row in grid for v in row]


def lumpy(verts, amount, seed):
    for v in verts:
        v.co *= 1 + amount * noise.noise(v.co * 1.9 + Vector((seed, seed * 2, seed * 3)))


# ---------------------------------------------------------------- ready-made objects
# Each builder draws the default size from ops.json with its base centered at the origin, using material
# index = part index. Books return their per-face colors.
def k_table(bm):
    box(bm, (0, 0, 0.725), (1.4, 0.8, 0.05), 0)
    for x in (-0.62, 0.62):
        for y in (-0.32, 0.32):
            box(bm, (x, y, 0.35), (0.05, 0.05, 0.7), 1)


def k_chair(bm):
    box(bm, (0, -0.02, 0.45), (0.46, 0.46, 0.05), 0)
    for x in (-0.2, 0.2):
        for y in (-0.22, 0.18):
            box(bm, (x, y, 0.2125), (0.035, 0.035, 0.425), 1)
        box(bm, (x, 0.215, 0.675), (0.035, 0.035, 0.45), 1)
    box(bm, (0, 0.215, 0.76), (0.43, 0.03, 0.22), 1)


def k_stool(bm):
    cyl(bm, (0, 0, 0.61), 0.18, 0.18, 0.04, 0, seg=32)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        cyl(bm, (0.12 * math.cos(a), 0.12 * math.sin(a), 0), 0.016, 0.016, 0.61, 1, seg=12)


def k_sofa(bm):
    # Parts overlap a little but never share a face: shared faces render as dark patches.
    box(bm, (0, 0, 0.26), (1.94, 0.86, 0.26), 0)
    for x in (-0.4, 0.4):
        box(bm, (x, -0.06, 0.47), (0.78, 0.7, 0.16), 0)
    box(bm, (0, 0.33, 0.62), (1.62, 0.22, 0.46), 0)
    for x in (-0.9, 0.9):
        box(bm, (x, 0, 0.55), (0.2, 0.9, 0.3), 0)
    for x in (-0.9, 0.9):
        for y in (-0.38, 0.38):
            cyl(bm, (x, y, 0), 0.025, 0.02, 0.13, 1, seg=12)


def k_bed(bm):
    box(bm, (0, 0, 0.17), (1.6, 2.1, 0.34), 0)
    box(bm, (0, 1.02, 0.45), (1.64, 0.07, 0.9), 0)
    box(bm, (0, -0.05, 0.44), (1.52, 1.96, 0.2), 1)
    for x in (-0.38, 0.38):
        box(bm, (x, 0.75, 0.6), (0.62, 0.36, 0.13), 2)


def k_shelf(bm):
    box(bm, (-0.44, 0, 0.9), (0.02, 0.3, 1.8), 0)
    box(bm, (0.44, 0, 0.9), (0.02, 0.3, 1.8), 0)
    box(bm, (0, 0.145, 0.9), (0.9, 0.01, 1.8), 0)
    levels = [0.0, 0.44, 0.88, 1.32, 1.78]
    for z in levels:
        box(bm, (0, 0, z + 0.01), (0.86, 0.3, 0.02), 0)
    rng = random.Random(7)
    palette = ['9b2f2a', '27476e', 'c08a2d', '2f6b4f', 'e8dcc4', '5a3d6b', 'b45f3c', '34495e', 'd9a6a1']
    books = []
    for z in levels[:4]:
        x = -0.41
        while x < 0.36:
            w, h = rng.uniform(0.022, 0.05), rng.uniform(0.2, 0.33)
            if rng.random() < 0.12:
                x += 0.04
                continue
            faces = box(bm, (x + w / 2, 0.01, z + 0.02 + h / 2), (w, rng.uniform(0.18, 0.24), h), 1)
            books.append((faces, rng.choice(palette)))
            x += w + 0.002
    return books


def k_lamp(bm):
    cyl(bm, (0, 0, 0), 0.17, 0.15, 0.03, 0, seg=32)
    cyl(bm, (0, 0, 0.03), 0.014, 0.014, 1.32, 0, seg=12)
    cyl(bm, (0, 0, 1.3), 0.2, 0.13, 0.3, 1, seg=32)


def k_laptop(bm):
    box(bm, (0, 0, 0.0075), (0.34, 0.24, 0.015), 0)
    hinge = Vector((0, 0.115, 0.015))
    tilt = Matrix.Rotation(math.radians(-14), 4, 'X')
    for size, y, mat in (((0.34, 0.012, 0.22), 0.0, 0), ((0.31, 0.002, 0.19), -0.007, 1)):
        center = hinge + (tilt @ Vector((0, y, size[2] / 2 + (0.0 if mat == 0 else 0.012))))
        box(bm, center, size, mat, rot=tilt)


def k_mug(bm):
    cyl(bm, (0, 0, 0), 0.04, 0.042, 0.1, 0, seg=32)
    torus(bm, (0.048, 0, 0.052), 0.024, 0.007, 0, rot=Matrix.Rotation(math.radians(90), 4, 'X'))


def k_plant(bm):
    cyl(bm, (0, 0, 0), 0.13, 0.18, 0.3, 0, seg=28)
    rng = random.Random(3)
    for i in range(9):
        a = i * 2.39996
        tilt = rng.uniform(25, 50)
        rot = Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'X')
        tip = Vector((0, 0, 0.3 + rng.uniform(0.05, 0.12))) + rot @ Vector((0, 0, 0.22))
        ball(bm, tip, 1.0, 1, scale=(0.07, 0.025, 0.24), rot=rot)


def k_tree(bm):
    cyl(bm, (0, 0, 0), 0.2, 0.1, 2.4, 0, seg=16)
    for c, r in (((0, 0, 2.6), 1.0), ((0.45, 0.2, 3.2), 0.75), ((-0.35, -0.25, 3.5), 0.7), ((0.1, 0.05, 3.85), 0.55)):
        lumpy(ball(bm, c, r, 1, ico=True), 0.18, c[0] * 7)


def k_rock(bm):
    verts = ball(bm, (0, 0, 0.3), 0.5, 0, scale=(1, 0.8, 0.6), ico=True)
    lumpy(verts, 0.25, 4.2)
    low = min(v.co.z for v in verts)
    for v in verts:
        v.co.z = max(v.co.z, low + 0.06) - (low + 0.06)


def k_room(bm):
    box(bm, (0, 0, -0.05), (6, 5, 0.1), 0)
    box(bm, (0, 2.56, 1.5), (6.24, 0.12, 3), 1)
    box(bm, (-3.06, 0, 1.5), (0.12, 5, 3), 1)


KIT_BUILDERS = {'table': k_table, 'chair': k_chair, 'stool': k_stool, 'sofa': k_sofa, 'bed': k_bed, 'shelf': k_shelf,
                'lamp': k_lamp, 'laptop': k_laptop, 'mug': k_mug, 'plant': k_plant, 'tree': k_tree, 'rock': k_rock, 'room': k_room}
KIT_LOOKS = {
    'table': [{'preset': 'oak'}, {'preset': 'walnut'}],
    'chair': [{'preset': 'walnut'}, {'preset': 'walnut'}],
    'stool': [{'preset': 'oak'}, {'preset': 'metal', 'color': '222222'}],
    'sofa': [{'preset': 'fabric'}, {'preset': 'walnut'}],
    'bed': [{'preset': 'walnut'}, {'preset': 'fabric', 'color': 'f3f0ea'}, {'preset': 'fabric', 'color': 'e3d3b6'}],
    'shelf': [{'preset': 'oak'}, None],
    'lamp': [{'preset': 'metal', 'color': '222222'}, {'preset': 'glow', 'glow': 6}],
    'laptop': [{'preset': 'metal', 'color': '9ea3a8'}, {'preset': 'glow', 'color': 'cfe3ff', 'glow': 3}],
    'mug': [{'preset': 'ceramic', 'color': '2a9d8f'}],
    'plant': [{'preset': 'ceramic', 'color': 'c8643c'}, {'preset': 'matte', 'color': '3f8a3d'}],
    'tree': [{'preset': 'wood', 'color': '5b4030'}, {'preset': 'matte', 'color': '4c8a3a'}],
    'rock': [{'preset': 'concrete', 'color': '8a8780'}],
    'room': [{'preset': 'oak'}, {'preset': 'matte', 'color': 'efe9df'}],
}
KIT_BEVEL = {'sofa': 0.035, 'bed': 0.025, 'table': 0.004, 'shelf': 0.003, 'laptop': 0.004}
SMOOTH_SHAPES = {'sphere', 'torus', 'monkey'}


def _target_size(measured, size):
    """size= is one number (the largest side) or w/d/h; returns per-axis factors against the built size."""
    if size is None:
        return (1.0, 1.0, 1.0)
    if isinstance(size, list):
        return tuple((size[i] / measured[i]) if measured[i] > 1e-6 and size[i] > 0 else 1.0 for i in range(3))
    k = size / max(measured)
    return (k, k, k)


def _dims(bm):
    if not bm.verts:
        return [1.0, 1.0, 1.0]
    return [max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)]


def collection(scene):
    col = bpy.data.collections.get(COLLECTION) or bpy.data.collections.new(COLLECTION)
    if col.name not in scene.collection.children:
        scene.collection.children.link(col)
    return col


def make_object(scene, kind, name, v):
    """Create a shape or a ready-made object with its base center at the origin; returns the object."""
    col = collection(scene)
    if kind == 'text':
        cu = bpy.data.curves.new(name, 'FONT')
        cu.body = v.get('text', 'Text')
        h = v['size'] if isinstance(v.get('size'), (int, float)) else (v['size'][2] if isinstance(v.get('size'), list) and v['size'][2] else 0.5)
        cu.size = h
        cu.extrude = 0.06 * h
        cu.align_x, cu.align_y = 'CENTER', 'BOTTOM'
        ob = bpy.data.objects.new(name, cu)
        ob.rotation_euler = Euler((math.radians(90), 0, 0))
        col.objects.link(ob)
        ob['lap_kind'] = 'text'
        ob.data.materials.append(material({'preset': v.get('material') or 'plastic', **({'color': v['color']} if v.get('color') else {})}))
        return ob

    bm = bmesh.new()
    books = None
    if kind in KIT_BUILDERS:
        books = KIT_BUILDERS[kind](bm)
    else:
        if kind == 'cube':
            box(bm, (0, 0, 0.5), (1, 1, 1))
        elif kind == 'sphere':
            ball(bm, (0, 0, 0.5), 0.5)
        elif kind == 'cylinder':
            cyl(bm, (0, 0, 0), 0.5, 0.5, 1, seg=48)
        elif kind == 'cone':
            cyl(bm, (0, 0, 0), 0.5, 0.0, 1, seg=48)
        elif kind == 'torus':
            torus(bm, (0, 0, 0.125), 0.375, 0.125)
        elif kind == 'plane':
            bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=2.0)
        elif kind == 'profile':
            # An outline in a plane, extruded: axis z = floor plan, y or x = side outline (gable roofs, arches).
            axis, h = v.get('axis', 'z'), v.get('height', 1.0)
            to3 = {'z': lambda a, b: (a, b, 0.0), 'y': lambda a, b: (a, 0.0, b), 'x': lambda a, b: (0.0, a, b)}[axis]
            try:
                face = bm.faces.new([bm.verts.new(to3(a, b)) for a, b in v['_points']])
            except ValueError as exc:
                raise ValueError(f'the outline is not a simple polygon ({exc})')
            ext = bmesh.ops.extrude_face_region(bm, geom=[face])
            moved = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]
            dvec = Vector({'z': (0, 0, h), 'y': (0, h, 0), 'x': (h, 0, 0)}[axis])
            bmesh.ops.translate(bm, vec=dvec, verts=moved)
            if axis != 'z':
                bmesh.ops.translate(bm, vec=-dvec / 2, verts=bm.verts)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        elif kind == 'mesh':
            vs = [bm.verts.new(c) for c in v['_verts']]
            for f in v['_faces']:
                try:
                    bm.faces.new([vs[i] for i in f])
                except ValueError:
                    pass  # a repeated face: skip it
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        elif kind == 'monkey':
            verts = bmesh.ops.create_monkey(bm)['verts']
            _tag(verts, 0, smooth=True)
            bmesh.ops.scale(bm, vec=(0.5, 0.5, 0.5), verts=verts)
            lo = min(v.co.z for v in verts)
            bmesh.ops.translate(bm, vec=(0, 0, -lo), verts=verts)
    measured = _dims(bm)
    if kind == 'plane':
        bmesh.ops.scale(bm, vec=(4 / measured[0], 4 / measured[1], 1), verts=bm.verts)
        measured = [4.0, 4.0, 0.0]
    k = _target_size(measured, v.get('size'))
    if kind == 'plane':
        k = (k[0], k[1], 1.0) if isinstance(v.get('size'), list) else (k[0], k[0], 1.0)
    bmesh.ops.scale(bm, vec=k, verts=bm.verts)
    if books:
        bm.faces.index_update()
        books = [([f.index for f in faces], color) for faces, color in books]
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if books:
        attr = me.attributes.new('lap_book', 'FLOAT_COLOR', 'FACE')
        for faces, color in books:
            rgba = srgb(color)
            for i in faces:
                attr.data[i].color = rgba
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    ob['lap_kind'] = kind
    looks = KIT_LOOKS.get(kind) or [{'preset': 'plastic'}]
    for i, look in enumerate(looks):
        if i == 0 and (v.get('material') or v.get('color')):
            look = {'preset': v.get('material') or (look or {}).get('preset') or 'plastic', **({'color': v['color']} if v.get('color') else {})}
        me.materials.append(books_material() if look is None else material(look))
    if kind in KIT_BEVEL:
        mod = ob.modifiers.new('LAP bevel', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = KIT_BEVEL[kind], 3, 'ANGLE'
    return ob


# ---------------------------------------------------------------- placement
def update(scene):
    scene.view_layers[0].update()


def base_point(ob):
    base, _ = engine._base(ob)
    return Vector(base)


def place_base(scene, ob, to):
    """Move so the base center (bottom middle of the bounding box) lands on `to`."""
    update(scene)
    if ob.type in ('LIGHT', 'CAMERA', 'EMPTY'):
        ob.location = Vector(to)
        return
    ob.location += Vector(to) - base_point(ob)


def aim(ob, target, scene):
    point = Vector(target) if isinstance(target, list) else None
    if point is None:
        other = scene.objects.get(target)
        if other is None:
            return
        update(scene)
        base, size = engine._base(other)
        point = Vector(base) + Vector((0, 0, size[2] / 2))
    direction = point - ob.matrix_world.translation
    if direction.length > 1e-6:
        ob.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def sun_rotation(hour):
    """A sun direction for an hour of the day: low and warm in the morning and evening, high at noon."""
    t = (hour - 6) / 12.5
    elev = max(4.0, 78 * math.sin(math.pi * min(max(t, 0), 1)))
    az = math.radians(-60 + (hour - 6) * 12)
    return Euler((math.radians(90 - elev), 0, az)), elev


def _parents(ob):
    while ob.parent:
        ob = ob.parent
        yield ob


def frame_all(scene, cam, direction=None, only=None):
    """Point a camera at everything (or at the objects named in only) from a three-quarter view, or from a
    given direction (camera:auto, preview images, /view.png)."""
    update(scene)
    pts = []
    sizes = []
    for ob in scene.objects:
        # visible_get() alone checks the view layer of the scene on screen; a new scene is not on screen yet.
        if only and ob.name not in only and not any(p.name in only for p in _parents(ob)):
            continue
        if ob.type in ('MESH', 'CURVE', 'FONT', 'SURFACE', 'META') and ob.visible_get(view_layer=scene.view_layers[0]):
            base, size = engine._base(ob)
            sizes.append((ob, base, size))
    if not sizes:
        pts = [Vector((-1, -1, 0)), Vector((1, 1, 1))]
    else:
        # Leave out ground-like objects (a lawn, a big floor plate): flat and wide. Everything else counts,
        # however big, so a house is framed whole instead of the furniture inside it.
        flat = lambda s: s[2][2] <= 0.02 * max(s[2][0], s[2][1], 1e-6)
        keep = [s for s in sizes if not flat(s)] or sizes
        for _, base, size in keep:
            pts.append(Vector((base[0] - size[0] / 2, base[1] - size[1] / 2, base[2])))
            pts.append(Vector((base[0] + size[0] / 2, base[1] + size[1] / 2, base[2] + size[2])))
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center = (lo + hi) / 2
    radius = max((hi - lo).length / 2, 0.3)
    fov = min(cam.data.angle_x if hasattr(cam.data, 'angle_x') else cam.data.angle, cam.data.angle)
    dist = radius / math.sin(fov / 2) * 1.02
    direction = Vector(direction or (0.95, -1.3, 0.78)).normalized()
    cam.location = center + direction * dist
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_end = max(100.0, dist * 6)
    cam.data.clip_start = max(0.01, dist / 2000)


# ---------------------------------------------------------------- apply and undo
def _transform(ob):
    return ('transform', ob.name, tuple(ob.location), tuple(ob.rotation_euler), tuple(ob.scale))


def _new_camera(scene, name):
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    collection(scene).objects.link(cam)
    cam.data.lens = 40
    return cam


def _world(scene, rec):
    if scene.world is None:
        scene.world = bpy.data.worlds.new('LAP World')
        rec['changes'].append(('world_new', scene.name, scene.world.name))
    w = scene.world
    if not w.node_tree:
        try:
            w.use_nodes = True
        except AttributeError:
            pass
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg is None:
        bg = w.node_tree.nodes.new('ShaderNodeBackground')
        out = next((n for n in w.node_tree.nodes if n.type == 'OUTPUT_WORLD'), None) or w.node_tree.nodes.new('ShaderNodeOutputWorld')
        w.node_tree.links.new(bg.outputs[0], out.inputs[0])
    return w, bg


def _add_sun(scene, rec, name, hour, power):
    li = bpy.data.lights.new(name, 'SUN')
    ob = bpy.data.objects.new(name, li)
    collection(scene).objects.link(ob)
    rot, elev = sun_rotation(hour)
    ob.rotation_euler = rot
    ob.location = (0, 0, 10)
    li.energy = power
    li.angle = math.radians(2.5)
    if elev < 22:
        li.color = (1.0, 0.72, 0.5)
    rec['created'].append(ob.name)
    return ob


def _bbox(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    return lo, [hi[i] - lo[i] for i in range(3)]


def _set_path(scene, target, path, raw, rec):
    from . import extra
    root = extra.root_of(scene, target)
    if root is None:
        raise ValueError(f'no "{target}"')
    owner, name, prop = extra.owner_and_prop(root, path)
    old = getattr(owner, name)
    if prop.type == 'POINTER':
        old = old.name if old is not None else None
    elif getattr(prop, 'array_length', 0):
        old = tuple(old)
    elif prop.type == 'ENUM' and prop.is_enum_flag:
        old = set(old)
    new = extra.convert(prop, raw)
    setattr(owner, name, new)
    kind = target.lower() if target.lower() in ('scene', 'world') else 'object'
    rec['changes'].append(('set', root.name, kind, extra.norm_path(path), old, prop.type == 'POINTER'))


def import_model(scene, path, name, rec):
    """Import a glTF under an empty named `name`; every imported object is recorded for undo."""
    before = set(bpy.data.objects)
    wm = bpy.context.window_manager
    win = wm.windows[0] if wm and wm.windows else None
    # Import into the context scene (overriding the importer's scene crashes Blender in the background),
    # then move what came in to the target scene.
    if win:
        with bpy.context.temp_override(window=win):
            bpy.ops.import_scene.gltf(filepath=path)
    else:
        bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    col = collection(scene)
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        col.objects.link(o)
    empty = bpy.data.objects.new(name, None)
    col.objects.link(empty)
    empty['lap_kind'] = 'import'
    empty.empty_display_size = 0.3
    for o in new:
        if o.parent is None:
            o.parent = empty
    rec['created'].extend(o.name for o in new)
    rec['created'].append(empty.name)
    return empty


def apply(scene, steps):
    """Carry out checked steps (from engine.validate) on a scene. Returns the undo record."""
    rec = {'created': [], 'deleted': [], 'changes': [], 'scene': scene.name, 'failed': []}
    for s in steps:
        try:
            _apply_one(scene, s, rec)
        except Exception as exc:  # reported on the receipt; the other steps still apply
            rec['failed'].append((s['n'], f'{type(exc).__name__}: {exc}'))
    update(scene)
    return rec


def _apply_one(scene, s, rec):
    op, v = s['op'], s.get('v', {})
    objs = [scene.objects.get(n) for n in s.get('obj', [])]
    objs = [o for o in objs if o is not None]
    if op == 'add':
        ob = make_object(scene, s['kind'], s['new'], v)
        ob.name = s['new']
        rec['created'].append(ob.name)
        if 'rot' in v:
            base_rot = ob.rotation_euler.copy()
            ob.rotation_euler = Euler((base_rot.x + math.radians(v['rot'][0]), base_rot.y + math.radians(v['rot'][1]), base_rot.z + math.radians(v['rot'][2])))
        ob.location = Vector(v.get('at', [0, 0, 0]))
        if s['kind'] == 'text' or 'rot' in v:
            place_base(scene, ob, v.get('at', [0, 0, 0]))
    elif op == 'move':
        for ob in objs:
            rec['changes'].append(_transform(ob))
            if 'to' in v:
                place_base(scene, ob, v['to'])
            else:
                ob.location += Vector(v['by'])
    elif op == 'rotate':
        for ob in objs:
            rec['changes'].append(_transform(ob))
            r = [math.radians(a) for a in (v.get('to') or v.get('by'))]
            if 'to' in v:
                ob.rotation_euler = Euler(r)
            else:
                ob.rotation_euler = Euler((ob.rotation_euler.x + r[0], ob.rotation_euler.y + r[1], ob.rotation_euler.z + r[2]))
    elif op == 'resize':
        update(scene)
        for ob in objs:
            rec['changes'].append(_transform(ob))
            before = base_point(ob)
            if 'factor' in v:
                ob.scale = ob.scale * v['factor']
            else:
                dims = ob.dimensions.copy()
                size = v['size']
                if isinstance(size, list):
                    ob.scale = Vector([ob.scale[i] * (size[i] / dims[i]) if dims[i] > 1e-6 and size[i] > 0 else ob.scale[i] for i in range(3)])
                else:
                    big = max(dims)
                    if big > 1e-6:
                        ob.scale = ob.scale * (size / big)
            place_base(scene, ob, list(before))
    elif op == 'material':
        look = {k: v[k] for k in ('preset', 'color', 'rough', 'metal', 'glow') if k in v}
        for ob in objs:
            mats = ob.data.materials
            rec['changes'].append(('materials', ob.name, [m.name if m else None for m in mats]))
            kind = ob.get('lap_kind', '')
            parts = KITS.get(kind, {}).get('parts')
            if parts:
                i = parts.index(v['part']) if v.get('part') in parts else 0
                old = mats[i] if i < len(mats) else None
                base_look = {}
                if old and old.name.startswith('LAP '):
                    base_look = {'preset': old.name.split(' ')[1]} if old.name.split(' ')[1] in PRESETS else {}
                mat = material({**base_look, **look} if 'preset' not in look else look)
                while len(mats) <= i:
                    mats.append(None)
                mats[i] = mat
            else:
                mat = material(look)
                if len(mats) == 0:
                    mats.append(mat)
                else:
                    for i in range(len(mats)):
                        mats[i] = mat
    elif op in ('bevel', 'smooth', 'array', 'mirror'):
        for ob in objs:
            if op == 'bevel':
                mod = ob.modifiers.new('LAP bevel', 'BEVEL')
                mod.width = v.get('width', 0.02)
                mod.segments = v.get('segments', 3)
                mod.limit_method = 'ANGLE'
            elif op == 'smooth':
                mod = ob.modifiers.new('LAP smooth', 'SUBSURF')
                mod.levels = mod.render_levels = v.get('levels', 2)
                rec['changes'].append(('smooth', ob.name, [p.use_smooth for p in ob.data.polygons] if len(ob.data.polygons) < 200000 else None))
                for p in ob.data.polygons:
                    p.use_smooth = True
            elif op == 'array':
                mod = ob.modifiers.new('LAP array', 'ARRAY')
                mod.count = v.get('count', 3)
                off = v.get('offset')
                if off:
                    mod.use_relative_offset = False
                    mod.use_constant_offset = True
                    mod.constant_offset_displace = off
            else:
                mod = ob.modifiers.new('LAP mirror', 'MIRROR')
                axis = 'xyz'.index(v.get('axis', 'x'))
                mod.use_axis = [i == axis for i in range(3)]
            rec['changes'].append(('modifier', ob.name, mod.name))
    elif op == 'copy':
        src = objs[0]
        ob = src.copy()
        if src.data is not None:
            ob.data = src.data.copy()
        ob.name = s['new']
        for col in src.users_collection:
            col.objects.link(ob)
        if 'to' in v:
            place_base(scene, ob, v['to'])
        elif 'by' in v:
            ob.location += Vector(v['by'])
        rec['created'].append(ob.name)
    elif op == 'rename':
        old = objs[0].name
        objs[0].name = s['new']
        rec['changes'].append(('rename', objs[0].name, old))
    elif op == 'delete':
        for ob in objs:
            rec['deleted'].append((ob, [c.name for c in ob.users_collection]))
            for c in list(ob.users_collection):
                c.objects.unlink(ob)
    elif op == 'light':
        kind = s['kind']
        if kind == 'sun':
            ob = _add_sun(scene, rec, s['new'], v.get('hour', 14), v.get('power', 3.5))
            if 'color' in v:
                ob.data.color = srgb(v['color'])[:3]
            if 'aim' in v:
                aim(ob, v['aim'], scene)
            return
        li = bpy.data.lights.new(s['new'], kind.upper())
        li.energy = v.get('power', {'point': 300, 'spot': 500, 'area': 200}[kind])
        if 'color' in v:
            li.color = srgb(v['color'])[:3]
        if kind == 'area':
            li.size = v.get('size', 1.0)
        elif 'size' in v:
            li.shadow_soft_size = v['size']
        ob = bpy.data.objects.new(s['new'], li)
        collection(scene).objects.link(ob)
        ob.location = Vector(v.get('at', [2, -2, 3]))
        update(scene)
        aim(ob, v.get('aim', [0, 0, 0.5]), scene)
        rec['created'].append(ob.name)
    elif op == 'camera':
        cam = scene.objects.get(s['cam']) if s.get('cam') else None
        if cam is None:
            cam = _new_camera(scene, s.get('new') or 'Camera')
            rec['created'].append(cam.name)
        else:
            rec['changes'].append(_transform(cam))
            rec['changes'].append(('lens', cam.name, cam.data.lens))
        if scene.camera != cam:
            rec['changes'].append(('scene_camera', scene.name, scene.camera.name if scene.camera else None))
            scene.camera = cam
        if 'lens' in v:
            cam.data.lens = v['lens']
        if s.get('auto'):
            frame_all(scene, cam)
            return
        if 'at' in v:
            cam.location = Vector(v['at'])
        update(scene)
        if 'look' in v:
            aim(cam, v['look'], scene)
    elif op == 'world':
        w, bg = _world(scene, rec)
        rec['changes'].append(('world', scene.name, tuple(bg.inputs['Color'].default_value), bg.inputs['Strength'].default_value))
        if 'sky' in v:
            sky = SKIES[v['sky']]
            bg.inputs['Color'].default_value = srgb(sky['color'])
            bg.inputs['Strength'].default_value = sky['strength']
            suns = [o for o in scene.objects if o.type == 'LIGHT' and o.data.type == 'SUN']
            if sky['sun'] and not suns:
                _add_sun(scene, rec, 'Sun', sky['hour'], sky['sun'])
            elif suns:
                for sun in suns:
                    rec['changes'].append(_transform(sun))
                    rec['changes'].append(('energy', sun.name, sun.data.energy, tuple(sun.data.color)))
                    if sky['sun']:
                        sun.rotation_euler, elev = sun_rotation(sky['hour'])
                        sun.data.energy = sky['sun']
                        sun.data.color = (1.0, 0.72, 0.5) if elev < 22 else (1.0, 1.0, 1.0)
                    else:
                        sun.data.energy = 0.0
        if 'hdri' in v:
            from . import extra
            path = extra.ensure_hdri(v['hdri'])
            rec['changes'].append(('world_set', scene.name, scene.world.name if scene.world else None))
            w = bpy.data.worlds.new(f'LAP HDRI {v["hdri"]}')
            try:
                w.use_nodes = True
            except AttributeError:
                pass
            nt = w.node_tree
            bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None) or nt.nodes.new('ShaderNodeBackground')
            out = next((n for n in nt.nodes if n.type == 'OUTPUT_WORLD'), None) or nt.nodes.new('ShaderNodeOutputWorld')
            env = nt.nodes.new('ShaderNodeTexEnvironment')
            env.image = bpy.data.images.load(path, check_existing=True)
            coord, mapping = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeMapping')
            mapping.inputs['Rotation'].default_value[2] = math.radians(v.get('turn', 0))
            nt.links.new(coord.outputs['Generated'], mapping.inputs['Vector'])
            nt.links.new(mapping.outputs['Vector'], env.inputs['Vector'])
            nt.links.new(env.outputs['Color'], bg.inputs['Color'])
            nt.links.new(bg.outputs[0], out.inputs[0])
            bg.inputs['Strength'].default_value = v.get('strength', 1.0)
            scene.world = w
            return
        if 'color' in v:
            bg.inputs['Color'].default_value = srgb(v['color'])
        if 'strength' in v:
            bg.inputs['Strength'].default_value = v['strength']
    elif op == 'cut':
        from . import extra  # noqa: F401
        cutter = scene.objects.get(v['with'])
        for ob in objs:
            mod = ob.modifiers.new(f'LAP cut {cutter.name}', 'BOOLEAN')
            mod.object = cutter
            mod.operation = v.get('mode', 'difference').upper()
            rec['changes'].append(('modifier', ob.name, mod.name))
        rec['changes'].append(('cutter', cutter.name, cutter.display_type, cutter.hide_render))
        cutter.display_type = 'WIRE'
        cutter.hide_render = True
    elif op == 'modifier':
        from . import extra
        mtype, good = s['mod']
        for ob in objs:
            mod = ob.modifiers.new(v.get('name') or f'LAP {mtype.lower()}', mtype)
            rec['changes'].append(('modifier', ob.name, mod.name))
            for k, raw in good.items():
                prop = mod.bl_rna.properties[k]
                setattr(mod, k, bpy.data.objects.get(raw) if prop.type == 'POINTER' else extra.convert(prop, raw))
    elif op == 'set':
        _set_path(scene, s.get('root') or s['obj'][0], v['path'], v['value'], rec)
    elif op == 'keyframe':
        from . import extra
        path = extra.norm_path(v['path'])
        frame = v.get('frame', scene.frame_current)
        for ob in objs:
            if 'value' in v:
                _set_path(scene, ob.name, path, v['value'], rec)
            owner, sub = (ob.data, path[5:]) if path.startswith('data.') else (ob, path)
            owner.keyframe_insert(data_path=sub, frame=frame)
            rec['changes'].append(('keyframe', ob.name, path, frame))
            if frame > scene.frame_end:
                rec['changes'].append(('frame_end', scene.name, scene.frame_end))
                scene.frame_end = int(frame)
    elif op == 'import':
        from . import extra
        empty = import_model(scene, extra.ensure_model(v['id']), s['new'], rec)
        if 'rot' in v:
            empty.rotation_euler = Euler([math.radians(a) for a in v['rot']])
        update(scene)
        meshes = [o for o in empty.children_recursive if o.type == 'MESH']
        if meshes and 'size' in v:
            dims = _bbox(meshes)[1]
            big = max(dims)
            if big > 1e-6:
                k = (v['size'] if not isinstance(v['size'], list) else max(v['size'])) / big
                empty.scale = (k, k, k)
                update(scene)
        if meshes:
            lo, dims = _bbox(meshes)
            base = Vector((lo[0] + dims[0] / 2, lo[1] + dims[1] / 2, lo[2]))
            empty.location += Vector(v.get('at', [0, 0, 0])) - base
    elif op == 'animate':
        fps = scene.render.fps / scene.render.fps_base
        n = max(2, int(round(v.get('seconds', 4) * fps)))
        start = scene.frame_start
        prefs = bpy.context.preferences.edit
        old_interp = prefs.keyframe_new_interpolation_type
        rec['changes'].append(('frame_end', scene.name, scene.frame_end))
        try:
            for ob in objs:
                rec['changes'].append(('keys', ob.name, ob.animation_data is not None))
                rec['changes'].append(_transform(ob))
                if v['motion'] == 'spin':
                    prefs.keyframe_new_interpolation_type = 'LINEAR'
                    z0 = ob.rotation_euler.z
                    for f, z in ((start, z0), (start + n, z0 + 2 * math.pi)):
                        ob.rotation_euler.z = z
                        ob.keyframe_insert('rotation_euler', index=2, frame=f)
                    ob.rotation_euler.z = z0
                else:
                    prefs.keyframe_new_interpolation_type = 'BEZIER'
                    z0 = ob.location.z
                    lift = 0.12 if v['motion'] == 'float' else max(0.3, ob.dimensions.z * 0.5)
                    for f, z in ((start, z0), (start + n // 2, z0 + lift), (start + n, z0)):
                        ob.location.z = z
                        ob.keyframe_insert('location', index=2, frame=f)
                    ob.location.z = z0
        finally:
            prefs.keyframe_new_interpolation_type = old_interp
        scene.frame_end = max(scene.frame_end, start + n)


def undo(rec):
    """Take a record back: remove what was created, bring back what was deleted, restore what changed.
    Returns a list of things that could not be restored (an object the user since removed, for example)."""
    scene = bpy.data.scenes.get(rec['scene'])
    missed = []
    for kind, *args in reversed(rec['changes']):
        ob = bpy.data.objects.get(args[0]) if kind not in ('world', 'world_new', 'world_set', 'scene_camera', 'frame_end', 'set') else None
        try:
            if kind == 'transform' and ob:
                ob.location, ob.rotation_euler, ob.scale = args[1], args[2], args[3]
            elif kind == 'materials' and ob:
                mats = ob.data.materials
                mats.clear()
                for name in args[1]:
                    mats.append(bpy.data.materials.get(name) if name else None)
            elif kind == 'modifier' and ob and args[1] in ob.modifiers:
                ob.modifiers.remove(ob.modifiers[args[1]])
            elif kind == 'smooth' and ob and args[1] is not None and len(args[1]) == len(ob.data.polygons):
                for p, flag in zip(ob.data.polygons, args[1]):
                    p.use_smooth = flag
            elif kind == 'rename' and ob:
                ob.name = args[1]
            elif kind == 'lens' and ob:
                ob.data.lens = args[1]
            elif kind == 'energy' and ob:
                ob.data.energy, ob.data.color = args[1], args[2]
            elif kind == 'keys' and ob:
                if not args[1]:
                    ob.animation_data_clear()
            elif kind == 'scene_camera' and scene:
                scene.camera = bpy.data.objects.get(args[1]) if args[1] else None
            elif kind == 'frame_end' and scene:
                scene.frame_end = args[1]
            elif kind == 'world' and scene and scene.world:
                bg = next((n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
                if bg:
                    bg.inputs['Color'].default_value, bg.inputs['Strength'].default_value = args[1], args[2]
            elif kind == 'cutter' and ob:
                ob.display_type, ob.hide_render = args[1], args[2]
            elif kind == 'set':
                root_name, root_kind, path, old, is_ptr = args
                root = scene if root_kind == 'scene' else (scene.world if root_kind == 'world' else bpy.data.objects.get(root_name))
                if root is None:
                    missed.append(root_name)
                else:
                    from . import extra
                    owner, name, _ = extra.owner_and_prop(root, path)
                    setattr(owner, name, bpy.data.objects.get(old) if is_ptr and old else old)
            elif kind == 'keyframe' and ob:
                path, frame = args[1], args[2]
                owner, sub = (ob.data, path[5:]) if path.startswith('data.') else (ob, path)
                try:
                    owner.keyframe_delete(data_path=sub, frame=frame)
                except RuntimeError:
                    pass
            elif kind == 'world_set' and scene:
                new = scene.world
                scene.world = bpy.data.worlds.get(args[1]) if args[1] else None
                if new and new.users == 0:
                    bpy.data.worlds.remove(new)
            elif kind == 'world_new' and scene:
                w = scene.world
                scene.world = None
                if w and w.users == 0:
                    bpy.data.worlds.remove(w)
            elif ob is None and kind not in ('set', 'world_set'):
                missed.append(args[0])
        except (ReferenceError, AttributeError, RuntimeError, TypeError):
            missed.append(str(args[0]))
    created = set(rec['created'])
    for ob, cols in rec['deleted']:
        try:
            if ob.name in created:
                continue
            for name in cols:
                col = bpy.data.collections.get(name)
                if col is None and scene:
                    col = scene.collection
                if col and ob.name not in col.objects:
                    col.objects.link(ob)
        except ReferenceError:
            missed.append('?')
    for name in reversed(rec['created']):
        ob = bpy.data.objects.get(name)
        if ob is None:
            missed.append(name)
            continue
        data = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if data is not None and data.users == 0:
            for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
                if data.name in coll and coll[data.name] == data:
                    coll.remove(data)
                    break
    if scene:
        update(scene)
    return missed


def new_scene(title):
    """A fresh scene for scene=new links, with a soft gray world so the first render is not black."""
    scene = bpy.data.scenes.new(engine.clean_name(title) or 'LAP scene')
    w = bpy.data.worlds.new(scene.name)
    scene.world = w
    _, bg = _world(scene, {'changes': []})
    bg.inputs['Color'].default_value = (0.45, 0.47, 0.5, 1.0)
    bg.inputs['Strength'].default_value = 0.8
    return scene
