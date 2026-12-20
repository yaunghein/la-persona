import { auth } from '~~/server/auth';
import { findUser } from '~~/server/features/auth/user-admin.repository';
import { authorizeMemberAccess } from '~~/server/features/organization/organization.policy';
import { assertMemberRoleChangeable } from '~~/server/features/organization/community.service';
import {
  MemberRouteParams,
  UpdateMemberRequest,
} from '~~/shared/contracts/organization';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';

export default defineEventHandler(async (event) => {
  const { memberId } = await parseRouteParams(event, MemberRouteParams);
  const { organization, target: member } = await authorizeMemberAccess(
    event,
    memberId,
    'member:update'
  );
  const { role } = await parseRequestBody(event, UpdateMemberRequest);
  if (organization.type === ORGANIZATION_TYPES.COMPANY && role !== 'member') {
    throw badRequest('Company members can only have the member role.');
  }

  const target = await assertMemberRoleChangeable(memberId, organization.id);
  await auth.api.updateMemberRole({
    body: { memberId, role, organizationId: organization.id },
    headers: event.headers,
  });
  enrichLog(event, { member: { previous_role: target.role, new_role: role } });
  await recordAudit(event, {
    organizationId: organization.id,
    action: 'member.role_changed',
    target: {
      type: 'member',
      id: memberId,
      label: (await findUser(member.userId))?.email,
    },
    metadata: { from: target.role, to: role },
  });
  return { id: memberId, role };
});
