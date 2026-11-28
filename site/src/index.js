import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { log } from './util.js';

const config = loadConfig();
if (config.checkerAllowPrivate) log('warn.allow_private', { note: 'CHECKER_ALLOW_PRIVATE=1 is for tests only. Never enable it in production.' });
const db = openDb(config.dbPath);
const app = createApp({ db, config });
setInterval(() => app.recheckDue(), 60 * 60 * 1000).unref();
app.recheckDue();
serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => log('server.started', { url: `http://${config.host}:${info.port}` }));
