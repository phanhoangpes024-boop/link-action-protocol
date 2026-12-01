// Projects on disk (or in memory for tests): versions, receipts, idempotency keys and agent grants.
// One JSON file per project. Writes go through a temp file and a rename so a crash never leaves half a file.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIMITS } from './core/vocab.js';

const ID_RE = /^[a-z2-7]{12}$/;
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
/** 12 base32 characters: 60 random bits. */
export function newId() {
  const b = randomBytes(12);
  let s = '';
  for (const x of b) s += B32[x & 31];
  return s;
}
export const isId = (s) => ID_RE.test(String(s ?? ''));
export const sha = (s) => createHash('sha256').update(String(s)).digest('base64url');

export function createStore({ dir = null, now = () => Date.now() } = {}) {
  const mem = new Map();
  if (dir) mkdirSync(join(dir, 'projects'), { recursive: true });
  let secret;
  if (dir) {
    const f = join(dir, 'secret.key');
    if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('base64url'), { mode: 0o600 });
    secret = readFileSync(f, 'utf8').trim();
  } else secret = randomBytes(32).toString('base64url');

  const file = (id) => join(dir, 'projects', `${id}.json`);
  function load(id) {
    if (!isId(id)) return null;
    if (mem.has(id)) return mem.get(id);
    if (!dir || !existsSync(file(id))) return null;
    const p = JSON.parse(readFileSync(file(id), 'utf8'));
    mem.set(id, p);
    if (mem.size > 500) mem.delete(mem.keys().next().value);
    return p;
  }
  function save(p) {
    mem.set(p.id, p);
    if (!dir) return;
    const tmp = file(p.id) + '.tmp';
    writeFileSync(tmp, JSON.stringify(p));
    renameSync(tmp, file(p.id));
  }
  const iso = () => new Date(now()).toISOString();

  function record(p, { by, ops, changes, prevVersion, kind = 'apply', undoOf = null }) {
    let rid;
    do rid = newId(); while (p.receipts[rid]);
    const r = { id: rid, kind, version: p.version, prev_version: prevVersion, at: iso(), by, ops, changes, status: 'committed', undo_of: undoOf, undone_by: null };
    p.receipts[rid] = r;
    p.history.push({ version: p.version, rid, at: r.at, by, kind });
    // Keep the newest versions only; their receipts stay but can no longer be undone.
    const keep = new Set(p.history.slice(-LIMITS.history).map((h) => h.version));
    keep.add(p.version);
    for (const v of Object.keys(p.snapshots)) if (!keep.has(Number(v))) delete p.snapshots[v];
    p.history = p.history.slice(-LIMITS.history * 2);
    return r;
  }

  return {
    now: iso,
    get: load,
    /** A new project from a document. */
    create(doc, { ops, changes, idem, projectId }) {
      let id = projectId;
      if (id && load(id)) throw new Error('Project id already exists');
      if (!id) do id = newId(); while (load(id));
      const p = { id, created: iso(), updated: iso(), version: 1, doc, snapshots: { 1: doc }, history: [], receipts: {}, idem: {}, grants: [] };
      const r = record(p, { by: 'page', ops, changes, prevVersion: 0, kind: 'create' });
      if (idem) p.idem[idem] = r.id;
      save(p);
      return { project: p, receipt: r };
    },
    /** Commit a new document as the next version. */
    commit(p, doc, { by, ops, changes, idem }) {
      const prev = p.version;
      p.version += 1;
      p.doc = doc;
      p.snapshots[p.version] = doc;
      p.updated = iso();
      const r = record(p, { by, ops, changes, prevVersion: prev });
      if (idem) {
        p.idem[idem] = r.id;
        const keys = Object.keys(p.idem);
        if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete p.idem[k];
      }
      save(p);
      return r;
    },
    /** Undo one receipt: only the newest change can be undone, so later work is never lost silently. */
    undo(p, rid, by) {
      const r = p.receipts[rid];
      if (!r) return { error: 'unknown' };
      if (r.status === 'undone') return { error: 'already', receipt: r };
      if (r.kind === 'create') return { error: 'create' };
      if (p.version !== r.version) return { error: 'newer', receipt: r };
      const before = p.snapshots[r.prev_version];
      if (!before) return { error: 'gone', receipt: r };
      const prev = p.version;
      p.version += 1;
      p.doc = before;
      p.snapshots[p.version] = before;
      p.updated = iso();
      r.status = 'undone';
      const u = record(p, { by, ops: '', changes: [`Hoàn tác thay đổi ở phiên bản ${r.version}`], prevVersion: prev, kind: 'undo', undoOf: rid });
      r.undone_by = u.id;
      save(p);
      return { receipt: r, undo: u };
    },
    // Tokens tie a commit to the preview page the person saw: project, version and the exact ops (INV-3, INV-4).
    token(scope, version, ops) { return createHmac('sha256', secret).update(`${scope}|${version}|${sha(ops)}`).digest('base64url').slice(0, 32); },
    checkToken(token, scope, version, ops) {
      const want = Buffer.from(this.token(scope, version, ops));
      const got = Buffer.from(String(token ?? ''));
      return got.length === want.length && timingSafeEqual(got, want);
    },
    // Grants: a key the owner gives an agent. Time-boxed, counted, revocable; only the hash is stored.
    grant(p, { minutes, applies }) {
      const key = 'lm_' + randomBytes(24).toString('base64url');
      const g = { id: newId().slice(0, 8), hash: sha(key), created: iso(), until: new Date(now() + minutes * 60_000).toISOString(), left: applies, used: 0 };
      p.grants = p.grants.filter((x) => Date.parse(x.until) > now() && x.left > 0).concat(g).slice(-5);
      save(p);
      return { key, grant: g };
    },
    findGrant(p, key) {
      const h = sha(key ?? '');
      return p.grants.find((g) => g.hash === h && Date.parse(g.until) > now() && g.left > 0) ?? null;
    },
    useGrant(p, g) { g.left -= 1; g.used += 1; save(p); },
    revoke(p) { const n = p.grants.length; p.grants = []; save(p); return n; },
    activeGrants(p) { return p.grants.filter((g) => Date.parse(g.until) > now() && g.left > 0); },
  };
}
