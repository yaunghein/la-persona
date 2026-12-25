import {
  pgTable,
  text,
  timestamp,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import { organization, user } from './auth';
import { card } from './card';
import { cardRequest } from './card-request';
import { subscriptionPlan } from './subscription-plan';

export const subscriptionPayment = pgTable(
  'subscription_payment',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    // Null once the organization is deleted: the payment stays for the books.
    organizationId: text().references(() => organization.id, {
      onDelete: 'set null',
    }),
    paidByUserId: text().references(() => user.id, { onDelete: 'set null' }),
    requestId: text().references(() => cardRequest.id, {
      onDelete: 'set null',
    }),
    receiptUrl: text(),
    paymentReference: text(),
    paymentMethod: text(),
    status: text().default('submitted').notNull(),
    note: text(),
    // Set when a submitted payment is approved later. Null when the payment was
    // made already approved: then createdAt is the approval time. Revenue is
    // dated by this, never by updatedAt, which later edits move.
    approvedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('subscription_payment_org_idx').on(table.organizationId),
    index('subscription_payment_payer_idx').on(table.paidByUserId),
    index('subscription_payment_status_idx').on(table.status),
  ]
);

export const subscriptionPaymentItem = pgTable(
  'subscription_payment_item',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    paymentId: text()
      .notNull()
      .references(() => subscriptionPayment.id, { onDelete: 'cascade' }),
    cardId: text().references(() => card.id, { onDelete: 'set null' }),
    planCode: text()
      .notNull()
      .references(() => subscriptionPlan.code, { onDelete: 'restrict' }),
    startAt: timestamp({ withTimezone: true }).notNull(),
    endAt: timestamp({ withTimezone: true }).notNull(),
    amountMinor: integer().notNull(),
    currency: text().default('MMK').notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('subscription_payment_item_payment_idx').on(table.paymentId),
    index('subscription_payment_item_card_idx').on(table.cardId),
    uniqueIndex('subscription_payment_item_payment_card_uidx').on(
      table.paymentId,
      table.cardId
    ),
  ]
);
