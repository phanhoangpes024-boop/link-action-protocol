// LAP 1.0 specification (spec/PROTOCOL.md): schemas must be valid, examples must pass them,
// and the schemas must reject broken manifests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validateManifest = ajv.compile(read('spec/lap.schema.json'));
const validateResolution = ajv.compile(read('spec/resolution.schema.json'));
const EXAMPLES = fs.readdirSync(path.join(ROOT, 'spec', 'examples')).filter((f) => f.endsWith('.manifest.json'));
const fmt = (v) => JSON.stringify(v.errors, null, 1);
// A phone number: "+" or a leading 0 followed by 9 to 14 digits.
const PHONE = /(?:\+|\b0)\d{9,14}\b/;

test('Four example manifests exist: booking, render, publish, device', () => {
  assert.deepEqual(EXAMPLES.sort(), ['booking.manifest.json', 'device.manifest.json', 'publish.manifest.json', 'render.manifest.json']);
});

for (const f of EXAMPLES) {
  test(`Example ${f} validates against the schema`, () => {
    const m = read(`spec/examples/${f}`);
    assert.ok(validateManifest(m), fmt(validateManifest));
  });
}

test('Example resolution is valid and contains no personal data', () => {
  const r = read('spec/examples/resolution.example.json');
  assert.ok(validateResolution(r), fmt(validateResolution));
  assert.ok(!PHONE.test(JSON.stringify(r)), 'no phone number');
});

test('Every example link belongs to the provider origin', () => {
  for (const f of EXAMPLES) {
    const m = read(`spec/examples/${f}`);
    const origin = new URL(m.provider.url).origin;
    for (const a of m.actions) {
      for (const ex of a.examples) assert.equal(new URL(ex.url).origin, origin, `${f} ${a.id}`);
      assert.ok(a.url_template.startsWith(origin), `${f} ${a.id} template`);
    }
  }
});

test('No personal data in the query string of any example (INV-2)', () => {
  for (const f of EXAMPLES) {
    for (const a of read(`spec/examples/${f}`).actions) {
      for (const ex of a.examples) {
        const u = new URL(ex.url);
        assert.ok(!PHONE.test(u.search), `${a.id}: phone number in query`);
        for (const k of ['name', 'full_name', 'phone', 'tel', 'address', 'email']) assert.ok(!u.searchParams.has(k), `${a.id}: ${k} in query`);
      }
    }
  }
});

test('Every undo points to an action declared in the same manifest (PROTOCOL 5.7, C-16)', () => {
  let seen = 0;
  for (const f of EXAMPLES) {
    const m = read(`spec/examples/${f}`);
    const ids = new Set(m.actions.map((a) => a.id));
    for (const a of m.actions.filter((x) => x.undo)) { seen++; assert.ok(ids.has(a.undo.action), `${f} ${a.id} -> ${a.undo.action}`); }
  }
  assert.ok(seen >= 1, 'at least one example declares undo');
});

test('Schema: signed receipts need keys.jwks; undo needs a valid action id', () => {
  const signed = { receipt: { url_template: 'https://x.example/r/{id}', signed: true } };
  assert.ok(!validateManifest(manifestWith(signed)), 'signed receipts without keys');
  assert.ok(validateManifest(manifestWith(signed, { keys: { jwks: 'https://x.example/jwks.json' } })), fmt(validateManifest));
  assert.ok(validateManifest(manifestWith({ undo: { action: 'a.cancel', within_seconds: 60 } })), fmt(validateManifest));
  assert.ok(!validateManifest(manifestWith({ undo: { action: 'Not An Id' } })));
  assert.ok(!validateManifest(manifestWith({ undo: { within_seconds: 60 } })));
});

test('Every actuator in the device example has an R0 stop action (PROTOCOL 9.3)', () => {
  const m = read('spec/examples/device.manifest.json');
  const stop = m.actions.find((a) => a.id === 'device.stop');
  assert.ok(stop && stop.risk === 'R0');
});

function manifestWith(action, extra = {}) {
  return {
    lap: '1.0', updated: '2026-11-26T00:00:00Z', provider: { name: 'X', url: 'https://x.example' },
    actions: [{ id: 'a.b', kind: 'propose', risk: 'R1', summary: 'Do a thing', url_template: 'https://x.example/a{?q}', params: {},
      commit: { consent: 'interactive' }, receipt: { url_template: 'https://x.example/r/{id}' }, examples: [{ utterance: 'u', url: 'https://x.example/a' }], ...action }],
    ...extra,
  };
}

test('Schema rejects an R3 action that only needs a click (must be strong)', () => {
  assert.ok(validateManifest(manifestWith({ risk: 'R3', commit: { consent: 'strong' } })), fmt(validateManifest));
  assert.ok(!validateManifest(manifestWith({ risk: 'R3', commit: { consent: 'interactive' } })));
});

test('Schema rejects: execute at R3, execute without endpoint, render with risk, propose without receipt', () => {
  const ex = { kind: 'execute', commit: { consent: 'signed_or_interactive' } };
  const endpoint = { execute: { endpoint: 'https://x.example/lp/execute', algs: ['EdDSA'] } };
  assert.ok(validateManifest(manifestWith(ex, endpoint)), fmt(validateManifest));
  assert.ok(!validateManifest(manifestWith(ex)), 'execute needs an endpoint');
  assert.ok(!validateManifest(manifestWith({ ...ex, risk: 'R3', commit: { consent: 'strong' } }, endpoint)), 'execute must not be R3');
  assert.ok(!validateManifest(manifestWith({ kind: 'render', risk: 'R1', commit: undefined, receipt: undefined })), 'render must be R0');
  assert.ok(!validateManifest(manifestWith({ receipt: undefined })), 'propose needs a receipt');
  assert.ok(!validateManifest(manifestWith({ examples: [] })), 'at least one example');
});

test('Resolution: failure statuses must carry an issue', () => {
  const base = { lap: '1.0', action: 'a.b', summary: 's', risk: 'R1' };
  assert.ok(validateResolution({ ...base, status: 'ready', issues: [] }));
  assert.ok(!validateResolution({ ...base, status: 'invalid', issues: [] }));
  assert.ok(!validateResolution({ ...base, status: 'ready', issues: [{ code: 'made_up_code', message: 'x' }] }));
});

test('Spec files use the right discovery path and never agent-card.json for this protocol', () => {
  const proto = fs.readFileSync(path.join(ROOT, 'spec', 'PROTOCOL.md'), 'utf8');
  assert.match(proto, /\/\.well-known\/lap\.json/);
  assert.ok(!/link-protocol|Link Protocol\b(?! \()/.test(proto), 'no old name');
  assert.match(proto, /MUST NOT use `\/\.well-known\/agent-card\.json`/);
  const agents = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
  for (const id of ['INV-1', 'INV-9', 'C-01', 'C-11']) assert.ok(agents.includes(id) || proto.includes(id), id);
});

test('No em dash (U+2014) in project source or docs', () => {
  const skip = new Set(['node_modules', 'data', '.git']);
  const bad = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|mjs|cjs|json|md|html|css|txt)$/.test(e.name) && fs.readFileSync(p, 'utf8').includes(String.fromCharCode(0x2014))) bad.push(path.relative(ROOT, p));
    }
  };
  walk(ROOT);
  assert.deepEqual(bad, []);
});
