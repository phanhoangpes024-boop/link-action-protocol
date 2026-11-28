// Self-hosted proof-of-work captcha (similar to ALTCHA): no third-party service, no cookies, no tracking.
// The server issues an HMAC-signed puzzle; the browser tries n from 0 to max until
// sha256(salt + n) == challenge (about one second). A spam bot pays CPU time for EVERY submission.
// It does not stop a determined attacker; rate limits and human review do the rest.
import crypto from 'node:crypto';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function createCaptcha({ secret = crypto.randomBytes(32).toString('hex'), max = 60000, ttlMs = 10 * 60 * 1000 } = {}) {
  const used = new Map(); // salt -> expiry time; prevents reusing a solution

  const sign = (s) => crypto.createHmac('sha256', secret).update(s).digest('hex');

  /** Issue a puzzle. Stores nothing (safe GET): everything lives in the signature. */
  function issue(now = Date.now()) {
    const expires = now + ttlMs;
    const salt = `${crypto.randomBytes(12).toString('hex')}.${expires}`;
    const number = crypto.randomInt(0, max);
    const challenge = sha256(salt + number);
    return { algorithm: 'SHA-256', salt, challenge, max, signature: sign(salt + challenge) };
  }

  /** Verify a solution {salt, challenge, number, signature}. Each solution can be used once. */
  function verify(sol, now = Date.now()) {
    if (!sol || typeof sol !== 'object') return false;
    const { salt, challenge, number, signature } = sol;
    if (typeof salt !== 'string' || typeof challenge !== 'string' || typeof signature !== 'string' || !Number.isInteger(number)) return false;
    const expires = Number(salt.split('.')[1]);
    if (!Number.isFinite(expires) || expires < now) return false;
    const expected = sign(salt + challenge);
    if (expected.length !== signature.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return false;
    if (sha256(salt + number) !== challenge) return false;
    for (const [k, exp] of used) if (exp < now) used.delete(k);
    return !used.has(salt);
  }

  /** Mark a solution as used (called after a successful submission, so other errors do not force a new solve). */
  function consume(sol) {
    const expires = Number(String(sol?.salt ?? '').split('.')[1]);
    if (sol?.salt && Number.isFinite(expires)) used.set(sol.salt, expires);
  }

  /** Solve a puzzle (tests only). */
  function solve(ch) {
    for (let n = 0; n <= ch.max; n++) if (sha256(ch.salt + n) === ch.challenge) return { ...ch, number: n };
    return null;
  }

  return { issue, verify, consume, solve };
}
