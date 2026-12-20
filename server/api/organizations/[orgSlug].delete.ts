import { deleteOwnOrganization } from '~~/server/features/organization/organization-admin.service';
import {
  DeleteOrganizationRequest,
  OrganizationRouteParams,
} from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const { organization, principal } = await authorizeOrganizationAccess(
    event,
    orgSlug,
    'organization:delete'
  );
  const { confirmName } = await parseRequestBody(
    event,
    DeleteOrganizationRequest
  );
  if (confirmName !== organization.name.trim()) {
    throw badRequest('Type the name to confirm.', 'confirmation_mismatch');
  }
  assertFreshSession(principal);

  const { memberEmails, orphanedFiles } =
    await deleteOwnOrganization(organization);
  enrichLog(event, {
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      type: organization.type,
      member_emails: memberEmails,
    },
  });
  if (orphanedFiles) enrichLog(event, { orphaned_files: orphanedFiles });
  return respondNoContent(event);
});
