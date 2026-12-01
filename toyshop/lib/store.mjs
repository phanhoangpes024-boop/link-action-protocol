// SEC-5: customer data is private storage only; public receipts contain none.
export class D1Store {
  constructor(db) { this.db = db; }
  async findByKey(key) { return this.db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').bind(key).first(); }
  async getReceipt(id) { const row = await this.db.prepare('SELECT receipt FROM orders WHERE id = ?').bind(id).first(); return row ? JSON.parse(row.receipt) : null; }
  async rateLimit(key, limit, seconds) {
    const now = Math.floor(Date.now() / 1000), expires = now + seconds;
    const row = await this.db.prepare('INSERT INTO limits (key, count, expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN limits.expires < ? THEN 1 ELSE limits.count + 1 END, expires = CASE WHEN limits.expires < ? THEN excluded.expires ELSE limits.expires END RETURNING count').bind(key, expires, now, now).first();
    return row.count <= limit;
  }
  async putChallenge(c) { await this.db.prepare('INSERT INTO challenges (id, answer_hash, expires) VALUES (?, ?, ?)').bind(c.id, c.answerHash, c.expires).run(); }
  async validChallenge(id, answerHash) { return !!await this.db.prepare('SELECT id FROM challenges WHERE id = ? AND answer_hash = ? AND expires > ? AND NOT EXISTS (SELECT 1 FROM orders WHERE challenge_id = challenges.id)').bind(id, answerHash, Date.now()).first(); }
  async save(order) {
    // INV-6, SEC-3: database uniqueness also protects concurrent retries and CAPTCHA reuse.
    const s = this.db.prepare('INSERT INTO orders (id, idempotency_key, fingerprint, challenge_id, receipt, customer, created_at) SELECT ?,?,?,?,?,?,? WHERE ? IS NULL OR EXISTS (SELECT 1 FROM challenges WHERE id = ? AND answer_hash = ? AND expires > ?) ON CONFLICT DO NOTHING');
    await s.bind(order.id, order.idempotency_key, order.fingerprint, order.challenge_id, order.receipt, order.customer, order.created_at, order.challenge_id, order.challenge_id, order.answerHash ?? '', Date.now()).run();
    return this.findByKey(order.idempotency_key);
  }
}

export class MemoryStore {
  constructor() { this.orders = new Map(); this.challenges = new Map(); this.limits = new Map(); }
  async findByKey(key) { return this.orders.get(key) ?? null; }
  async getReceipt(id) { const o = [...this.orders.values()].find(o => o.id === id); return o ? JSON.parse(o.receipt) : null; }
  async rateLimit(key, limit, seconds) { const old = this.limits.get(key), now = Date.now(); const value = old && old.expires > now ? { ...old, count: old.count + 1 } : { count: 1, expires: now + seconds * 1000 }; this.limits.set(key, value); return value.count <= limit; }
  async putChallenge(c) { this.challenges.set(c.id, c); }
  async validChallenge(id, answerHash) { const c = this.challenges.get(id); return c && c.answerHash === answerHash && c.expires > Date.now() && ![...this.orders.values()].some(o => o.challenge_id === id); }
  async save(order) { if (this.orders.has(order.idempotency_key)) return this.orders.get(order.idempotency_key); if (order.challenge_id && !await this.validChallenge(order.challenge_id, order.answerHash)) return null; this.orders.set(order.idempotency_key, order); return order; }
}
