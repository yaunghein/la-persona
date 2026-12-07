import { getOpportunityEmailOptOut } from '~~/server/features/opportunity/opportunity-email-opt-out.service';
import { OpportunityEmailOptOutRouteParams } from '~~/shared/contracts/opportunity';

/** Read only: mail scanners open every link, so viewing must not unsubscribe. */
export default defineEventHandler(async (event) => {
  const { token } = await parseRouteParams(
    event,
    OpportunityEmailOptOutRouteParams
  );
  return getOpportunityEmailOptOut(token);
});
