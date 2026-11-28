// LAP directory storage: submitted websites, check reports, review status, abuse reports.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  origin TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'checking',
  showcase INTEGER NOT NULL DEFAULT 0,
  level TEXT,
  report_json TEXT,
  checked_at INTEGER,
  fail_count INTEGER NOT NULL DEFAULT 0,
  reject_reason TEXT,
  contact TEXT,
  submit_ip TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  approved_at INTEGER
);
CREATE INDEX IF NOT EXISTS sites_status ON sites (status, category);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ip TEXT,
  created_at INTEGER NOT NULL,
  handled INTEGER NOT NULL DEFAULT 0
);
`;

// Status: checking (waiting for the automated check) -> pending (checked, waiting for a reviewer)
// -> approved (listed) | rejected | hidden (approved, but a later recheck failed).
export const STATUS_TEXT = {
  checking: 'Checking',
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  hidden: 'Hidden (recheck failed)',
};

export function openDb(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  // Added later: the site's icon, fetched at check time (favicon.js).
  const cols = db.prepare('PRAGMA table_info(sites)').all().map((c) => c.name);
  if (!cols.includes('icon')) db.exec('ALTER TABLE sites ADD COLUMN icon BLOB');
  if (!cols.includes('icon_type')) db.exec('ALTER TABLE sites ADD COLUMN icon_type TEXT');
  return db;
}

export function slugFor(origin) {
  return new URL(origin).hostname.toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}
