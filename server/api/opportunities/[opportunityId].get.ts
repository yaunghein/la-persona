import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { getOpportunityDetail } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityRouteParams } from '~~/shared/contracts/opportunity';

export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const access = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunity:read'
  );
  return getOpportunityDetail(
    access.record,
    {
      userId: access.principal.user.id,
      canManage: canAccessOrganization(access, 'opportunity:update'),
    },
    access.organization.timeZone
  );
});
