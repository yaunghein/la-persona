import { and, count, desc, eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { auditEvent } from '~~/server/db/schema';
import type { ListAuditEventsQuery } from '~~/shared/contracts/audit';

export async function insertAuditEvent(values: typeof auditEvent.$inferInsert) {
  await db.insert(auditEvent).values(values);
}

export async function listAuditEvents(
  organizationId: string,
  query: ListAuditEventsQuery
) {
  const where = and(
    eq(auditEvent.organizationId, organizationId),
    query.action ? eq(auditEvent.action, query.action) : undefined
  );
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(auditEvent)
      .where(where)
      .orderBy(desc(auditEvent.createdAt), desc(auditEvent.id))
      .limit(query.limit)
      .offset(query.offset),
    db.select({ total: count() }).from(auditEvent).where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}
