import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import {
  exportApplicationsCsv,
  listApplicationsPage,
} from '~~/server/features/opportunity/opportunity.service';
import {
  ListApplicationsQuery,
  OpportunityRouteParams,
} from '~~/shared/contracts/opportunity';

/** Applications page by page, or all of them as CSV (`Accept: text/csv`). */
export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record, organization } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunityApplication:read'
  );
  const query = await parseRequestQuery(event, ListApplicationsQuery);
  if (!prefersCsv(event)) {
    enrichLog(event, {
      audit: 'opportunity_applications_read',
      opportunity_applications: { status: query.status, offset: query.offset },
    });
    return listApplicationsPage(record, query);
  }

  const { csv, rows } = await exportApplicationsCsv(
    record,
    organization.timeZone
  );
  enrichLog(event, {
    audit: 'opportunity_applications_export',
    export: { kind: 'opportunity_applications', rows },
  });
  await recordAudit(event, {
    organizationId: organization.id,
    action: 'applications.exported',
    target: { type: 'opportunity', id: record.id, label: record.title },
    metadata: { rows },
  });
  return respondCsv(event, `opportunity-${opportunityId}.csv`, csv);
});
