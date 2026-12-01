import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createToyshop } from './app.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const app = createToyshop({
  dbPath: env.TOYSHOP_DB_PATH ?? path.join(ROOT, 'data/toyshop.db'),
  publicBaseUrl: env.TOYSHOP_PUBLIC_BASE_URL ?? '',
  ipHeader: (env.TOYSHOP_IP_HEADER ?? '').toLowerCase(),
});
const server = serve({ fetch: app.fetch, hostname: env.TOYSHOP_HOST ?? '127.0.0.1', port: Number(env.TOYSHOP_PORT ?? 8797) }, info => console.log(JSON.stringify({ event: 'toyshop.started', port: info.port })));
// SEC-5: request URLs and request bodies are deliberately not logged.
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => { app.close(); process.exit(0); }));
