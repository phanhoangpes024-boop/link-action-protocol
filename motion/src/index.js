import { serve } from '@hono/node-server';
import { createMotionApp } from './app.js';

// Settings come from the environment so the same file runs on a laptop and behind a reverse proxy.
const port = Number(process.env.PORT || 8797);
const hostname = process.env.HOST || '127.0.0.1';
const origin = (process.env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/$/, '');
const dataDir = process.env.MOTION_DATA || new URL('../data', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
// Header the reverse proxy overwrites with the client address, for rate limits (Caddy: X-Forwarded-For).
const ipHeader = (process.env.IP_HEADER ?? 'x-forwarded-for').toLowerCase();
// Shared with the hosted LAP MCP on the main site, which gets its own quota (HUB_SECRET there too).
const hubSecret = process.env.HUB_SECRET ?? '';
serve({ fetch: createMotionApp({ origin, dataDir, ipHeader, hubSecret }).fetch, hostname, port }, () => console.log(`LAP Motion: ${origin} (data in ${dataDir})`));
