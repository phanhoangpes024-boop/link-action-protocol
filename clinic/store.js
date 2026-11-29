// Both D1 and the local sqlite database run the same statements and constraints.
export function bookingStore({ all, first, changed }) {
  return {
    list(date) {
      return all('SELECT service, date, time FROM bookings WHERE date = ?', [date]);
    },
    getId(id) {
      return first('SELECT * FROM bookings WHERE id = ?', [id]);
    },
    getKey(key) {
      return first('SELECT * FROM bookings WHERE key = ?', [key]);
    },
    async reserve({ id, key, service, date, time, created_at }) {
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
