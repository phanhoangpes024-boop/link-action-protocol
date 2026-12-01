import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler } from '../lib/server.mjs';
import { D1Store } from '../lib/store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = readFileSync(path.join(ROOT, 'db/schema.sql'), 'utf8');

export function openStore(dbPath) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  // INV-1: schema changes happen at startup, never in request handlers.
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec('BEGIN IMMEDIATE');
    try { db.exec(schema); db.exec('PRAGMA user_version = 1'); db.exec('COMMIT'); }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const adapter = { prepare(sql) { return { bind(...values) {
    const stmt = db.prepare(sql);
    return { async first() { return stmt.get(...values) ?? null; }, async run() { const result = stmt.run(...values); return { meta: { changes: Number(result.changes) } }; } };
  } }; } };
  return { db, store: new D1Store(adapter) };
}

const staticTypes = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const staticPath = /^\/(?:styles\.css|app\.js|favicon\.svg|images\/(?:hero|education|rc|stem|blocks)\.webp|fonts\/(?:fonts\.css|nunito-[0-9]+\.woff2|OFL\.txt))$/;

export function createToyshop({ dbPath = ':memory:', publicBaseUrl = '', ipHeader = '' } = {}) {
  const { db, store } = openStore(dbPath), handler = createHandler(store);
  if (publicBaseUrl && !/^https?:\/\//.test(publicBaseUrl)) throw new Error('TOYSHOP_PUBLIC_BASE_URL must be an HTTP(S) origin');
  const origin = publicBaseUrl ? new URL(publicBaseUrl).origin : '';
  async function fetch(request) {
    const url = new URL(request.url);
    // SEC-2/INV-3: canonical origins come from deployment config, not untrusted Host headers.
    const headers = new Headers(request.headers);
    headers.delete('cf-connecting-ip');
    if (ipHeader && request.headers.get(ipHeader)) headers.set('cf-connecting-ip', request.headers.get(ipHeader));
    const canonical = new Request((origin || url.origin) + url.pathname + url.search, new Request(request, { headers }));
    if (staticPath.test(url.pathname)) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
      try {
        const bytes = readFileSync(path.join(ROOT, 'public', url.pathname.slice(1)));
        return new Response(request.method === 'HEAD' ? null : bytes, { headers: { 'Content-Type': staticTypes[path.extname(url.pathname)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } });
      } catch { return new Response('Không tìm thấy tài nguyên.', { status: 404 }); }
    }
    try { return await handler(canonical); }
    catch { return Response.json({ error: 'Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại với cùng mã gửi để tránh trùng đơn.' }, { status: 500, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }); }
  }
  return { fetch, db, close: () => db.close() };
}
