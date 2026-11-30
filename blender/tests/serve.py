"""Run LAP for Blender without the Blender window, for development, demos and screenshots.

blender -b [scene.blend] --factory-startup --python blender/tests/serve.py
Then open http://127.0.0.1:8795/ . Ctrl+C to stop. (LAP_PORT and LAP_ENGINE change the port and preview engine.)
"""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'addon'))
from lap_blender import server  # noqa: E402

port = int(os.environ.get('LAP_PORT', '8795'))
server.start(port=port, engine_name=os.environ.get('LAP_ENGINE', 'CYCLES'), samples=int(os.environ.get('LAP_SAMPLES', '24')), register_timer=False)
print('LAP for Blender:', server.STATE.base if server.running() else server.STATE.error, flush=True)
try:
    while server.running():
        server.pump()
        time.sleep(0.02)
except KeyboardInterrupt:
    server.stop()
