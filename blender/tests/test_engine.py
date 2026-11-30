"""Engine and build tests in a real Blender:  blender -b --factory-startup --python-exit-code 1 --python blender/tests/test_engine.py"""
import os, sys, traceback
import bpy
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'addon'))
from lap_blender import engine, build

failures = []
def check(name, cond, info=''):
    if not cond:
        failures.append(f'{name} {info}')
    print(('ok   ' if cond else 'FAIL ') + name + (f' ({info})' if info and not cond else ''))

def run(text, scene=None):
    scene = scene or bpy.context.scene
    steps, issues, fixed = engine.validate(text, engine.snapshot(scene))
    return steps, issues, fixed

scene = bpy.context.scene
for ob in list(scene.objects):
    bpy.data.objects.remove(ob)

# Every kit and shape builds, sits on the floor, and has the documented size.
for kind in list(engine.KITS) + [k for k in engine.SHAPES if k not in ('text', 'profile', 'mesh')] + ['text']:  # profile and mesh: test_more.py
    extra = ',text=Hello' if kind == 'text' else ''
    steps, issues, _ = run(f'add:{kind},name=T_{kind}{extra}')
    check(f'validate {kind}', not issues.errors, issues)
    rec = build.apply(scene, steps)
    ob = scene.objects.get(f'T_{kind}')
    check(f'built {kind}', ob is not None)
    if ob is None: continue
    base, size = engine._base(ob)
    if kind in engine.KITS:
        want = engine.KITS[kind]['size']
        if kind == 'room':
            check('room floor top at 0', abs(base[2] + 0.1) < 0.02, base)
        else:
            check(f'{kind} on floor', abs(base[2]) < 0.02, base)
        close = all(abs(size[i] - want[i]) <= max(0.12 * want[i], 0.03) for i in range(3))
        check(f'{kind} size {engine.fvec(size)} ~ {engine.fvec(want)}', close)
    else:
        check(f'{kind} on floor', abs(base[2]) < 0.02 or kind == 'plane', base)
        print('     ', kind, 'size', engine.fvec(size))
    build.undo(rec)
    check(f'undo {kind}', scene.objects.get(f'T_{kind}') is None)

# Sizes.
steps, issues, _ = run('add:cube,name=B,size=2/1/0.5,at=1/2/0;add:table,name=D,size=2/1/0.8')
build.apply(scene, steps)
_, sz = engine._base(scene.objects['B']); check('cube size', engine.fvec(sz) == '2/1/0.5', sz)
_, sz = engine._base(scene.objects['D']); check('table size', engine.fvec(sz) == '2/1/0.8', sz)
check('cube at', engine.fvec(engine._base(scene.objects['B'])[0]) == '1/2/0')

# Issues and suggestions.
steps, issues, fixed = run('add:tabel,name=X;move:Bx,to=0/0/0;material:D,preset=wod;jump:B')
codes = sorted(i['code'] for i in issues)
check('issue codes', codes == ['unknown_object', 'unknown_op', 'unknown_preset', 'unknown_shape'], codes)
check('fixed link', fixed == 'add:table,name=X;move:B,to=0/0/0;material:D,preset=wood;jump:B', fixed)
steps, issues, _ = run('add:cube,name=B')
check('name taken warns', [i['code'] for i in issues] == ['name_taken'] and steps[0]['new'] == 'B2', [i['code'] for i in issues])
steps, issues, _ = run('add:cube,name=Q;move:q,to=0/0/1;material:Q,part=legs')
check('same-link names resolve', steps[1]['obj'] == ['Q'])
check('part on plain shape is an error', [i['code'] for i in issues] == ['unknown_part'])
steps, issues, _ = run('bevel:b,width=99999')
check('clamped warning', [i['code'] for i in issues] == ['out_of_range'] and steps[0]['v']['width'] == engine.LIM['size_max'])
check('fold names', steps[0]['obj'] == ['B'])

# Apply and undo every op.
text = ('add:sphere,name=S,at=0/0/1,material=gold;move:S,by=1/0/0;rotate:S,by=0/0/45;resize:S,size=0.5;'
        'material:D,part=legs,preset=metal,color=black;bevel:B,width=0.05;smooth:S,levels=2;array:B,count=3,offset=2.2/0/0;'
        'mirror:B,axis=x;copy:D,name=D2,by=0/2/0;rename:B,to=Box;delete:D2;light:sun,hour=17;light:area,at=2/-2/3,aim=D,power=300;'
        'camera:auto;world:sky=sunset;animate:S,motion=spin,seconds=2')
before = engine.scene_hash(scene)
before_summary = engine.summary(scene)
steps, issues, _ = run(text)
check('long link valid', not issues.errors, [i['message']['en'] for i in issues])
for s in steps:
    print('     -', engine.describe(s, 'vi'))
rec = build.apply(scene, steps)
check('box renamed', 'Box' in scene.objects and 'B' not in scene.objects)
check('D2 deleted', 'D2' not in scene.objects)
check('camera set', scene.camera is not None)
check('scene changed', engine.scene_hash(scene) != before)
missed = build.undo(rec)
check('undo complete', not missed, missed)
check('hash restored', engine.scene_hash(scene) == before, '\n' + before_summary + '\n---\n' + engine.summary(scene))

# camera:auto in a scene that is not on screen frames the whole scene, not the origin.
other = build.new_scene('Off screen')
steps, issues, _ = engine.validate('add:cube,name=Far,at=20/0/0,size=4;add:cube,name=Near,at=-20/0/0,size=4;camera:auto', engine.snapshot(other))
build.apply(other, steps)
cam = other.camera
check('auto camera frames an off-screen scene', cam is not None and (cam.location - __import__('mathutils').Vector((0, 0, 2))).length > 30, cam and tuple(cam.location))
bpy.data.scenes.remove(other)

print(engine.summary(scene))
print('FAILURES', len(failures))
for f in failures: print('  ', f)
sys.exit(1 if failures else 0)
