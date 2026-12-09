import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { FormAnswers, FormField } from '~~/shared/contracts/form';
import type {
  ApplicationStatus,
  ExperienceLevel,
  InterviewFormat,
  OpportunityType,
  WorkMode,
} from '~~/shared/contracts/opportunity';
import { organization, user } from './auth';
import { card } from './card';

export const opportunity = pgTable(
  'opportunity',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    // The organizer members see as the contact; null shows the community.
    postedByUserId: text().references(() => user.id, { onDelete: 'set null' }),
    createdByUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    title: text().notNull(),
    description: text().default('').notNull(),
    companyName: text(),
    companyLogoKey: text(),
    companyAbout: text(),
    type: text().$type<OpportunityType>().notNull(),
    experienceLevel: text().$type<ExperienceLevel>().notNull(),
    workMode: text().$type<WorkMode>().notNull(),
    location: text(),
    compensation: text(),
    openings: integer(),
    fields: jsonb().$type<FormField[]>().default([]).notNull(),
    isOpen: boolean().default(true).notNull(),
    closeNote: text(),
    // Start of the Yangon day after the deadline.
    closesAt: timestamp({ withTimezone: true }),
    maxApplications: integer(),
    announcedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('opportunity_organization_created_idx').on(
      table.organizationId,
      table.createdAt
    ),
  ]
);

export const opportunityApplication = pgTable(
  'opportunity_application',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    opportunityId: text()
      .notNull()
      .references(() => opportunity.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    cardId: text().references(() => card.id, { onDelete: 'set null' }),
    answers: jsonb().$type<FormAnswers>().default({}).notNull(),
    status: text().$type<ApplicationStatus>().default('applied').notNull(),
    statusNote: text(),
    statusChangedAt: timestamp({ withTimezone: true }),
    statusChangedByUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    interviewFormat: text().$type<InterviewFormat>(),
    interviewAt: timestamp({ withTimezone: true }),
    interviewMeetingUrl: text(),
    interviewAddress: text(),
    interviewMapUrl: text(),
    interviewContactUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    submittedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('opportunity_application_opportunity_user_idx').on(
      table.opportunityId,
      table.userId
    ),
    index('opportunity_application_opportunity_status_idx').on(
      table.opportunityId,
      table.status
    ),
    index('opportunity_application_user_idx').on(table.userId),
  ]
);

/** One row per member visit; no user, so insights stay counts only. */
export const opportunityView = pgTable(
  'opportunity_view',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    opportunityId: text()
      .notNull()
      .references(() => opportunity.id, { onDelete: 'cascade' }),
    viewedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('opportunity_view_opportunity_viewed_idx').on(
      table.opportunityId,
      table.viewedAt
    ),
  ]
);

/** A member who turned off a community's opportunity announcements and reminders. */
export const opportunityEmailOptOut = pgTable(
  'opportunity_email_opt_out',
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    index('opportunity_email_opt_out_user_idx').on(table.userId),
  ]
);
