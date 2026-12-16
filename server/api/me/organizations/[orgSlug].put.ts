import { joinCommunityBySlug } from '~~/server/features/organization/community.service';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

/** The caller joins a community as a member (idempotent for members). */
export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const principal = requirePrincipal(event);
  const result = await joinCommunityBySlug(orgSlug, principal.user.id);
  enrichLog(event, {
    organization_id: result.organizationId,
    membership: { result: result.alreadyMember ? 'already_member' : 'joined' },
  });
  const body = {
    organizationSlug: result.organizationSlug,
    redirectTo: result.redirectTo,
  };
  return result.alreadyMember
    ? body
    : respondCreated(event, result.redirectTo, body);
});
