// LAP for Blender on the website: guide generated from the add-on's ops.json (INV-9), the human page,
// the hand-over page. The add-on itself is tested inside Blender: npm run test:blender.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';
import { SPEC, LOCAL, examples, guideText } from '../blender/guide.mjs';

const app = createApp({ db: openDb(':memory:'), config: { dbPath: ':memory:', publicBaseUrl: 'https://hub.example', sessionSecret: 's' }, checker: async () => ({}) });
const text = async (p) => (await app.request(p)).text();

test('The guide inside the add-on is generated from ops.json and up to date (run node blender/build.mjs)', () => {
  const shipped = fs.readFileSync(new URL('../blender/addon/lap_blender/guide.md', import.meta.url), 'utf8');
  assert.equal(shipped, guideText('{BASE}'));
});

test('The website serves the same guide with the local address, first thing in the file', async () => {
  const res = await app.request('/blender/llms.txt');
  assert.match(res.headers.get('content-type'), /text\/plain/);
  const body = await res.text();
  assert.equal(body, guideText(LOCAL));
  assert.ok(body.startsWith('# LAP for Blender'));
  for (const op of Object.keys(SPEC.ops)) assert.ok(body.includes(`- ${op}:`), op);
  for (const kit of Object.keys(SPEC.kits)) assert.ok(body.includes(kit), kit);
  assert.ok(body.length < 12000, `guide is ${body.length} characters`);
});

test('Example links only use declared operations, shapes, kits, materials and skies', () => {
  for (const x of examples(LOCAL)) {
    const url = new URL(x.url);
    assert.equal(url.origin, LOCAL);
    for (const step of url.searchParams.get('ops').split(';')) {
      const [op, rest = ''] = step.split(':');
      assert.ok(SPEC.ops[op], `op ${op}`);
      const [target, ...params] = rest.split(',');
      if (op === 'add') assert.ok(SPEC.kits[target] || SPEC.shapes[target], `add ${target}`);
      for (const p of params.concat(target.includes('=') ? [target] : [])) {
        const [k, v] = p.split('=');
        if (!v) continue;
        assert.ok(k in SPEC.ops[op].params || SPEC.ops[op].free, `${op} ${k}`);
        if (k === 'material' || k === 'preset') assert.ok(SPEC.presets[v], v);
        if (k === 'sky') assert.ok(SPEC.skies[v], v);
      }
    }
  }
});

test('The Blender page offers the download, install steps, examples and the vocabulary in both languages', async () => {
  assert.ok(fs.existsSync(new URL('../site/public/downloads/lap_blender.zip', import.meta.url)), 'run node blender/build.mjs');
  for (const lang of ['vi', 'en']) {
    const html = await text(`/blender?lang=${lang}`);
    assert.ok(html.includes('href="/downloads/lap_blender.zip"'), lang);
    assert.ok(html.includes(`${LOCAL}/edit?scene=new`), `${lang} example`);
    for (const kit of Object.keys(SPEC.kits)) assert.ok(html.includes(`<code>${kit}</code>`), kit);
    assert.match(html, /"@type":"SoftwareApplication"/);
  }
  assert.ok((await text('/sitemap.xml')).includes('/blender?lang=vi'));
  assert.ok((await text('/showcase?lang=en')).includes('href="/showcase/blender"'));
});

test('The hand-over page shows the steps escaped and links to the same request on 127.0.0.1; it is not indexed', async () => {
  const html = await text('/blender/go?lang=en&scene=new&title=Study&ops=' + encodeURIComponent('add:table,name=<b>x</b>;camera:auto'));
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!html.includes('<b>x</b>'));
  assert.match(html, /href="http:\/\/127\.0\.0\.1:8795\/edit\?ops=add%3Atable%2Cname%3D%3Cb%3Ex%3C%2Fb%3E%3Bcamera%3Aauto&amp;scene=new&amp;title=Study&amp;lang=en"/);
  assert.match(html, /<meta name="robots" content="noindex/);
});
