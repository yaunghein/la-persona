import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { applyToOpportunity } from '~~/server/features/opportunity/opportunity.service';
import {
  ApplyToOpportunityRequest,
  OpportunityRouteParams,
} from '~~/shared/contracts/opportunity';

export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record, organization, principal } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunityApplication:create'
  );
  const request = await parseRequestBody(event, ApplyToOpportunityRequest);
  const result = await applyToOpportunity(
    record,
    organization,
    principal.user,
    request
  );
  enrichLog(event, {
    application: { id: result.application.id, status: 'applied' },
    email: { attempted: true, to: result.recipients },
  });
  trackEmailSends(event, result.emails);
  return respondCreated(
    event,
    `/api/opportunity-applications/${result.application.id}`,
    { id: result.application.id }
  );
});
