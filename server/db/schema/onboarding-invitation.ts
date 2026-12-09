import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import { card } from './card';
import { organization, user } from './auth';
import { subscriptionPlan } from './subscription-plan';

export const onboardingInvitation = pgTable(
  'onboarding_invitation',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    email: text().notNull(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    cardId: text()
      .notNull()
      .references(() => card.id, { onDelete: 'cascade' }),
    subscriptionPlanCode: text()
      .notNull()
      .references(() => subscriptionPlan.code, { onDelete: 'restrict' }),
    /** Recorded payment amount for this invite. 0 is a complimentary period. */
    amountMinor: integer().notNull().default(0),
    freeMonths: integer().notNull().default(0),
    expirationMinutes: integer().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    status: text().notNull().default('pending'),
    createdByUserId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    acceptedByUserId: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    acceptedAt: timestamp({ withTimezone: true }),
    lastSentAt: timestamp({ withTimezone: true }),
    resendCount: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('onboarding_invitation_email_idx').on(table.email),
    index('onboarding_invitation_status_idx').on(table.status),
    index('onboarding_invitation_expires_at_idx').on(table.expiresAt),
    index('onboarding_invitation_org_idx').on(table.organizationId),
    index('onboarding_invitation_card_idx').on(table.cardId),
  ]
);
