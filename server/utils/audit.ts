import type { H3Event } from 'h3';
import { insertAuditEvent } from '~~/server/features/audit/audit.repository';
import type { AuditAction } from '~~/shared/contracts/audit';

/** Records an action on an organization's data in the log its admins read. */
export async function recordAudit(
  event: H3Event,
  entry: {
    organizationId: string;
    action: AuditAction;
    target?: { type: string; id: string; label?: string | null };
    metadata?: Record<string, unknown>;
  }
) {
  const { user } = requirePrincipal(event);
  await insertAuditEvent({
    organizationId: entry.organizationId,
    actorUserId: user.id,
    actorEmail: user.email,
    // Staff reach organization data only through the back office.
    isPlatformStaff: event.path.startsWith('/api/admin/'),
    action: entry.action,
    targetType: entry.target?.type ?? null,
    targetId: entry.target?.id ?? null,
    targetLabel: entry.target?.label ?? null,
    metadata: entry.metadata ?? null,
  });
  // Forces fast GETs (exports) into the logs too; keeps a name set earlier.
  if (!event.context.wideEvent?.audit)
    enrichLog(event, { audit: entry.action });
}
