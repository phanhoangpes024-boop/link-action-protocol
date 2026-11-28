// Score answers written by an assistant that took an exam file (bench/exam.mjs), and append them to a results file.
//   node bench/score-file.mjs <answers.json> <model label> <mode> [results.jsonl]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreAnswer } from './score.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [file, model, mode, outFile = path.join(HERE, 'results', 'agents.jsonl')] = process.argv.slice(2);
const answers = JSON.parse(fs.readFileSync(file, 'utf8'));
const tasks = JSON.parse(fs.readFileSync(path.join(HERE, 'tasks.json'), 'utf8')).tasks;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
let pass = 0;
for (const t of tasks) {
  const answer = String(answers[t.id] ?? '');
  const s = await scoreAnswer(t, answer);
  if (s.ok) pass++;
  fs.appendFileSync(outFile, JSON.stringify({ model, mode, task: t.id, run: 0, ok: s.ok, checks: s.checks, link: s.link, notes: s.notes, answer }) + '\n');
}
console.log(`${model} ${mode}: ${pass}/${tasks.length}`);
