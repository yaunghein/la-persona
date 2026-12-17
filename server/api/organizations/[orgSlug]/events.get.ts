import { listOrganizationEvents } from '~~/server/features/event/event.service';
import { authorizeCommunityAccess } from '~~/server/features/organization/organization.policy';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const access = await authorizeCommunityAccess(event, orgSlug, 'event:read');
  return listOrganizationEvents(
    access.organization.id,
    access.principal.user.id,
    canAccessOrganization(access, 'event:update')
  );
});
