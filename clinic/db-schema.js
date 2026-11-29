import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const bookings = sqliteTable('bookings', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  service: text('service').notNull(),
  date: text('date').notNull(),
  time: text('time').notNull(),
  created_at: text('created_at').notNull(),
}, table => [
  // INV-3, INV-6: the database decides the winner when requests race for a slot.
  uniqueIndex('bookings_slot').on(table.service, table.date, table.time),
  index('bookings_date').on(table.date),
]);
