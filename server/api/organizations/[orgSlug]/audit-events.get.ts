import { toAuditEventSummary } from '~~/server/features/audit/audit.mapper';
import { listAuditEvents } from '~~/server/features/audit/audit.repository';
import {
  ListAuditEventsQuery,
  type AuditEventSummary,
} from '~~/shared/contracts/audit';
import type { Page } from '~~/shared/contracts/collection';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(
  async (event): Promise<Page<AuditEventSummary>> => {
    const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
    const { organization } = await authorizeOrganizationAccess(
      event,
      orgSlug,
      'audit:read'
    );
    const query = await parseRequestQuery(event, ListAuditEventsQuery);
    const { rows, total } = await listAuditEvents(organization.id, query);
    return {
      items: rows.map(toAuditEventSummary),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }
);
