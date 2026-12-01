import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(root,'plugin','lap_krita','config.json'),'utf8'));
const archive = `lap_krita-${config.version}.zip`;
fs.mkdirSync(path.join(root, 'dist'), {recursive:true});
const python = process.platform === 'win32' ? 'python' : 'python3';
const code = `from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(r'''${root}''')
with ZipFile(root / 'dist' / '${archive}', 'w', ZIP_DEFLATED) as z:
    for p in sorted((root / 'plugin').rglob('*')):
        if p.is_file() and '__pycache__' not in p.parts and p.suffix != '.pyc':
            z.write(p, p.relative_to(root / 'plugin'))
`;
const result = spawnSync(python, ['-c', code], {encoding:'utf8'});
if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'Build failed');
console.log(path.join(root, 'dist', archive));
