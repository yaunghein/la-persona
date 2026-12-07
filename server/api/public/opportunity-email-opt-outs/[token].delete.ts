import { optBackIntoOpportunityEmails } from '~~/server/features/opportunity/opportunity-email-opt-out.service';
import { OpportunityEmailOptOutRouteParams } from '~~/shared/contracts/opportunity';

/** "Turn back on" from the unsubscribe page. */
export default defineEventHandler(async (event) => {
  const { token } = await parseRouteParams(
    event,
    OpportunityEmailOptOutRouteParams
  );
  const { userId, organizationId } = await optBackIntoOpportunityEmails(token);
  enrichLog(event, {
    opportunity_email_opt_out: { user_id: userId, action: 'opt_in' },
    organization_id: organizationId,
  });
  return respondNoContent(event);
});
