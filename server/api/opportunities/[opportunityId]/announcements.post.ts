import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { announceOpportunity } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityRouteParams } from '~~/shared/contracts/opportunity';

/** Emails members (later: a reminder to those who haven't applied); sending continues after the response. */
export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record, organization } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunity:update'
  );
  const { recipients, isReminder, emails } = await announceOpportunity(
    record,
    organization
  );
  enrichLog(event, {
    announcement: { recipients, reminder: isReminder },
    email: { attempted: recipients > 0 },
  });
  trackEmailSends(event, emails);
  return respondAccepted(event, { recipients });
});
