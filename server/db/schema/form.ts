import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { customAlphabet, nanoid } from 'nanoid';
import type { FormAnswers, FormField } from '~~/shared/contracts/form';
import type { BackgroundTheme } from '~~/shared/utils/constants';
import { organization, user } from './auth';

// Printed in QR codes: short keeps the code sparse and easy to scan, and the
// alphabet drops look-alikes (0/O, 1/l/I) for anyone typing the link.
const sourceId = customAlphabet(
  '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ',
  12
);

export const form = pgTable(
  'form',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    description: text().default('').notNull(),
    submitLabel: text(),
    /** A button after submitting (a chat group, a brochure); set together, or neither. */
    successButtonLabel: text(),
    successButtonUrl: text(),
    /** Banner above the title on the public page. */
    imageKey: text(),
    /** Public page tint and mode; null uses the organization's page theme. */
    themeColor: varchar({ length: 7 }),
    themeMode: text().$type<BackgroundTheme>(),
    fields: jsonb().$type<FormField[]>().default([]).notNull(),
    isOpen: boolean().default(false).notNull(),
    closesAt: timestamp({ withTimezone: true }),
    maxSubmissions: integer(),
    /** Organizers emailed about each new response; empty means off. */
    notifyUserIds: text().array().default([]).notNull(),
    archivedAt: timestamp({ withTimezone: true }),
    createdByUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('form_organization_idx').on(table.organizationId)]
);

/** One QR code (booth, store, vendor) that leads to a form. */
export const formSource = pgTable(
  'form_source',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => sourceId()),
    formId: text()
      .notNull()
      .references(() => form.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('form_source_form_idx').on(table.formId)]
);

export const formSubmission = pgTable(
  'form_submission',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    formId: text()
      .notNull()
      .references(() => form.id, { onDelete: 'cascade' }),
    // No cascade, so a QR can't vanish under its responses by accident;
    // deleting a QR removes its responses first. Checked at statement end, so
    // deleting the whole form still cascades.
    sourceId: text()
      .notNull()
      .references(() => formSource.id, { onDelete: 'no action' }),
    answers: jsonb().$type<FormAnswers>().default({}).notNull(),
    submittedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('form_submission_form_submitted_idx').on(
      table.formId,
      table.submittedAt
    ),
    index('form_submission_source_idx').on(table.sourceId),
  ]
);

/** One row per visitor per QR per day, for the opens → submissions rate. */
export const formView = pgTable(
  'form_view',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    formId: text()
      .notNull()
      .references(() => form.id, { onDelete: 'cascade' }),
    sourceId: text()
      .notNull()
      .references(() => formSource.id, { onDelete: 'cascade' }),
    viewedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('form_view_form_viewed_idx').on(table.formId, table.viewedAt),
    index('form_view_source_idx').on(table.sourceId),
  ]
);

/** Reusable questions; forms and opportunities copy them, nothing links back. */
export const formTemplate = pgTable(
  'form_template',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    fields: jsonb().$type<FormField[]>().default([]).notNull(),
    createdByUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('form_template_organization_idx').on(table.organizationId)]
);
