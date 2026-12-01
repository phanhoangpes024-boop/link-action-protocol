import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const python = process.platform === 'win32' ? 'python' : 'python3';
function run(args) {
  const r = spawnSync(python, args, {cwd:root, encoding:'utf8', env:{...process.env, PYTHONIOENCODING:'utf-8'}});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
}
test('Krita LAP: HTTP conformance, privacy, idempotency and stale source rejection', () => {
  run(['-m','unittest','discover','-s','krita/tests','-p','test_*.py','-v']);
});
test('Krita LAP: manifest and resolutions validate against the normative schemas', () => {
  const fixtures = JSON.parse(run(['-c', `import sys,json
sys.path.insert(0,'krita/plugin')
from lap_krita import core
base='http://127.0.0.1:8796'
docs=[{'id':'d-123456abcdef','width':512,'height':512,'version':'1','layers':[{'code':'l01','type':'paintlayer'}]}]
queries=[('/create','ops=layer:sky;gradient:navy/teal'),('/edit','id=d-123456abcdef&ops=opacity:l01,value=30'),('/edit',''),('/create','ops=nope:x'),('/document','')]
print(json.dumps({'manifest':core.manifest(base),'resolutions':[core.resolve(base,p,q,docs)[0] for p,q in queries]}))` ]));
  const ajv = new Ajv2020({allErrors:true,strict:false}); addFormats(ajv);
  for (const [name, values] of [['lap', [fixtures.manifest]], ['resolution', fixtures.resolutions]]) {
    const validate = ajv.compile(JSON.parse(fs.readFileSync(path.join(root, 'spec', name + '.schema.json'))));
    for (const value of values) assert.ok(validate(value), JSON.stringify(validate.errors));
  }
  assert.deepEqual(fixtures.manifest.actions.map(a=>a.id), ['document.inspect','document.create','document.edit']);
  assert.ok(fixtures.manifest.actions.every(a=>!['execute'].includes(a.kind)));
});
