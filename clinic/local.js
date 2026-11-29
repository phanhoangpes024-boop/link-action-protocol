import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createClinicApp } from './app.js';
import { createSQLiteStore } from './local-store.js';

// Settings come from the environment so the same file runs on a laptop and behind a reverse proxy.
const port = Number(process.env.PORT || 4378);
const hostname = process.env.HOST || '127.0.0.1';
const origin = (process.env.PUBLIC_BASE_URL || 'http://' + hostname + ':' + port).replace(/\/$/, '');
// SEC-7: behind Caddy every request comes from 127.0.0.1, so rate limits read the header the proxy overwrites.
const ipHeader = (process.env.IP_HEADER || '').toLowerCase();
const dataDirectory = new URL('./data/', import.meta.url);
mkdirSync(dataDirectory, { recursive: true });
const store = createSQLiteStore(process.env.DB_PATH || new URL('bookings.sqlite', dataDirectory));
const app = new Hono();
app.get('/assets/consultation.webp', c => c.body(
  readFileSync(new URL('./assets/consultation.webp', import.meta.url)),
  200, { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=3600' },
));
const clientAddress = c => (ipHeader && c.req.header(ipHeader)) || c.env?.incoming?.socket?.remoteAddress || 'local';
app.route('/', createClinicApp({ store, origin, clientAddress }));
serve({ fetch: app.fetch, hostname, port }, () => console.log('Lịch Mộc: ' + origin));
