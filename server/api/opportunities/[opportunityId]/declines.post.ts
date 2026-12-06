import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { declineRemaining } from '~~/server/features/opportunity/opportunity.service';
import {
  DeclineRemainingRequest,
  OpportunityRouteParams,
} from '~~/shared/contracts/opportunity';

/** Moves everyone still undecided to Not selected; their emails go out after the response. */
export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record, organization, principal } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunityApplication:update'
  );
  const { note } = await parseRequestBody(event, DeclineRemainingRequest);
  const { declined, emails } = await declineRemaining(
    record,
    organization,
    principal.user.id,
    note ?? null
  );
  enrichLog(event, {
    bulk_decline: { count: declined },
    email: { attempted: declined > 0 },
  });
  trackEmailSends(event, emails);
  return respondAccepted(event, { declined });
});
