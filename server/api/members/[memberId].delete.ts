import { authorizeMemberAccess } from '~~/server/features/organization/organization.policy';
import { removeMember } from '~~/server/features/organization/community.service';
import { findUser } from '~~/server/features/auth/user-admin.repository';
import { MemberRouteParams } from '~~/shared/contracts/organization';

/** Removes the member, their community card and their registrations. */
export default defineEventHandler(async (event) => {
  const { memberId } = await parseRouteParams(event, MemberRouteParams);
  const { organization, membership, principal, target } =
    await authorizeMemberAccess(event, memberId, 'member:delete');
  await removeMember({
    memberId,
    organizationId: organization.id,
    actorRole: membership.role,
    actorUserId: principal.user.id,
  });
  await recordAudit(event, {
    organizationId: organization.id,
    action: 'member.removed',
    target: {
      type: 'member',
      id: memberId,
      label: (await findUser(target.userId))?.email,
    },
    metadata: { role: target.role },
  });
  return respondNoContent(event);
});
