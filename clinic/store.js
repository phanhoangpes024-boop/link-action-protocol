// Both D1 and the local sqlite database run the same statements and constraints.
export function bookingStore({ all, first, changed }) {
  return {
    // Demo bookings hold their slot while created after `since`; older rows stay only as receipts.
    list(date, since = '') {
      return all('SELECT service, date, time FROM bookings WHERE date = ? AND created_at > ?', [date, since]);
    },
    getId(id) {
      return first('SELECT * FROM bookings WHERE id = ?', [id]);
    },
    getKey(key) {
      return first('SELECT * FROM bookings WHERE key = ?', [key]);
    },
    async reserve({ id, key, service, date, time, created_at }, releasedBefore = '') {
      // A released demo booking gives its slot back: drop it so the unique index lets the new one in.
      if (releasedBefore) await changed('DELETE FROM bookings WHERE service = ? AND date = ? AND time = ? AND created_at <= ?', [service, date, time, releasedBefore]);
      // INV-6: concurrent retries and competing requests resolve at the unique index.
      const count = await changed(
        'INSERT INTO bookings (id, key, service, date, time, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
        [id, key, service, date, time, created_at],
      );
      return count === 1;
    },
  };
}

export function createD1Store(database) {
  // Use the primary on reads too; a commit and subsequent receipt can hit different isolates.
  const db = database.withSession ? database.withSession('first-primary') : database;
  return bookingStore({
    all: async (sql, args) => (await db.prepare(sql).bind(...args).all()).results,
    first: (sql, args) => db.prepare(sql).bind(...args).first(),
    changed: async (sql, args) => (await db.prepare(sql).bind(...args).run()).meta.changes,
  });
}
