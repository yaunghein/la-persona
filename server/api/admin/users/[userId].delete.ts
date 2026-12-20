import { deleteAccount } from '~~/server/features/auth/user-admin.service';
import { AdminUserRouteParams } from '~~/shared/contracts/account';

export default defineEventHandler(async (event) => {
  const principal = authorizePlatformAccess(event, 'user:delete');
  const { userId } = await parseRouteParams(event, AdminUserRouteParams);

  if (userId === principal.user.id) {
    throw forbidden('You cannot delete your own account.', 'self_delete');
  }
  const result = await deleteAccount({
    userId,
    actorUserId: principal.user.id,
  });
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
