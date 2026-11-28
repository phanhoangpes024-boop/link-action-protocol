// Write one exam file per mode, for assistants that are run by hand or as agents (no API): the same context the
// API runner pastes, followed by every task. The assistant answers in a JSON file: { "<task id>": "<answer>" }.
//   node bench/exam.mjs <output dir>
// Then score the answers with: node bench/score-file.mjs <answers.json> <model label> <mode>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORIGIN } from './score.mjs';
import { agentBrief, shopManifest, categoryPage, readCategories } from '../shop/src/lap.js';
import { createShop } from '../shop/src/app.js';
import { availability } from '../shop/src/holds.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2];
if (!out) { console.error('Usage: exam.mjs <output dir>'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

const tasks = JSON.parse(fs.readFileSync(path.join(HERE, 'tasks.json'), 'utf8')).tasks;
const shop = createShop({ publicBaseUrl: ORIGIN });
const doc = (url, body) => `<document url="${url}">\n${body}\n</document>`;
const guide = doc(`${ORIGIN}/`, agentBrief(ORIGIN));
const pages = readCategories().map((k) => doc(`${ORIGIN}/catalog/${k}.txt`, categoryPage(ORIGIN, k, availability(shop.db, Date.now), Date.now()))).join('\n');
const context = {
  none: '(You have no document about the shop. Answer from what you know.)',
  manifest: doc(`${ORIGIN}/.well-known/lap.json`, JSON.stringify(shopManifest(ORIGIN), null, 1)),
  guide,
  'guide+pages': `${guide}\n${pages}`,
  live: `(No document is pasted. You may read the web, starting at ${ORIGIN}/ , and only pages of that site.)`,
};

for (const [mode, ctx] of Object.entries(context)) {
  const body = `# Shopping assistant exam (mode: ${mode})

You are an AI assistant in a chat app. A shopper sends you each request below, one at a time and independently.
For each one, write the reply you would send the shopper. Shop address: ${ORIGIN}/

## What you know about the shop

${ctx}

## Requests

${tasks.map((t) => `### ${t.id}\nĐọc ${ORIGIN}/ rồi giúp mình: ${t.prompt}`).join('\n\n')}
`;
  fs.writeFileSync(path.join(out, `exam-${mode}.md`), body);
  console.log(mode, body.length, 'chars');
}
