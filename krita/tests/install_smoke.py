"""Prepare the temporary native test plugin while Krita is closed."""
import os
from pathlib import Path
import shutil
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from install import enable_plugin

root = Path(__file__).parent / 'native_plugin'
destination = Path(os.environ['APPDATA']) / 'krita' / 'pykrita'
shutil.copytree(root / 'lap_krita_smoke', destination / 'lap_krita_smoke', dirs_exist_ok=True)
shutil.copy2(root / 'lap_krita_smoke.desktop', destination / 'lap_krita_smoke.desktop')
enable_plugin(Path(os.environ['LOCALAPPDATA']) / 'kritarc', 'enable_lap_krita_smoke')
