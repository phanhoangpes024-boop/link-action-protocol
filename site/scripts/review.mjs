// Review submissions from the server's command line, the same way the /admin page does.
// For an operator (or a coding agent the operator asked) who has shell access to the server.
//
//   node --env-file=.env site/scripts/review.mjs list
//   node --env-file=.env site/scripts/review.mjs check <id|pending>
//   node --env-file=.env site/scripts/review.mjs approve <id> [category]
//   node --env-file=.env site/scripts/review.mjs reject <id> <reason>
//
// Personal data (the submitter's contact) is never printed.
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { checkSite } from '../src/checker.js';
import { refreshIcon } from '../src/favicon.js';
import { CATEGORIES } from '../src/catalog.js';

const config = loadConfig();
const db = openDb(config.dbPath);
const [cmd = 'list', arg, ...rest] = process.argv.slice(2);
const CATEGORY = new Set(CATEGORIES.map((c) => c.key));
const when = (ms) => (ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '-');

function summary(s) {
  const r = s.report_json ? JSON.parse(s.report_json) : null;
  return [
    `#${s.id}  ${s.status.toUpperCase()}  ${s.origin}`,
    `  name: ${s.name ?? '-'}  |  category: ${s.category ?? '-'}  |  submitted ${when(s.created_at)}  |  checked ${when(s.checked_at)}`,
    `  check: ${r ? (r.ok ? `PASS, level ${r.level}` : 'FAIL') : 'not run'}  |  icon: ${s.icon_type ?? 'none'}  |  actions: ${r?.actions?.map((a) => a.id).join(', ') || '-'}  |  llms.txt: ${r?.llms_txt ? 'yes' : 'no'}`,
    ...(r?.errors ?? []).map((e) => `  error: ${e}`),
    ...(r?.warnings ?? []).map((w) => `  warning: ${w}`),
    s.description ? `  description: ${s.description}` : '',
  ].filter(Boolean).join('\n');
}

async function check(s) {
  const report = await checkSite(s.origin, { fetchOptions: { allowPrivate: config.checkerAllowPrivate } });
  const status = s.status === 'checking' ? 'pending' : s.status;
  db.prepare('UPDATE sites SET report_json = ?, level = ?, checked_at = ?, status = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(report), report.ok ? report.level : null, Date.now(), status, Date.now(), s.id);
  if (report.ok) await refreshIcon(db, s, { fetchOptions: { allowPrivate: config.checkerAllowPrivate } }).catch(() => null);
  return db.prepare('SELECT * FROM sites WHERE id = ?').get(s.id);
}

const byId = (id) => db.prepare('SELECT * FROM sites WHERE id = ?').get(Number(id));

if (cmd === 'list') {
  const rows = db.prepare("SELECT * FROM sites WHERE status IN ('checking','pending') ORDER BY created_at").all();
  console.log(rows.length ? rows.map(summary).join('\n\n') : 'No submissions waiting.');
} else if (cmd === 'check') {
  const rows = arg === 'pending' ? db.prepare("SELECT * FROM sites WHERE status IN ('checking','pending')").all() : [byId(arg)].filter(Boolean);
  if (!rows.length) console.log('Nothing to check.');
  for (const s of rows) console.log(summary(await check(s)) + '\n');
} else if (cmd === 'approve') {
  const s = byId(arg);
  if (!s) { console.error('No such id.'); process.exit(1); }
  if (!s.level) { console.error('Not passing the automated check; run "check" first.'); process.exit(1); }
  const cat = CATEGORY.has(rest[0]) ? rest[0] : s.category;
  const now = Date.now();
  db.prepare("UPDATE sites SET status = 'approved', category = ?, approved_at = ?, updated_at = ?, reject_reason = NULL, fail_count = 0 WHERE id = ?").run(cat, now, now, s.id);
  console.log(summary(byId(s.id)));
} else if (cmd === 'reject') {
  const s = byId(arg);
  if (!s) { console.error('No such id.'); process.exit(1); }
  db.prepare("UPDATE sites SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?").run(rest.join(' ').slice(0, 200) || 'Does not meet the requirements', Date.now(), s.id);
  console.log(summary(byId(s.id)));
} else {
  console.error('Usage: review.mjs list | check <id|pending> | approve <id> [category] | reject <id> <reason>');
  process.exit(1);
}
