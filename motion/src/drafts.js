// Drafts store immutable ops, separately from projects. Only POST creates a draft or a project (INV-1).
import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isId, newId } from './store.js';

export const DRAFT_PATH = '/drafts';
export const DRAFT_DAYS = 7;
const CAPACITY = 512;

export function createDrafts({ dir, now, projectExists }) {
  const folder = dir && join(dir, 'drafts');
  if (folder) mkdirSync(folder, { recursive: true, mode: 0o700 });
  const memory = new Map();
  const path = id => join(folder, id + '.json');

  function read(id) {
    if (!isId(id)) return null;
    if (!folder) return memory.get(id) ?? null;
    try { return JSON.parse(readFileSync(path(id), 'utf8')); }
    catch (err) { if (err.code !== 'ENOENT') throw err; return null; }
  }

  return {
    get(id) {
      const entry = read(id);
      return entry && entry.until > now() ? entry : null;
    },
    add(ops) {
      const ids = folder ? readdirSync(folder).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)) : [...memory.keys()];
      const time = now();
      let count = 0;
      for (const id of ids) {
        const entry = read(id);
        if (!entry) continue;
        if (entry.until > time) count++;
        else if (folder) unlinkSync(path(id));
        else memory.delete(id);
      }
      if (count >= CAPACITY) return null;
      let id;
      do id = newId(); while (read(id) || projectExists(id));
      const entry = { id, ops, until: time + DRAFT_DAYS * 86_400_000 };
      if (folder) {
        const tmp = path(id) + '.tmp';
        writeFileSync(tmp, JSON.stringify(entry), { flag: 'wx', mode: 0o600 });
        renameSync(tmp, path(id));
      } else memory.set(id, entry);
      return entry;
    },
  };
}
