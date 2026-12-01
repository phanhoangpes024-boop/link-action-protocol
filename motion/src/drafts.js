// Drafts store immutable ops, separately from projects. Only POST creates a draft or a project (INV-1).
// An index in memory (read from disk once) keeps adding a draft cheap; each sender holds a few live drafts at a
// time, so nobody can fill the store for everyone else.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isId, newId } from './store.js';

export const DRAFT_PATH = '/drafts';
export const DRAFT_DAYS = 1;
const CAPACITY = 2000;
export const DRAFTS_PER_SENDER = 10;

/** A sender as a short hash: the store never keeps an address. */
const senderOf = (who) => createHash('sha256').update('draft|' + String(who ?? '')).digest('base64url').slice(0, 12);

export function createDrafts({ dir, now, projectExists }) {
  const folder = dir && join(dir, 'drafts');
  if (folder) mkdirSync(folder, { recursive: true, mode: 0o700 });
  const memory = new Map();
  const index = new Map(); // id -> { until, sender }
  const path = (id) => join(folder, id + '.json');

  function read(id) {
    if (!isId(id)) return null;
    if (!folder) return memory.get(id) ?? null;
    try { return JSON.parse(readFileSync(path(id), 'utf8')); }
    catch (err) { if (err.code !== 'ENOENT') throw err; return null; }
  }
  function drop(id) {
    index.delete(id);
    if (folder) { try { unlinkSync(path(id)); } catch { /* already gone */ } } else memory.delete(id);
  }
  if (folder) for (const name of readdirSync(folder).filter((n) => n.endsWith('.json'))) {
    const e = read(name.slice(0, -5));
    if (e) index.set(e.id, { until: e.until, sender: e.sender ?? '' });
  }

  return {
    get(id) {
      const meta = index.get(id);
      if (!meta || meta.until <= now()) return null;
      return read(id);
    },
    /** Returns the draft, or { error: 'sender' | 'full' } when this sender or the whole store is at its limit. */
    add(ops, { who, limit = DRAFTS_PER_SENDER } = {}) {
      const time = now();
      for (const [id, meta] of index) if (meta.until <= time) drop(id);
      const sender = senderOf(who);
      if ([...index.values()].filter((m) => m.sender === sender).length >= limit) return { error: 'sender' };
      if (index.size >= CAPACITY) return { error: 'full' };
      let id;
      do id = newId(); while (index.has(id) || read(id) || projectExists(id));
      const entry = { id, ops, until: time + DRAFT_DAYS * 86_400_000, sender };
      if (folder) {
        const tmp = path(id) + '.tmp';
        writeFileSync(tmp, JSON.stringify(entry), { flag: 'wx', mode: 0o600 });
        renameSync(tmp, path(id));
      } else memory.set(id, entry);
      index.set(id, { until: entry.until, sender });
      return entry;
    },
  };
}
