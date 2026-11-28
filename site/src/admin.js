// Administration: password sign-in (ADMIN_PASSWORD), HMAC-signed cookie, HttpOnly, SameSite=Strict.
// Without ADMIN_PASSWORD every /api/admin/* route returns 404.
import crypto from 'node:crypto';
import { timingSafeEqualStr, RateLimiter, log } from './util.js';

const COOKIE = 'lap_admin';
const TTL_MS = 12 * 3600 * 1000;

export function createAdminAuth(config) {
  const secret = crypto.createHash('sha256').update('admin|' + (config.adminPassword ?? '') + '|' + (config.sessionSecret ?? '')).digest('hex');
  const loginLimiter = new RateLimiter(5, 15 * 60 * 1000);
  const enabled = !!config.adminPassword;

  const sign = (v) => crypto.createHmac('sha256', secret).update(v).digest('base64url');

  function issueCookie(now = Date.now()) {
    const v = `${now + TTL_MS}.${crypto.randomBytes(9).toString('base64url')}`;
    const secure = config.publicBaseUrl?.startsWith('https://') ? '; Secure' : '';
    return `${COOKIE}=${v}.${sign(v)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TTL_MS / 1000}${secure}`;
  }

  function isLoggedIn(cookieHeader, now = Date.now()) {
    if (!enabled) return false;
    const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(cookieHeader ?? '');
    if (!m) return false;
    const parts = m[1].split('.');
    if (parts.length !== 3) return false;
    const v = parts[0] + '.' + parts[1];
    return timingSafeEqualStr(sign(v), parts[2]) && Number(parts[0]) > now;
  }

  function login(password, ip, now = Date.now()) {
    if (!enabled) return { ok: false, status: 404 };
    if (!loginLimiter.take('ip:' + ip, now)) return { ok: false, status: 429 };
    if (!timingSafeEqualStr(String(password ?? ''), config.adminPassword)) {
      log('admin.login_failed', { ip });
      return { ok: false, status: 401 };
    }
    log('admin.login', { ip });
    return { ok: true, cookie: issueCookie(now) };
  }

  const logoutCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
  return { enabled, login, isLoggedIn, logoutCookie };
}
