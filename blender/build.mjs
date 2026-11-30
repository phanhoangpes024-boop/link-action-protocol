// Build LAP for Blender: write the agent guide into the add-on, then package the add-on as a Blender
// extension zip for the website (site/public/downloads). Run: node blender/build.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPEC, guideText } from './guide.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const addon = path.join(here, 'addon', 'lap_blender');
writeFileSync(path.join(addon, 'guide.md'), guideText('{BASE}'));
console.log('wrote guide.md');

const blender = [process.env.BLENDER_PATH, 'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe', 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe',
  'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe', '/Applications/Blender.app/Contents/MacOS/Blender', '/usr/bin/blender'].find((p) => p && existsSync(p));
if (!blender) {
  console.log('Blender not found (set BLENDER_PATH): skipped the zip.');
  process.exit(0);
}
const out = path.join(here, '..', 'site', 'public', 'downloads');
mkdirSync(out, { recursive: true });
execFileSync(blender, ['--factory-startup', '--command', 'extension', 'build', '--source-dir', addon, '--output-dir', out], { stdio: 'inherit' });
const zip = path.join(out, `lap_blender-${SPEC.version}.zip`);
copyFileSync(zip, path.join(out, 'lap_blender.zip'));
console.log('wrote', zip, 'and lap_blender.zip');
