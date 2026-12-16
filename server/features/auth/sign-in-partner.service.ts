import { findEventById } from '~~/server/features/event/event.repository';
import { findFormSourceContext } from '~~/server/features/form/form.repository';
import { findOnboardingInvitation } from '~~/server/features/onboarding/onboarding-invitation.repository';
import {
  findCommunityBySlug,
  findInvitationById,
  findOrganizationById,
  findOrganizationBySlug,
} from '~~/server/features/organization/community.repository';
import { findCommunitySettingByInviteToken } from '~~/server/features/organization/community-setting.repository';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import { getSafeInternalPath } from '~~/shared/utils/safe-redirect';

/**
 * The community or company behind the page a sign-in returns to, so every
 * sign-in for one (emails, invites, deep links) gets its co-branded screen
 * and email.
 */
export async function findSignInPartner(path: string) {
  const safePath = getSafeInternalPath(path);
  if (!safePath) return null;
  const organization = await findOrganizationForPath(
    new URL(safePath, 'http://localhost').pathname
  );
  if (
    organization?.type !== ORGANIZATION_TYPES.COMMUNITY &&
    organization?.type !== ORGANIZATION_TYPES.COMPANY
  ) {
    return null;
  }
  return organization;
}

async function findOrganizationForPath(pathname: string) {
  const [, first, second, third, fourth] = pathname.split('/');
  if (!second) return null;
  switch (first) {
    case 'platform':
      return findOrganizationBySlug(second);
    case 'community':
      return findCommunityBySlug(second);
    case 'events':
      return findOrganizationOf(await findEventById(second));
    case 'f':
      return (await findFormSourceContext(second))?.organization ?? null;
    case 'invite':
      if (second === 'card' && third) {
        return findOrganizationOf(await findOnboardingInvitation(third));
      }
      if (second === 'community' && third === 'join' && fourth) {
        return findOrganizationOf(
          await findCommunitySettingByInviteToken(fourth)
        );
      }
      if (second === 'community' && third === 'accept' && fourth) {
        return findOrganizationOf(await findInvitationById(fourth));
      }
      return null;
    default:
      return null;
  }
}

function findOrganizationOf(
  row: { organizationId: string } | null | undefined
) {
  return row ? findOrganizationById(row.organizationId) : null;
}
