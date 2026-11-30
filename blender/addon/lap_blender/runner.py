"""Preview runner: runs inside a background Blender started by the add-on.

blender -b --factory-startup COPY.blend --python runner.py -- JOB.json

It applies the link's steps to a COPY of the scene, renders "after" from a three-quarter view, reopens the
copy and renders "before" from the same camera. The live scene is never touched (INV-1).
"""
import json
import os
import sys
import time

import bpy

job_path = sys.argv[sys.argv.index('--') + 1]
with open(job_path, encoding='utf-8') as f:
    job = json.load(f)
sys.path.insert(0, job['addon_parent'])
from lap_blender import build, engine  # noqa: E402

result = {'ok': False, 'temp_light': False, 'seconds': 0}
t0 = time.time()


def pick_scene():
    name = job.get('scene_name')
    scene = bpy.data.scenes.get(name) if name else None
    scene = scene or (bpy.context.scene if bpy.context.scene else bpy.data.scenes[0])
    try:
        if bpy.context.window is not None:
            bpy.context.window.scene = scene
    except AttributeError:
        pass
    return scene


def setup_render(scene, out):
    r = scene.render
    try:
        r.engine = job.get('engine', 'CYCLES')
    except TypeError:
        r.engine = 'BLENDER_WORKBENCH'
    if r.engine == 'CYCLES':
        scene.cycles.samples = int(job.get('samples', 24))
        scene.cycles.use_denoising = True
        scene.cycles.time_limit = 25
        scene.cycles.device = 'CPU'
    elif r.engine == 'BLENDER_WORKBENCH':
        scene.display.shading.light = 'STUDIO'
        scene.display.shading.color_type = 'MATERIAL'
    r.resolution_x, r.resolution_y = job.get('width', 640), job.get('height', 400)
    r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'
    r.film_transparent = False
    r.filepath = out


def light_if_dark(scene):
    """A scene with no lights and a dark world renders black. Add a temporary light, and say so."""
    lights = [o for o in scene.objects if o.type == 'LIGHT' and o.data.energy > 0 and not o.hide_render]
    bright = 0.0
    if scene.world and scene.world.node_tree:
        bg = next((n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
        if bg:
            c = bg.inputs['Color'].default_value
            bright = (c[0] + c[1] + c[2]) / 3 * bg.inputs['Strength'].default_value
    if lights or bright > 0.25:
        return False
    rec = {'created': [], 'changes': []}
    build._add_sun(scene, rec, 'LAP preview sun', 13, 3.5)
    if scene.world is None:
        scene.world = bpy.data.worlds.new('LAP preview world')
    w, bg = build._world(scene, {'changes': []})
    bg.inputs['Color'].default_value = (0.6, 0.62, 0.66, 1.0)
    bg.inputs['Strength'].default_value = 0.8
    return True


def render(scene, out):
    setup_render(scene, out)
    bpy.ops.render.render(write_still=True, scene=scene.name)


try:
    scene = pick_scene()
    if job.get('new'):
        scene = build.new_scene(job.get('title') or 'LAP scene')
    if job.get('mode') == 'view':
        # A read: the scene as it is, from a chosen side or through its own camera. Nothing is applied.
        dirs = {'iso': None, 'top': (0, -0.02, 1), 'front': (0, -1, 0.18), 'back': (0, 1, 0.18), 'left': (-1, 0, 0.18), 'right': (1, 0, 0.18)}
        if job.get('view') == 'camera' and scene.camera:
            cam = scene.camera
        else:
            cam = build._new_camera(scene, 'LAP preview camera')
            cam.data.lens = 35
            only = {job['target']} if job.get('target') and job['target'] in scene.objects else None
            build.frame_all(scene, cam, dirs.get(job.get('view')), only)
            scene.camera = cam
        result['temp_light'] = light_if_dark(scene)
        render(scene, job['after'])
        result['ok'] = True
        raise SystemExit
    steps, issues, _ = engine.validate(job['ops'], engine.snapshot(scene), scene=scene)
    build.apply(scene, steps)
    cam = build._new_camera(scene, 'LAP preview camera')
    cam.data.lens = 35
    build.frame_all(scene, cam)
    scene.camera = cam
    result['temp_light'] = light_if_dark(scene)
    view = {'location': list(cam.location), 'rotation': list(cam.rotation_euler), 'lens': cam.data.lens,
            'clip': [cam.data.clip_start, cam.data.clip_end]}
    render(scene, job['after'])

    if not job.get('new') and job.get('before'):
        bpy.ops.wm.open_mainfile(filepath=job['copy'])
        scene = pick_scene()
        cam = build._new_camera(scene, 'LAP preview camera')
        cam.location, cam.rotation_euler, cam.data.lens = view['location'], view['rotation'], view['lens']
        cam.data.clip_start, cam.data.clip_end = view['clip']
        scene.camera = cam
        light_if_dark(scene)
        render(scene, job['before'])
    result['ok'] = True
except SystemExit:
    pass
except Exception as exc:  # reported to the add-on, shown on the preview page
    import traceback
    result['error'] = f'{type(exc).__name__}: {exc}'
    result['trace'] = traceback.format_exc()[-2000:]
result['seconds'] = round(time.time() - t0, 2)
with open(job['result'], 'w', encoding='utf-8') as f:
    json.dump(result, f)
