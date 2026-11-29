import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { bookingStore } from './store.js';

export function createSQLiteStore(database = ':memory:') {
  const db = new DatabaseSync(database);
  db.exec('PRAGMA busy_timeout = 5000');
  const migrations = new URL('./drizzle/', import.meta.url);
  const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', migrations), 'utf8'));
  // INV-1: apply local migrations during startup, before serving any requests.
  db.exec('BEGIN IMMEDIATE');
  try {
    const { user_version: applied } = db.prepare('PRAGMA user_version').get();
    for (const entry of journal.entries.slice(applied)) {
      db.exec(readFileSync(new URL(entry.tag + '.sql', migrations), 'utf8'));
    }
    db.exec('PRAGMA user_version = ' + journal.entries.length);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    db.close();
    throw error;
  }
  const store = bookingStore({
    all: (sql, args) => db.prepare(sql).all(...args),
    first: (sql, args) => db.prepare(sql).get(...args),
    changed: (sql, args) => Number(db.prepare(sql).run(...args).changes),
  });
  return { ...store, db };
}
