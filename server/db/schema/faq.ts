import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';

/** Landing-page FAQ groups (shown as tabs), managed in Thakhin. */
export const faqSection = pgTable('faq_section', {
  id: text()
    .primaryKey()
    .notNull()
    .$defaultFn(() => nanoid()),
  title: text().notNull(),
  position: integer().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const faq = pgTable(
  'faq',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    sectionId: text()
      .notNull()
      .references(() => faqSection.id, { onDelete: 'cascade' }),
    question: text().notNull(),
    // Sanitized rich-text HTML.
    answer: text().notNull(),
    position: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('faq_section_position_idx').on(table.sectionId, table.position),
  ]
);
