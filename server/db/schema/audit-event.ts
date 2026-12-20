import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import type { AuditAction } from '~~/shared/contracts/audit';
import { organization, user } from './auth';

export const auditEvent = pgTable(
  'audit_event',
  {
    id: text()
      .primaryKey()
      .notNull()
      .$defaultFn(() => nanoid()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    actorUserId: text().references(() => user.id, { onDelete: 'set null' }),
    // Kept as written, so the log still names who acted after they delete their account.
    actorEmail: text().notNull(),
    isPlatformStaff: boolean().default(false).notNull(),
    action: text().$type<AuditAction>().notNull(),
    targetType: text(),
    targetId: text(),
    targetLabel: text(),
    metadata: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_event_organization_created_idx').on(
      table.organizationId,
      table.createdAt.desc()
    ),
  ]
);
