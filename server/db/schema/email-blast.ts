import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { EmailBlastAudience } from '~~/shared/contracts/marketing';
import { user } from './auth';

export const emailBlast = pgTable(
  'email_blast',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    audience: text().$type<EmailBlastAudience>().notNull(),
    subject: text().notNull(),
    body: text().notNull(),
    excludedIds: jsonb().$type<string[]>().notNull().default([]),
    sentByUserId: text().references(() => user.id, { onDelete: 'set null' }),
    recipientCount: integer().notNull(),
    failedCount: integer(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('email_blast_created_at_idx').on(table.createdAt)]
);

export const announcementOptOut = pgTable('announcement_opt_out', {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
