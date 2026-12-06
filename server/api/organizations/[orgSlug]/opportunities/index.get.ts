import { authorizeCommunityAccess } from '~~/server/features/organization/organization.policy';
import { listOpportunities } from '~~/server/features/opportunity/opportunity.service';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const access = await authorizeCommunityAccess(
    event,
    orgSlug,
    'opportunity:read'
  );
  return listOpportunities(access.organization.id, {
    userId: access.principal.user.id,
    canManage: canAccessOrganization(access, 'opportunity:update'),
  });
});
