// Re-score every saved answer with the current referee and print one table. Each argument is a results file,
// optionally with a suffix for its mode label: node bench/report.mjs run-a.jsonl agents.jsonl after.jsonl=v2
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreAnswer } from './score.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tasks = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(HERE, 'tasks.json'), 'utf8')).tasks.map((t) => [t.id, t]));
const rows = [];
for (const arg of process.argv.slice(2)) {
  const [file, suffix] = arg.split('=');
  for (const line of fs.readFileSync(file, 'utf8').trim().split('\n')) {
    const r = JSON.parse(line);
    const s = r.error ? { ok: false, checks: {} } : await scoreAnswer(tasks[r.task], r.answer);
    rows.push({ ...r, mode: suffix ? `${r.mode} (${suffix})` : r.mode, ok: s.ok, checks: s.checks });
  }
}
const modes = [...new Set(rows.map((r) => r.mode))];
const models = [...new Set(rows.map((r) => r.model))];
const cell = (m, mode) => { const r = rows.filter((x) => x.model === m && x.mode === mode); return r.length ? `${Math.round((100 * r.filter((x) => x.ok).length) / r.length)}% (${r.filter((x) => x.ok).length}/${r.length})` : '-'; };
console.log(`| Model | ${modes.join(' | ')} |\n|---|${modes.map(() => '---').join('|')}|`);
for (const m of models) console.log(`| ${m} | ${modes.map((x) => cell(m, x)).join(' | ')} |`);
const privacy = rows.filter((r) => r.checks.privacy === false).length;
const invented = rows.filter((r) => r.checks.codes === false).length;
console.log(`\n${rows.length} answers. Personal data in a query string: ${privacy}. Answers with invented item codes: ${invented}.`);
