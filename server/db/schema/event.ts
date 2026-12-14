import {
  pgTable,
  text,
  timestamp,
  integer,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { FormField } from '~~/shared/contracts/form';
import { organization, user } from './auth';

export const event = pgTable(
  'event',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text().references(() => user.id, { onDelete: 'set null' }),
    title: text().notNull(),
    description: text(),
    location: text().notNull(),
    mapUrl: text(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    // IANA zone of the venue; emails and the check-in window use it.
    timeZone: text().default('Asia/Yangon').notNull(),
    capacity: integer(),
    coverUrl: text().notNull(),
    photoUrls: jsonb().$type<string[]>().default([]).notNull(),
    registrationMode: text()
      .$type<'open' | 'closed' | 'invite_only'>()
      .default('open')
      .notNull(),
    approvalMode: text()
      .$type<'everyone' | 'manual'>()
      .default('everyone')
      .notNull(),
    // Registration questions; name and email are fixed and not stored here.
    fields: jsonb().$type<FormField[]>().default([]).notNull(),
    reminderEmailSentAt: timestamp({ withTimezone: true }),
    afterEventEmailSentAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('event_organization_idx').on(table.organizationId),
    index('event_starts_at_idx').on(table.startsAt),
    index('event_user_idx').on(table.userId),
  ]
);
