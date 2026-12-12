import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { updateOpportunity } from '~~/server/features/opportunity/opportunity.service';
import {
  OpportunityRouteParams,
  UpdateOpportunityRequest,
} from '~~/shared/contracts/opportunity';

export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record, principal, organization } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunity:update'
  );
  const request = await parseRequestBody(event, UpdateOpportunityRequest);
  enrichLog(event, {
    opportunity: {
      changed: Object.keys(request).filter(
        (key) => key !== 'expectedUpdatedAt'
      ),
      is_open: request.isOpen,
    },
  });
  return updateOpportunity(
    record,
    request,
    principal.user.id,
    organization.timeZone
  );
});
