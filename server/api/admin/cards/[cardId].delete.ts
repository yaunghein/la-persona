import {
  deleteCardAndHolderForAdmin,
  deleteCardForAdmin,
} from '~~/server/features/card/card-admin.service';
import {
  AdminCardRouteParams,
  DeleteAdminCardQuery,
} from '~~/shared/contracts/card';

export default defineEventHandler(async (event) => {
  const principal = authorizePlatformAccess(event, 'card:delete');
  const { cardId } = await parseRouteParams(event, AdminCardRouteParams);
  const { withUser } = await parseRequestQuery(event, DeleteAdminCardQuery);

  if (!withUser) {
    const deleted = await deleteCardForAdmin(cardId);
    enrichLog(event, { card: { id: deleted.id, slug: deleted.slug } });
    await recordAudit(event, {
      organizationId: deleted.organizationId,
      action: 'card.deleted',
      target: { type: 'card', id: deleted.id, label: deleted.slug },
    });
    return respondNoContent(event);
  }

  authorizePlatformAccess(event, 'user:delete');
  const result = await deleteCardAndHolderForAdmin({
    cardId,
    actorUserId: principal.user.id,
  });
  enrichLog(event, {
    card: { id: result.card.id, slug: result.card.slug },
    target_user: {
      id: result.account.id,
      email: result.account.email,
      deleted_organization_ids: result.deletedOrganizationIds,
      community_organization_ids: result.communityOrganizationIds,
    },
  });
  // A personal card's organization went with the account.
  if (!result.deletedOrganizationIds.includes(result.card.organizationId)) {
    await recordAudit(event, {
      organizationId: result.card.organizationId,
      action: 'card.deleted',
      target: { type: 'card', id: result.card.id, label: result.card.slug },
    });
  }
  if (result.orphanedFiles)
    enrichLog(event, { orphaned_files: result.orphanedFiles });
  return respondNoContent(event);
});
