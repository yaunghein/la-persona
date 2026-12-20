import { deleteOwnAccount } from '~~/server/features/auth/user-admin.service';
import { DeleteOwnAccountRequest } from '~~/shared/contracts/account';

export default defineEventHandler(async (event) => {
  const principal = requirePrincipal(event);
  const { confirmEmail } = await parseRequestBody(
    event,
    DeleteOwnAccountRequest
  );
  if (confirmEmail !== principal.user.email.toLowerCase()) {
    throw badRequest('Type your email to confirm.', 'confirmation_mismatch');
  }
  assertFreshSession(principal);

  const result = await deleteOwnAccount(principal.user);
  enrichLog(event, {
    target_user: {
      id: result.account.id,
      email: result.account.email,
      deleted_organization_ids: result.deletedOrganizationIds,
      community_organization_ids: result.communityOrganizationIds,
    },
  });
  if (result.orphanedFiles)
    enrichLog(event, { orphaned_files: result.orphanedFiles });
  return respondNoContent(event);
});
