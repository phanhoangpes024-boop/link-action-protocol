"""Install only LAP's own files and enable its own Krita plugin setting."""
import argparse
import datetime
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys


def enable_plugin(config, key):
    content = config.read_text(encoding='utf-8') if config.exists() else ''
    if config.exists():
        stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        shutil.copy2(config, config.with_name(config.name + '.lap-backup-' + stamp))
    pattern = r'(?m)^' + re.escape(key) + r'=.*$'
    if re.search(pattern, content):
        content = re.sub(pattern, key + '=true', content)
    elif re.search(r'(?m)^\[python\]\s*$', content):
        content = re.sub(r'(?m)^\[python\]\s*$', '[python]\n' + key + '=true', content, count=1)
    else:
        content += '\n[python]\n' + key + '=true\n'
    config.parent.mkdir(parents=True, exist_ok=True)
    config.write_text(content, encoding='utf-8')


def install():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser()
    parser.add_argument('--resource-dir', type=Path)
    parser.add_argument('--config', type=Path)
    args = parser.parse_args()
    if sys.platform != 'win32' and (not args.resource_dir or not args.config):
        parser.error('Specify --resource-dir and --config on non-Windows platforms.')
    if sys.platform == 'win32':
        result = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq krita.exe', '/FO', 'CSV'], capture_output=True, text=True)
        if 'krita.exe' in result.stdout.lower():
            raise SystemExit('Đóng Krita trước khi cài để cấu hình không bị ghi đè khi thoát.')
    resources = args.resource_dir or Path(os.environ['APPDATA']) / 'krita'
    config = args.config or Path(os.environ['LOCALAPPDATA']) / 'kritarc'
    source = Path(__file__).parent / 'plugin'
    target = resources / 'pykrita'
    target.mkdir(parents=True, exist_ok=True)
    existing = target / 'lap_krita'
    if existing.exists():
        stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        shutil.copytree(existing, resources / 'lap-krita-backups' / stamp)
    shutil.copytree(source / 'lap_krita', existing, dirs_exist_ok=True, ignore=shutil.ignore_patterns('__pycache__', '*.pyc'))
    shutil.copy2(source / 'lap_krita.desktop', target / 'lap_krita.desktop')
    enable_plugin(config, 'enable_lap_krita')
    print('Đã cài LAP Krita. Mở Krita, chọn Tools > Scripts > LAP · Mở trang xem trước.')
    print('http://127.0.0.1:8796/')


if __name__ == '__main__':
    install()
