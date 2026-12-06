import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { deleteOpportunityForever } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityRouteParams } from '~~/shared/contracts/opportunity';

/** Only while nobody has applied; otherwise 409 and the organizer closes it. */
export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunity:delete'
  );
  await deleteOpportunityForever(record);
  return respondNoContent(event);
});
