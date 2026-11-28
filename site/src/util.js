import crypto from 'node:crypto';

/** "0912345678" -> "09******78". Never write a full phone number to the log. */
export function maskPhone(p) {
  const s = String(p ?? '');
  if (s.length < 5) return '***';
  return s.slice(0, 2) + '*'.repeat(s.length - 4) + s.slice(-2);
}

export function log(event, fields = {}) {
  const safe = { ...fields };
  for (const k of Object.keys(safe)) if (/phone|tel/i.test(k)) safe[k] = maskPhone(safe[k]);
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...safe }));
}

export function timingSafeEqualStr(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb) && String(a).length === String(b).length;
}

/** Sliding-window rate limiter kept in memory (enough for a single process). */
export class RateLimiter {
  constructor(limit, windowMs) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.hits = new Map();
  }
  /** true if still allowed (and records this hit). */
  take(key, now = Date.now()) {
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (arr.length >= this.limit) {
      this.hits.set(key, arr);
      return false;
    }
    arr.push(now);
    this.hits.set(key, arr);
    if (this.hits.size > 10000) this.hits.delete(this.hits.keys().next().value);
    return true;
  }
}
