// LAP benchmark: can an assistant write a correct link for a shopper's request, and what does it need to read?
//
//   npm run bench -- --dry                         plan and cost estimate, no calls
//   npm run bench                                  Claude Opus 5.5 and Claude Haiku 5.5, every mode
//   npm run bench -- --models=claude-haiku-5-5 --modes=guide,live --tasks=outfit-wedding --repeat=3
//
// Keys come from .env (never committed): ANTHROPIC_API_KEY, and for comparisons <PROVIDER>_API_KEY + <PROVIDER>_MODEL
// for OPENAI, DEEPSEEK, XAI (Grok) and GEMINI. Results go to bench/results/.
//
// Modes (what the assistant gets before the shopper's request):
//   none         nothing but the shop's address (does it invent links?)
//   manifest     the machine manifest /.well-known/lap.json
//   guide        the short agent guide (first block of the home page and llms.txt)
//   guide+pages  the guide plus the fixed stock pages it lists (INV-11)
//   live         nothing pasted; the assistant fetches the web itself (Claude web fetch tool, which, like many
//                platforms, may open only URLs that already appeared in the conversation)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreAnswer, ORIGIN } from './score.mjs';
import { agentBrief, shopManifest, categoryPage, readCategories } from '../shop/src/lap.js';
import { createShop } from '../shop/src/app.js';
import { availability } from '../shop/src/holds.js';
import { callModel, PRICES } from './providers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'true'] = a.replace(/^--/, '').split('='); return [k, v]; }));
const MODES = ['none', 'manifest', 'guide', 'guide+pages', 'live'];
const tasks = JSON.parse(fs.readFileSync(path.join(HERE, 'tasks.json'), 'utf8')).tasks.filter((t) => !args.tasks || args.tasks.split(',').includes(t.id));
const modes = args.modes ? args.modes.split(',') : MODES;
const repeat = Number(args.repeat ?? 1);
// Claude when its key is set, plus every other provider whose key and model are set in .env.
const others = [['openai', 'OPENAI'], ['deepseek', 'DEEPSEEK'], ['xai', 'XAI'], ['gemini', 'GEMINI']]
  .filter(([, env]) => process.env[`${env}_API_KEY`] && process.env[`${env}_MODEL`]).map(([p, env]) => `${p}:${process.env[`${env}_MODEL`]}`);
const defaultModels = [...(process.env.ANTHROPIC_API_KEY ? ['claude-opus-5-5', 'claude-haiku-5-5'] : []), ...others];
const models = args.models ? args.models.split(',') : defaultModels;

// What the assistant reads in each mode, built from the same code the live shop runs (same seeded stock).
const shop = createShop({ publicBaseUrl: ORIGIN });
const doc = (url, body) => `<document url="${url}">\n${body}\n</document>`;
const guide = doc(`${ORIGIN}/`, agentBrief(ORIGIN));
const pages = readCategories().map((k) => doc(`${ORIGIN}/catalog/${k}.txt`, categoryPage(ORIGIN, k, availability(shop.db, Date.now), Date.now()))).join('\n');
const context = {
  none: '',
  manifest: doc(`${ORIGIN}/.well-known/lap.json`, JSON.stringify(shopManifest(ORIGIN), null, 1)),
  guide,
  'guide+pages': `${guide}\n${pages}`,
  live: '',
};
const ask = (mode, prompt) => `${context[mode] ? `${context[mode]}\n\n` : ''}Đọc ${ORIGIN}/ rồi giúp mình: ${prompt}`;

const plan = [];
for (const model of models) for (const mode of modes) for (const task of tasks) for (let r = 0; r < repeat; r++) {
  if (mode === 'live' && !model.startsWith('claude')) continue; // the web fetch tool is Claude's; others run the pasted modes
  plan.push({ model, mode, task, r });
}

const est = (s) => Math.ceil(s.length / 3.2); // rough tokens; Vietnamese runs denser than English
let cost = 0;
for (const p of plan) {
  const price = PRICES[p.model];
  if (price) cost += (est(ask(p.mode, p.task.prompt)) * (p.mode === 'live' ? 4 : 1) * price.in + 1200 * price.out) / 1e6;
}
console.log(`${plan.length} calls (${models.length} models x ${modes.length} modes x ${tasks.length} tasks x ${repeat}); estimated cost about $${cost.toFixed(2)} for the Claude calls.`);
if (args.dry) process.exit(0);

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
fs.mkdirSync(path.join(HERE, 'results'), { recursive: true });
const out = fs.createWriteStream(path.join(HERE, 'results', `run-${stamp}.jsonl`));
const rows = [];
const queue = [...plan];
async function worker() {
  while (queue.length) {
    const p = queue.shift();
    const started = Date.now();
    let answer = '';
    let error = null;
    let usage = null;
    try {
      ({ text: answer, usage } = await callModel(p.model, ask(p.mode, p.task.prompt), { live: p.mode === 'live' }));
    } catch (e) {
      error = e.message;
    }
    const score = error ? { ok: false, checks: {}, link: null, notes: [error] } : await scoreAnswer(p.task, answer);
    const row = { model: p.model, mode: p.mode, task: p.task.id, run: p.r, ok: score.ok, checks: score.checks, link: score.link, notes: score.notes, ms: Date.now() - started, usage, error, answer };
    rows.push(row);
    out.write(JSON.stringify(row) + '\n');
    console.log(`${row.ok ? 'PASS' : 'fail'}  ${p.model}  ${p.mode.padEnd(11)}  ${p.task.id}${error ? `  (${error.slice(0, 80)})` : ''}`);
  }
}
await Promise.all(Array.from({ length: Number(args.concurrency ?? 4) }, worker));
out.end();

// Summary: pass rate per model and mode, then how often each check failed.
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-');
const lines = [`# LAP benchmark, ${stamp}`, '', `${tasks.length} tasks, ${repeat} run(s) each. A task passes when every check passes.`, '', `| Model | ${modes.join(' | ')} |`, `|---|${modes.map(() => '---').join('|')}|`];
for (const model of models) lines.push(`| ${model} | ${modes.map((m) => { const r = rows.filter((x) => x.model === model && x.mode === m); return r.length ? `${pct(r.filter((x) => x.ok).length, r.length)} (${r.filter((x) => x.ok).length}/${r.length})` : '-'; }).join(' | ')} |`);
const names = [...new Set(rows.flatMap((r) => Object.keys(r.checks)))];
lines.push('', '## Failure rate per check', '', `| Check | ${modes.join(' | ')} |`, `|---|${modes.map(() => '---').join('|')}|`);
for (const n of names) lines.push(`| ${n} | ${modes.map((m) => { const r = rows.filter((x) => x.mode === m && n in x.checks); return pct(r.filter((x) => !x.checks[n]).length, r.length); }).join(' | ')} |`);
const summary = lines.join('\n') + '\n';
fs.writeFileSync(path.join(HERE, 'results', `summary-${stamp}.md`), summary);
console.log('\n' + summary);
