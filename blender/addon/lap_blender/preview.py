"""Preview images: a copy of the scene, a background Blender, two PNGs. One render at a time, cached by key.

The copy is written with bpy.data.libraries.write, which saves data blocks to a new file without running
operators or save handlers and without touching the open file: opening a link changes nothing (INV-1).
"""
import json
import os
import shutil
import subprocess
import tempfile
import threading

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))


class Previews:
    def __init__(self, call_main):
        self.call_main = call_main
        self.dir = tempfile.mkdtemp(prefix='lap_blender_')
        self.lock = threading.Lock()
        self.one_at_a_time = threading.Semaphore(1)
        self.state = {}
        self.copies = {}
        self.settings = {'engine': 'CYCLES', 'samples': 24}

    def close(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def path(self, key, which):
        return os.path.join(self.dir, f'{key}-{which}.png')

    def _copy(self, scene_hash):
        """Write the current file's scenes to a temporary .blend, once per scene state."""
        if scene_hash in self.copies and os.path.exists(self.copies[scene_hash]):
            return self.copies[scene_hash]
        target = os.path.join(self.dir, f'scene-{scene_hash}.blend')

        def write():
            blocks = set(bpy.data.scenes)
            bpy.data.libraries.write(target, blocks, fake_user=False, path_remap='ABSOLUTE', compress=False)
            return bpy.context.scene.name

        scene_name = self.call_main(write)
        self.copies[scene_hash] = target
        self.copies[scene_hash + ':scene'] = scene_name
        return target

    def get(self, key, job, timeout=150):
        """Block until both images for this key exist; returns the runner result."""
        with self.lock:
            st = self.state.get(key)
            if st is None:
                st = {'event': threading.Event(), 'result': None}
                self.state[key] = st
                threading.Thread(target=self._render, args=(key, job, st), daemon=True).start()
        st['event'].wait(timeout)
        return st['result'] or {'ok': False, 'error': 'Preview is still rendering.'}

    def _render(self, key, job, st):
        try:
            with self.one_at_a_time:
                copy = self._copy(job['hash'])
                spec = {
                    'addon_parent': os.path.dirname(HERE),
                    'copy': copy,
                    'scene_name': self.copies.get(job['hash'] + ':scene'),
                    'ops': job['ops'], 'new': job['new'], 'title': job['title'],
                    'after': self.path(key, 'after'), 'before': self.path(key, 'before'),
                    'result': os.path.join(self.dir, f'{key}.json'),
                    'engine': self.settings['engine'], 'samples': self.settings['samples'],
                }
                spec.update(job.get('extra') or {})
                job_file = os.path.join(self.dir, f'{key}-job.json')
                with open(job_file, 'w', encoding='utf-8') as f:
                    json.dump(spec, f)
                cmd = [bpy.app.binary_path, '-b', '--factory-startup', copy, '--python', os.path.join(HERE, 'runner.py'), '--', job_file]
                flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
                proc = subprocess.run(cmd, capture_output=True, text=True, timeout=140, creationflags=flags)
                try:
                    with open(spec['result'], encoding='utf-8') as f:
                        st['result'] = json.load(f)
                except OSError:
                    st['result'] = {'ok': False, 'error': 'The preview Blender stopped: ' + (proc.stderr or proc.stdout or '')[-600:]}
        except subprocess.TimeoutExpired:
            st['result'] = {'ok': False, 'error': 'The preview took longer than 140 seconds.'}
        except Exception as exc:
            st['result'] = {'ok': False, 'error': f'{type(exc).__name__}: {exc}'}
        finally:
            st['event'].set()
