import {
  pgTable,
  text,
  timestamp,
  jsonb,
  index,
  boolean,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { BackgroundTheme } from '~~/shared/utils/constants';
import { user, organization } from './auth';
import { department } from './department';

export const card = pgTable(
  'card',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$default(() => nanoid()),
    firstName: text().notNull(),
    lastName: text(),
    slug: text().notNull().unique(),
    position: text().notNull(),
    splineUrl: text(),
    backgroundTheme: text().$type<BackgroundTheme>().default('dark').notNull(),
    company: text(),
    phone: text(),
    phoneCountryCode: text(),
    email: text(),
    website: text(),
    avatarUrl: text(),
    socials: jsonb('socials')
      .$type<{ label: string; value: string }[]>()
      .default([]),
    wallpaperUrl: text(),
    cardBackUrl: text(),
    visibility: text()
      .$type<'public' | 'members'>()
      .notNull()
      .default('public'),
    hideFromSearch: boolean().default(false).notNull(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    departmentId: text().references(() => department.id, {
      onDelete: 'set null',
    }),
    userId: text().references(() => user.id, { onDelete: 'set null' }),
    // Set when the holder deletes the card or leaves its community. The row
    // stays (slug reserved, user_id kept) so the contacts it collected survive.
    removedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('card_user_idx').on(table.userId),
    // Every workspace list (company members, community cards, insights) filters by organization.
    index('card_organization_idx').on(table.organizationId),
    index('card_department_idx').on(table.departmentId),
  ]
);
