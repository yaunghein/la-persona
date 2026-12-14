import { authorizeApplicationAccess } from '~~/server/features/opportunity/opportunity.policy';
import { loadApplicationRow } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityApplicationRouteParams } from '~~/shared/contracts/opportunity';

/** One application, for a link that opens it (the list is paginated). */
export default defineEventHandler(async (event) => {
  const { applicationId } = await parseRouteParams(
    event,
    OpportunityApplicationRouteParams
  );
  const found = await authorizeApplicationAccess(event, applicationId, {
    reviewer: 'read',
  });
  return loadApplicationRow(applicationId, found.opportunity.organizationId);
});
