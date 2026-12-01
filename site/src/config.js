import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PUBLIC_DIR = path.join(ROOT, 'site', 'public');

export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT ?? 8790),
    // Interface to listen on. Behind a reverse proxy, use 127.0.0.1 so the app is not reachable directly.
    host: env.HOST ?? '0.0.0.0',
    dbPath: env.DB_PATH ?? path.join(ROOT, 'site', 'data', 'directory.db'),
    publicBaseUrl: (env.PUBLIC_BASE_URL ?? '').replace(/\/$/, ''),
    // Password for /admin. Leave empty to disable the admin pages entirely.
    adminPassword: env.ADMIN_PASSWORD ?? '',
    sessionSecret: env.SESSION_SECRET ?? '',
    // Client IP header set by a reverse proxy (for example x-real-ip behind Caddy). Leave empty when serving directly.
    ipHeader: (env.IP_HEADER ?? '').toLowerCase(),
    // Visitor country header set by a CDN or proxy (for example cf-ipcountry on Cloudflare).
    // When present, visitors from VN get Vietnamese and everyone else English; otherwise Accept-Language decides.
    countryHeader: (env.COUNTRY_HEADER ?? '').toLowerCase(),
    captchaMax: Number(env.CAPTCHA_MAX ?? 60000),
    // TESTS ONLY: lets the checker open private addresses (the test fixtures run on 127.0.0.1).
    checkerAllowPrivate: env.CHECKER_ALLOW_PRIVATE === '1',
    // Hours between rechecks of approved websites.
    recheckHours: Number(env.RECHECK_HOURS ?? 24),
    // Hosted LAP MCP: a secret the LAP apps also hold (HUB_SECRET), sent only to these origins, for their own quota.
    hubSecret: env.HUB_SECRET ?? '',
    hubOrigins: (env.HUB_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  };
}
