import { serve } from '@hono/node-server';
import { createHouseApp } from './app.js';

// Settings come from the environment so the same file runs on a laptop and behind a reverse proxy.
const port = Number(process.env.PORT || 8793);
const hostname = process.env.HOST || '127.0.0.1';
const origin = (process.env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/$/, '');
serve({ fetch: createHouseApp({ origin }).fetch, hostname, port }, () => console.log(`Nhà Mơ: ${origin}`));
