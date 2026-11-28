// Shop storage: stock per variant and branch, holds, quote requests, demo accounts and orders,
// size exchange requests, owner drafts and idempotency keys. Demo data is seeded on first start.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { VARIANTS } from './catalog.js';
import { BRANCHES } from './catalog-data.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS stock (
  variant TEXT NOT NULL, branch TEXT NOT NULL, on_hand INTEGER NOT NULL,
  PRIMARY KEY (variant, branch)
);
CREATE TABLE IF NOT EXISTS holds (
  id TEXT PRIMARY KEY, branch TEXT NOT NULL, status TEXT NOT NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, fitting_at INTEGER,
  cancelled_at INTEGER, name TEXT, phone TEXT, total INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hold_items (
  hold_id TEXT NOT NULL, variant TEXT NOT NULL, qty INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hold_items_variant ON hold_items (variant);
CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY, design TEXT NOT NULL, qty INTEGER NOT NULL, total INTEGER NOT NULL,
  breakdown TEXT NOT NULL, name TEXT, phone TEXT, note TEXT, created_at INTEGER NOT NULL, status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, role TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, delivered_at INTEGER NOT NULL, items TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS exchanges (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL, customer_id TEXT NOT NULL, from_variant TEXT NOT NULL,
  to_variant TEXT NOT NULL, branch TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, products TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS idempotency (
  key TEXT NOT NULL, action TEXT NOT NULL, status INTEGER NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (key, action)
);
`;

// Deterministic pseudo-random stock so every install shows the same demo.
function seededQty(text) {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = (h >>> 0) % 10;
  return r < 2 ? 0 : r < 4 ? 1 : r < 7 ? 2 : r < 9 ? 3 : 5;
}

// Stock chosen on purpose so the demo stories and edge cases always work.
export const STOCK_OVERRIDES = {
  // Story A, Quan 3, size M: two complete outfits under 900.000d, plus darker trousers to swap.
  'SM01-beige-M@Q3': 3, 'QK01-beige-M@Q3': 2, 'QK01-olive-M@Q3': 2, 'QK01-charcoal-M@Q3': 2, 'QK01-navy-M@Q3': 2, 'PK01-brown-F@Q3': 4,
  'PL01-cream-M@Q3': 1, 'QT01-light-gray-M@Q3': 2, 'QT01-charcoal-M@Q3': 2, 'QT01-black-M@Q3': 1, 'PK01-black-F@Q3': 3,
  'DM01-white-M@Q3': 2, 'PK03-beige-F@Q3': 2, 'AK01-cream-M@Q3': 2, 'CV01-beige-M@Q3': 2, 'CV01-olive-M@Q3': 1, 'CV01-black-M@Q3': 2,
  'DM03-cream-M@Q3': 1, 'SM02-white-M@Q3': 2, 'SM02-white-L@Q3': 2,
  // Out of size in Quan 3 (alternatives must be suggested), but present elsewhere.
  'SM01-white-M@Q3': 0, 'SM01-white-M@Q1': 2, 'SM01-light-blue-M@Q3': 2,
  // Owner question: M sold out in Quan 3 but available in other branches.
  'AT01-black-M@Q3': 0, 'AT01-black-M@Q1': 3, 'AT01-black-M@TD': 2, 'CV03-cream-M@Q3': 0, 'CV03-cream-M@TD': 2,
  // The last one: exactly one left, for the two-customers race.
  'QT01-black-L@Q3': 1,
};

export const DEMO_CUSTOMERS = [
  { id: 'customer-lan', name: 'Chị Lan (demo)', phone: '0900000001', role: 'customer' },
  { id: 'customer-minh', name: 'Anh Minh (demo)', phone: '0900000002', role: 'customer' },
  { id: 'owner', name: 'Chủ shop (demo)', phone: '0900000009', role: 'owner' },
];

export function openDb(dbPath, { now = Date.now() } = {}) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  if (!db.prepare('SELECT 1 FROM stock LIMIT 1').get()) seed(db, now);
  else addNewVariants(db);
  return db;
}

// Products added to the catalog after the first start get stock rows; existing rows are never touched.
function addNewVariants(db) {
  const insert = db.prepare('INSERT OR IGNORE INTO stock (variant, branch, on_hand) VALUES (?, ?, ?)');
  db.exec('BEGIN');
  for (const v of VARIANTS) for (const b of BRANCHES) {
    const key = `${v.code}@${b.code}`;
    insert.run(v.code, b.code, STOCK_OVERRIDES[key] ?? seededQty(key));
  }
  db.exec('COMMIT');
}

function seed(db, now) {
  const insert = db.prepare('INSERT INTO stock (variant, branch, on_hand) VALUES (?, ?, ?)');
  db.exec('BEGIN');
  for (const v of VARIANTS) for (const b of BRANCHES) {
    const key = `${v.code}@${b.code}`;
    insert.run(v.code, b.code, STOCK_OVERRIDES[key] ?? seededQty(key));
  }
  const addCustomer = db.prepare('INSERT INTO customers (id, name, phone, role) VALUES (?, ?, ?, ?)');
  for (const c of DEMO_CUSTOMERS) addCustomer.run(c.id, c.name, c.phone, c.role);
  const day = 86400000;
  const addOrder = db.prepare('INSERT INTO orders (id, customer_id, delivered_at, items) VALUES (?, ?, ?, ?)');
  addOrder.run('ORDER-LAN-01', 'customer-lan', now - 6 * day, JSON.stringify(['SM02-white-M', 'QK01-beige-M']));
  addOrder.run('ORDER-LAN-02', 'customer-lan', now - 45 * day, JSON.stringify(['AT01-black-M']));
  addOrder.run('ORDER-MINH-01', 'customer-minh', now - 3 * day, JSON.stringify(['PL01-navy-L']));
  db.exec('COMMIT');
}
