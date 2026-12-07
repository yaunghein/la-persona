import { optOutOfOpportunityEmails } from '~~/server/features/opportunity/opportunity-email-opt-out.service';
import { OpportunityEmailOptOutRouteParams } from '~~/shared/contracts/opportunity';

/**
 * Stops one community's opportunity emails for one person. Also the RFC 8058
 * one-click target: mail apps POST `List-Unsubscribe=One-Click` here, so the
 * body is ignored and repeats are harmless.
 */
export default defineEventHandler(async (event) => {
  const { token } = await parseRouteParams(
    event,
    OpportunityEmailOptOutRouteParams
  );
  const { userId, organizationId } = await optOutOfOpportunityEmails(token);
  enrichLog(event, {
    opportunity_email_opt_out: { user_id: userId, action: 'opt_out' },
    organization_id: organizationId,
  });
  return respondNoContent(event);
});
