"""Open-ended operations in a real Blender: outlines, meshes, booleans, any modifier, any property, keyframes,
Poly Haven imports. blender -b --factory-startup --python-exit-code 1 --python blender/tests/test_more.py
(LAP_OFFLINE=1 skips the Poly Haven downloads.)"""
import os
import sys

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'addon'))
from lap_blender import build, engine, extra  # noqa: E402

failures = []


def check(name, cond, info=''):
    if not cond:
        failures.append(f'{name} {info}')
    print(('ok   ' if cond else 'FAIL ') + name + (f' ({info})' if info and not cond else ''), flush=True)


scene = bpy.context.scene
for ob in list(scene.objects):
    bpy.data.objects.remove(ob)


def run(text):
    steps, issues, fixed = engine.validate(text, engine.snapshot(scene), scene=scene)
    return steps, issues, fixed


def apply(text):
    steps, issues, _ = run(text)
    assert not issues.errors, [i['message']['en'] for i in issues.errors]
    return build.apply(scene, steps)


h0 = engine.scene_hash(scene)
rec = apply('add:cube,name=Wall,at=0/0/0,size=6/0.2/3,material=matte;'
            'add:cube,name=Door,at=0/0/0,size=1/0.6/2.1;cut:Wall,with=Door;'
            'add:profile,name=Roof,points=-3.4/0|3.4/0|0/1.8,axis=y,height=5,at=0/2.4/3,material=metal,color=7a3b2a;'
            'add:mesh,name=Pyramid,verts=-1/-1/0|1/-1/0|1/1/0|-1/1/0|0/0/1.5,faces=0.1.4|1.2.4|2.3.4|3.0.4|3.2.1.0,at=5/0/0;'
            'modifier:Wall,type=bevel,width=0.03,segments=2;modifier:Pyramid,type=solidify,thickness=0.05;'
            'set:Pyramid,path=rotation_euler,value=0/0/45;set:scene,path=render.resolution_x,value=1600;'
            'light:point,name=Bulb,at=0/-2/2;set:Bulb,path=data.energy,value=150;'
            'keyframe:Pyramid,path=location,frame=1,value=5/0/0;keyframe:Pyramid,path=location,frame=48,value=5/0/2')
check('all steps applied', not rec['failed'], rec['failed'])
wall = scene.objects['Wall']
deps = bpy.context.evaluated_depsgraph_get()
check('door cut into the wall', any(m.type == 'BOOLEAN' and m.object.name == 'Door' for m in wall.modifiers) and len(wall.evaluated_get(deps).data.polygons) > 6)
check('cutter hidden from renders', scene.objects['Door'].hide_render)
_, rs = engine._base(scene.objects['Roof'])
check('gable roof size', engine.fvec(rs) == '6.8/5/1.8', engine.fvec(rs))
check('pyramid built', len(scene.objects['Pyramid'].data.polygons) == 5)
check('any modifier with settings', abs(wall.modifiers['LAP bevel'].width - 0.03) < 1e-6 and wall.modifiers['LAP bevel'].segments == 2)
check('set rotation in degrees', abs(scene.objects['Pyramid'].rotation_euler.z - 0.7854) < 1e-3)
check('set scene property', scene.render.resolution_x == 1600)
check('set light data', scene.objects['Bulb'].data.energy == 150)
check('keyframes', scene.objects['Pyramid'].animation_data is not None and scene.frame_end >= 48)
missed = build.undo(rec)
check('undo all', not missed and engine.scene_hash(scene) == h0 and scene.render.resolution_x == 1920, missed)

# Checks against Blender's own type information, with helpful messages.
add = 'add:cube,name=Box;'
apply(add)
_, issues, _ = run('modifier:Box,type=solidfy,thickness=0.1')
check('unknown modifier suggests', issues.errors and 'solidify' in issues.errors[0]['message']['en'], [i['message']['en'] for i in issues])
_, issues, _ = run('modifier:Box,type=solidify,thicknes=0.1')
check('unknown modifier setting suggests', issues.errors and 'thickness' in issues.errors[0]['message']['en'], [i['message']['en'] for i in issues])
_, issues, _ = run('set:Box,path=locaton,value=1/2/3')
check('unknown property suggests', issues.errors and 'location' in issues.errors[0]['message']['en'], [i['message']['en'] for i in issues])
_, issues, _ = run('set:scene,path=render.filepath,value=C:/evil')
check('file paths refused', issues.errors and 'filepath' in issues.errors[0]['message']['en'])
_, issues, _ = run('set:Box,path=location,value=1/2')
check('wrong vector length', bool(issues.errors))
_, issues, _ = run('set:Box,path=modifiers[Nope].width,value=1')
check('missing modifier path', bool(issues.errors))
_, issues, _ = run('add:mesh,verts=0/0/0|1/0/0,faces=0.1.2')
check('bad mesh refused', bool(issues.errors))
print(extra.props_text(scene.objects['Box'], 'Box')[:300])
print(extra.object_text(scene.objects['Box']))

if os.environ.get('LAP_OFFLINE') != '1':
    rec = apply('import:polyhaven,id=modern_arm_chair_01,name=Armchair,at=2/1/0,size=1;world:hdri=kloofendal_48d_partly_cloudy_puresky,turn=90')
    check('poly haven import', not rec['failed'] and 'Armchair' in scene.objects, rec['failed'])
    arm = scene.objects.get('Armchair')
    if arm:
        meshes = [o for o in arm.children_recursive if o.type == 'MESH']
        lo, dims = build._bbox(meshes)
        check('import placed and sized', abs(max(dims) - 1) < 0.02 and abs(lo[2]) < 0.02, (lo, dims))
    check('hdri world', scene.world and scene.world.name.startswith('LAP HDRI'))
    missed = build.undo(rec)
    check('undo import', not missed and 'Armchair' not in scene.objects and not any(o.name.startswith('modern') for o in scene.objects), missed)
    # Importing into a scene that is not on screen (scene=new previews) used to crash the importer.
    other = build.new_scene('Off screen')
    steps, issues, _ = engine.validate('import:polyhaven,id=outdoor_table_chair_set_01,name=Patio,at=0/0/0', engine.snapshot(other), scene=other)
    rec2 = build.apply(other, steps)
    check('import into an off-screen scene', not rec2['failed'] and 'Patio' in other.objects and len([o for o in other.objects if o.type == 'MESH']) >= 2, rec2['failed'])
    bpy.data.scenes.remove(other)
    print(extra.search_assets('models', 'chair', 5))

print('FAILURES', len(failures))
for f in failures:
    print('  ', f)
sys.exit(1 if failures else 0)
