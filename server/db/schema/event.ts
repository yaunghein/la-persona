import { sql } from 'drizzle-orm';
import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  index,
  check,
  varchar,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { FormField } from '~~/shared/contracts/form';
import type {
  EventFormat,
  RecordingVisibility,
} from '~~/shared/contracts/event';
import type { BackgroundTheme } from '~~/shared/utils/constants';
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
    format: text().$type<EventFormat>().default('in_person').notNull(),
    // In-person only.
    location: text(),
    mapUrl: text(),
    // Online only. Only organizers see it; attendees reach it through their join link.
    meetingUrl: text(),
    recordingUrl: text(),
    recordingVisibility: text()
      .$type<RecordingVisibility>()
      .default('registered')
      .notNull(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    // IANA zone of the venue; emails and the check-in window use it.
    timeZone: text().default('Asia/Yangon').notNull(),
    capacity: integer(),
    // Over capacity, online registrations join a waitlist instead of being refused.
    waitlistEnabled: boolean().default(false).notNull(),
    coverUrl: text().notNull(),
    photoUrls: jsonb().$type<string[]>().default([]).notNull(),
    /** Public page tint and mode; null uses the organization's page theme. */
    themeColor: varchar({ length: 7 }),
    themeMode: text().$type<BackgroundTheme>(),
    registrationMode: text()
      .$type<'open' | 'closed' | 'invite_only'>()
      .default('open')
      .notNull(),
    // Online registration stops at this time, like a form's close date.
    registrationClosesAt: timestamp({ withTimezone: true }),
    approvalMode: text()
      .$type<'everyone' | 'manual'>()
      .default('everyone')
      .notNull(),
    // Registration questions; name and email are fixed and not stored here.
    fields: jsonb().$type<FormField[]>().default([]).notNull(),
    reminderEmailSentAt: timestamp({ withTimezone: true }),
    afterEventEmailSentAt: timestamp({ withTimezone: true }),
    // Automatic reminders for online events.
    dayReminderSentAt: timestamp({ withTimezone: true }),
    startReminderSentAt: timestamp({ withTimezone: true }),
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
    check(
      'event_format_chk',
      sql`(${table.format} = 'in_person' and ${table.location} is not null and ${table.meetingUrl} is null)
        or (${table.format} = 'online' and ${table.meetingUrl} is not null and ${table.location} is null and ${table.mapUrl} is null)`
    ),
  ]
);
