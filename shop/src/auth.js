// Demo accounts: signed, HttpOnly, SameSite=Strict session cookie. The demo sign-in buttons pick one of the
// seeded accounts; there are no passwords because nothing here is real. Every private page and action
// checks the session on the server.
import crypto from 'node:crypto';

const COOKIE = 'nep_session';
const TTL_MS = 8 * 3600 * 1000;

export function createAuth({ secret, secure = false }) {
  const key = crypto.createHash('sha256').update('nep|' + secret).digest();
  const sign = (v) => crypto.createHmac('sha256', key).update(v).digest('base64url');
  return {
    cookieFor(userId, now = Date.now()) {
      const v = `${userId}.${now + TTL_MS}`;
      return `${COOKIE}=${v}.${sign(v)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TTL_MS / 1000}${secure ? '; Secure' : ''}`;
    },
    clearCookie: `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`,
    userIdFrom(cookieHeader, now = Date.now()) {
      const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(cookieHeader ?? '');
      if (!m) return null;
      const parts = m[1].split('.');
      if (parts.length !== 3) return null;
      const v = `${parts[0]}.${parts[1]}`;
      const expected = sign(v);
      if (expected.length !== parts[2].length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts[2]))) return null;
      return Number(parts[1]) > now ? parts[0] : null;
    },
  };
}
