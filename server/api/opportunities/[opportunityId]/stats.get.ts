import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { summarizeOpportunity } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityRouteParams } from '~~/shared/contracts/opportunity';

export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunityApplication:read'
  );
  return summarizeOpportunity(record, requestTimezoneOffset(event));
});
