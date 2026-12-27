import { sql } from 'drizzle-orm';
import {
  jsonb,
  pgTable,
  text,
  timestamp,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { FormAnswers } from '~~/shared/contracts/form';
import { event } from './event';
import { user } from './auth';

export const EVENT_REGISTRATION_STATUSES = [
  'pending',
  'waitlisted',
  'registered',
  'checked_in',
  'declined',
] as const;

export type EventRegistrationStatus =
  (typeof EVENT_REGISTRATION_STATUSES)[number];

export const EVENT_REGISTRATION_SOURCES = ['online', 'walk_in'] as const;

export type EventRegistrationSource =
  (typeof EVENT_REGISTRATION_SOURCES)[number];

export const eventRegistration = pgTable(
  'event_registration',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    eventId: text()
      .notNull()
      .references(() => event.id, { onDelete: 'cascade' }),
    // Null for a walk-in with no email, entered by staff at the door.
    userId: text().references(() => user.id, { onDelete: 'cascade' }),
    guestName: text(),
    guestPhone: text(),
    guestPhoneCountryCode: text(),
    guestCompany: text(),
    guestPosition: text(),
    guestNote: text(),
    createdByUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    // Null on rows from before this column, and on staff no-email guests.
    // Account registrations set online or walk_in and keep it through check-in.
    source: text().$type<EventRegistrationSource>(),
    status: text()
      .$type<EventRegistrationStatus>()
      .default('registered')
      .notNull(),
    // Keyed by the event's field ids.
    answers: jsonb().$type<FormAnswers>().default({}).notNull(),
    // The organizer's words, sent in the decline email.
    declineReason: text(),
    registeredAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    checkedInAt: timestamp({ withTimezone: true }),
    // The secret in the attendee's personal join link for an online event.
    // Null on rows from before online events.
    joinToken: text().$defaultFn(() => nanoid(32)),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('event_registration_event_user_uidx').on(
      table.eventId,
      table.userId
    ),
    index('event_registration_event_idx').on(table.eventId),
    index('event_registration_user_idx').on(table.userId),
    uniqueIndex('event_registration_join_token_uidx').on(table.joinToken),
    check(
      'event_registration_user_or_guest_chk',
      sql`${table.userId} is not null or ${table.guestName} is not null`
    ),
    check(
      'event_registration_source_chk',
      sql`${table.source} is null or ${table.source} in ('online', 'walk_in')`
    ),
  ]
);

/**
 * The event form filled before signing in. Signing in with the magic link
 * turns it into a registration; rows nobody confirms are purged.
 */
export const eventRegistrationRequest = pgTable(
  'event_registration_request',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    eventId: text()
      .notNull()
      .references(() => event.id, { onDelete: 'cascade' }),
    // Lowercased, to match the account it signs in to.
    email: text().notNull(),
    name: text().notNull(),
    answers: jsonb().$type<FormAnswers>().default({}).notNull(),
    source: text().$type<EventRegistrationSource>().notNull(),
    // When the magic link last went out: throttles resends, and the row expires a day later.
    sentAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('event_registration_request_event_email_uidx').on(
      table.eventId,
      table.email
    ),
    index('event_registration_request_sent_at_idx').on(table.sentAt),
  ]
);

/**
 * One row per magic link sent from an event form, for the per-address and
 * platform-wide send caps. Rows older than a day are purged.
 */
export const eventRegistrationEmail = pgTable(
  'event_registration_email',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    // Lowercased, like the registration request it was sent for.
    email: text().notNull(),
    sentAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('event_registration_email_email_sent_at_idx').on(
      table.email,
      table.sentAt
    ),
    index('event_registration_email_sent_at_idx').on(table.sentAt),
  ]
);
