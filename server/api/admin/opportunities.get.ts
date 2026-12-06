import {
  opportunityClosedReason,
  type AdminOpportunityRow,
} from '~~/shared/contracts/opportunity';
import { listAllOpportunities } from '~~/server/features/opportunity/opportunity.repository';
import {
  AdminPaginationQuery,
  type Page,
} from '~~/shared/contracts/collection';

/** Read-only overview of every community's opportunities. */
export default defineEventHandler(
  async (event): Promise<Page<AdminOpportunityRow>> => {
    authorizePlatformAccess(event, 'opportunity:read');
    const { limit, offset } = await parseRequestQuery(
      event,
      AdminPaginationQuery
    );
    const { items, total } = await listAllOpportunities(limit, offset);
    return {
      items: items.map((row) => ({
        id: row.opportunity.id,
        title: row.opportunity.title,
        organization: row.organization,
        closedReason: opportunityClosedReason(
          row.opportunity,
          row.applicationCount
        ),
        applications: row.applicationCount,
        createdAt: row.opportunity.createdAt.toISOString(),
      })),
      total,
      limit,
      offset,
    };
  }
);
