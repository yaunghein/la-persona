import type { auditEvent } from '~~/server/db/schema';
import type { AuditEventSummary } from '~~/shared/contracts/audit';

export function toAuditEventSummary(
  row: typeof auditEvent.$inferSelect
): AuditEventSummary {
  return {
    id: row.id,
    action: row.action,
    actorEmail: row.actorEmail,
    isPlatformStaff: row.isPlatformStaff,
    targetType: row.targetType,
    targetLabel: row.targetLabel,
    metadata: row.metadata,
    createdAt: row.createdAt.toISOString(),
  };
}
