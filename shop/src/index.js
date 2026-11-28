// Start the demo shop: node --disable-warning=ExperimentalWarning shop/src/index.js
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createShop } from './app.js';

const env = process.env;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(env.SHOP_PORT ?? 8791);
const host = env.SHOP_HOST ?? '0.0.0.0';
const secret = env.SHOP_SECRET || (env.NODE_ENV === 'production' ? null : 'dev-secret-change-me');
if (!secret) throw new Error('Set SHOP_SECRET in production.');

const app = createShop({
  dbPath: env.SHOP_DB_PATH ?? path.join(ROOT, 'data', 'shop.db'),
  publicBaseUrl: (env.SHOP_PUBLIC_BASE_URL ?? '').replace(/\/$/, ''),
  secret,
  ipHeader: (env.SHOP_IP_HEADER ?? '').toLowerCase(),
});
serve({ fetch: app.fetch, port, hostname: host }, (info) => console.log(JSON.stringify({ event: 'shop.started', url: `http://${host === '0.0.0.0' ? 'localhost' : host}:${info.port}` })));
