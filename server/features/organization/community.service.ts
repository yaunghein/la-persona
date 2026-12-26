import { nanoid } from 'nanoid';
import { env } from '~~/env';
import { runInTransaction } from '~~/server/features/billing/billing.repository';
import { countContactsByCardIds } from '~~/server/features/contact/contact.repository';
import { formatEventDateTime } from '~~/server/features/event/event-email-content';
import {
  countCheckedInByUsersInOrganization,
  deleteRegistrationsForUserInOrganization,
} from '~~/server/features/event/registration.repository';
import {
  countMembersAndEvents,
  countOwners,
  deleteMemberWithCommunityData,
  findMemberInOrganization,
  findMembership,
  findOrganizationById,
  findCommunityBySlug,
  findOrganizerCardSlug,
  findPersonalCardOfUser,
  findUserAccount,
  findUserCardInOrganization,
  insertCommunityCard,
  insertMember,
  listCardsOfUsersInOrganization,
  listPendingInvitations,
  listMembersWithUsers,
  listUserOrganizations,
  updateOrganizationProfile,
  updateOrganizationTimeZone,
} from '~~/server/features/organization/community.repository';
import {
  ensureCommunitySetting,
  findCommunitySettingByInviteToken,
  upsertCommunitySettingByOrganizationId,
} from '~~/server/features/organization/community-setting.repository';
import { toCsv } from '~~/server/lib/csv';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import { fullName, splitPersonName } from '~~/shared/utils/person-name';
import type { Collection } from '~~/shared/contracts/collection';
import type {
  CommunityAbout,
  PublicCommunityPage,
  CommunityInviteStats,
  CommunityMember,
  CommunitySettings,
  JoinLink,
  JoinLinkPreview,
  MembershipResult,
  UpdateCommunitySettingsRequest,
  UserOrganization,
} from '~~/shared/contracts/organization';
import { toCommunitySettings } from '~~/shared/contracts/organization';
import {
  formatCommunityRole,
  isOrganizationManagerRole,
  type OrganizationMemberRole,
} from '~~/shared/permissions/organization';
import {
  ORGANIZATION_TYPES,
  type OrganizationType,
} from '~~/shared/utils/constants';
import { ROUTES } from '~~/shared/utils/routes';
import { slugify } from '~~/shared/utils/slugify';

export function communityHomePath(organizationSlug: string) {
  return `${ROUTES.PLATFORM.ROOT}/${organizationSlug}`;
}

export function joinLinkUrl(token: string) {
  return `${env.BASE_URL}${ROUTES.INVITE.COMMUNITY_JOIN(token)}`;
}

export async function listOrganizationsOfUser(
  userId: string
): Promise<Collection<UserOrganization>> {
  const rows = await listUserOrganizations(userId);
  return {
    items: rows.map((row) => ({
      ...row,
      type: row.type as OrganizationType,
      role: row.role as OrganizationMemberRole,
    })),
  };
}

export async function communityInviteStats(
  organizationId: string
): Promise<CommunityInviteStats> {
  const [setting, counts] = await Promise.all([
    ensureCommunitySetting(organizationId),
    countMembersAndEvents(organizationId),
  ]);
  return {
    coverUrl: setting?.coverUrl ?? null,
    ...counts,
    foundedYear: setting?.foundedYear ?? new Date().getFullYear(),
  };
}

/**
 * Every community member holds a community card, branded with the
 * community's design and seeded from their personal card. A name typed into
 * an event form is kept whole as the first name (Myanmar names don't split).
 */
export async function ensureCommunityCard(
  userId: string,
  organizationId: string,
  formName?: string
) {
  const existing = await findUserCardInOrganization(userId, organizationId);
  if (existing) return existing;

  const setting = await ensureCommunitySetting(organizationId);
  const [personalCard, account, membership] = await Promise.all([
    findPersonalCardOfUser(userId),
    findUserAccount(userId),
    findMembership(userId, organizationId),
  ]);

  // A one-word name keeps an empty last name (splitPersonName would add "Card").
  const [formFirst, ...formRest] = formName?.trim().split(/\s+/) ?? [];
  const names = formFirst
    ? { firstName: formFirst, lastName: formRest.join(' ') || null }
    : personalCard
      ? { firstName: personalCard.firstName, lastName: personalCard.lastName }
      : splitPersonName(account?.name);
  const firstName = names.firstName || 'Member';
  const lastName = names.lastName || null;

  const inserted = await insertCommunityCard({
    firstName,
    lastName,
    email: personalCard?.email || account?.email || null,
    slug: `${slugify(`${firstName} ${lastName || ''}`.trim() || 'member')}-${nanoid()}`,
    // Event registration creates the card before the membership, and joins on your own are participants.
    position:
      personalCard?.position ||
      formatCommunityRole(membership?.role ?? 'participant'),
    company: personalCard?.company || null,
    phone: personalCard?.phone || null,
    phoneCountryCode: personalCard?.phoneCountryCode || null,
    website: personalCard?.website || null,
    avatarUrl: personalCard?.avatarUrl || account?.image || null,
    socials: personalCard?.socials || [],
    userId,
    organizationId,
    splineUrl: setting?.splineUrl || env.DEFAULT_SPLINE_URL,
    backgroundTheme: setting?.backgroundTheme ?? 'dark',
    wallpaperUrl: setting?.wallpaperUrl || env.DEFAULT_WALLPAPER_URL,
    cardBackUrl: setting?.cardBackUrl || env.DEFAULT_CARD_BACK_URL,
  });
  if (!inserted) throw new Error('Community card insert returned no row.');
  return inserted;
}

/**
 * Adds the user as a participant (idempotent) and makes sure they hold a
 * community card. An existing membership keeps its role, so nobody is demoted.
 */
export async function joinCommunity(userId: string, organizationId: string) {
  // A concurrent join may insert first; then the insert is skipped and we read theirs.
  const membership =
    (await findMembership(userId, organizationId)) ??
    (await insertMember(userId, organizationId, 'participant')) ??
    (await findMembership(userId, organizationId));
  await ensureCommunityCard(userId, organizationId);
  return membership;
}

/**
 * Removes a member with their community card and registrations. Only admins
 * may remove an admin, and the last admin always stays.
 */
export async function removeMember(params: {
  memberId: string;
  organizationId: string;
  actorRole: string;
  actorUserId: string;
}) {
  const target = await findMemberInOrganization(
    params.memberId,
    params.organizationId
  );
  if (!target) throw notFound('Member');

  if (target.role === 'admin' && params.actorRole !== 'admin') {
    throw forbidden(
      'Only an organizer can remove another organizer.',
      'owner_protected'
    );
  }

  const organization = await findOrganizationById(params.organizationId);
  const isCompany = organization?.type === ORGANIZATION_TYPES.COMPANY;
  await runInTransaction(async (tx) => {
    if (
      target.role === 'admin' &&
      (await countOwners(params.organizationId, tx)) <= 1
    ) {
      throw conflict(
        isCompany
          ? "The last admin can't be offboarded from this company."
          : 'The last organizer cannot be removed from this community.',
        'last_owner'
      );
    }
    if (isCompany) {
      const { offboardCompanyMember } =
        await import('~~/server/features/organization/company.service');
      await offboardCompanyMember(
        {
          memberId: target.id,
          organizationId: params.organizationId,
          actorUserId: params.actorUserId,
        },
        tx
      );
      return;
    }
    await deleteRegistrationsForUserInOrganization(
      target.userId,
      params.organizationId,
      tx
    );
    await deleteMemberWithCommunityData(
      {
        memberId: target.id,
        userId: target.userId,
        organizationId: params.organizationId,
      },
      tx
    );
  });
  return target;
}

/** Managers keep their role; only participant, member and volunteer can be switched here. */
export async function assertMemberRoleChangeable(
  memberId: string,
  organizationId: string
) {
  const target = await findMemberInOrganization(memberId, organizationId);
  if (!target) throw notFound('Member');
  if (isOrganizationManagerRole(target.role)) {
    throw forbidden(
      'The organizer role cannot be changed here.',
      'manager_role_locked'
    );
  }
  return target;
}

/** Active members with their card, connections and attendance, plus pending invitations. */
export async function listCommunityMembers(
  organizationId: string
): Promise<Collection<CommunityMember>> {
  const rows = await listMembersWithUsers(organizationId);
  const userIds = rows.map((row) => row.user.id);
  const cards = await listCardsOfUsersInOrganization(userIds, organizationId);
  const cardByUserId = new Map<string, (typeof cards)[number]>();
  for (const item of cards) {
    if (!item.userId || cardByUserId.has(item.userId)) continue;
    cardByUserId.set(item.userId, item);
  }

  const [checkIns, connections, invitations] = await Promise.all([
    countCheckedInByUsersInOrganization(userIds, organizationId),
    countContactsByCardIds([...cardByUserId.values()].map((item) => item.id)),
    listPendingInvitations(organizationId),
  ]);

  const members: CommunityMember[] = rows.map((row) => {
    const communityCard = cardByUserId.get(row.user.id);
    const fallbackName = splitPersonName(row.user.name);
    const firstName =
      communityCard?.firstName || fallbackName.firstName || row.user.name;
    const lastName = communityCard?.lastName || fallbackName.lastName || null;
    return {
      id: row.member.id,
      kind: 'member',
      name: fullName(firstName, lastName) || row.user.name,
      role: communityCard?.position || formatCommunityRole(row.member.role),
      company: communityCard?.company || '',
      connections: communityCard ? (connections.get(communityCard.id) ?? 0) : 0,
      eventsAttended: checkIns.get(row.user.id) ?? 0,
      status: 'active',
      memberRole: row.member.role as OrganizationMemberRole,
      email: communityCard?.email || row.user.email,
      joinedAt: row.member.createdAt.toISOString(),
      avatarUrl: communityCard?.avatarUrl || row.user.image,
      cardSlug: communityCard?.slug || null,
      firstName,
      lastName,
      phone: communityCard?.phone || null,
      linkedin:
        communityCard?.socials?.find((item) =>
          item.label.toLowerCase().includes('linkedin')
        )?.value || null,
    };
  });

  // An invite stays pending when its person joined another way first (join
  // link, event) or was already in; they show once, as the member.
  const memberEmails = new Set(rows.map((row) => row.user.email.toLowerCase()));
  const pending: CommunityMember[] = invitations
    .filter((row) => !memberEmails.has(row.email.toLowerCase()))
    .map((row) => ({
      id: row.id,
      kind: 'invitation',
      name: row.email,
      role: formatCommunityRole(row.role),
      company: '',
      connections: 0,
      eventsAttended: 0,
      status: 'pending',
      memberRole: (row.role || 'member') as OrganizationMemberRole,
      email: row.email,
      joinedAt: row.createdAt.toISOString(),
      avatarUrl: null,
      cardSlug: null,
      firstName: null,
      lastName: null,
      phone: null,
      linkedin: null,
    }));

  const items = [...members, ...pending].sort(
    (a, b) => Date.parse(b.joinedAt) - Date.parse(a.joinedAt)
  );
  return { items };
}

/** The members list, including pending invitations, as a spreadsheet. */
export async function exportCommunityMembersCsv(organization: {
  id: string;
  timeZone: string;
}) {
  const { items } = await listCommunityMembers(organization.id);
  const when = (value: string) =>
    formatEventDateTime(new Date(value), organization.timeZone);
  return {
    rows: items.length,
    csv: toCsv([
      [
        'Name',
        'Email',
        'Phone',
        'Job title',
        'Company',
        'Role',
        'Status',
        'Joined',
        'LinkedIn',
      ],
      ...items.map((member) => [
        member.name,
        member.email ?? '',
        member.phone ?? '',
        member.role,
        member.company,
        formatCommunityRole(member.memberRole),
        member.status === 'pending' ? 'Pending' : 'Active',
        when(member.joinedAt),
        member.linkedin ?? '',
      ]),
    ]),
  };
}

// ── Join links ──────────────────────────────────────────────────────────────

export async function describeJoinLink(
  organizationId: string
): Promise<JoinLink> {
  const setting = await ensureCommunitySetting(organizationId);
  return {
    url: setting ? joinLinkUrl(setting.inviteToken) : '',
  };
}

/** The community behind a join link; unknown or replaced tokens are not found. */
async function resolveJoinLink(token: string) {
  const setting = await findCommunitySettingByInviteToken(token);
  if (!setting) throw notFound('Invite link');

  const organization = await findOrganizationById(setting.organizationId);
  if (!organization || organization.type !== ORGANIZATION_TYPES.COMMUNITY) {
    throw notFound('Community');
  }
  return organization;
}

export async function previewJoinLink(
  token: string,
  viewerUserId: string | null
): Promise<JoinLinkPreview> {
  const organization = await resolveJoinLink(token);
  const [stats, membership] = await Promise.all([
    communityInviteStats(organization.id),
    viewerUserId ? findMembership(viewerUserId, organization.id) : null,
  ]);
  return {
    organizationName: organization.name,
    organizationSlug: organization.slug,
    logoUrl: organization.logo,
    alreadyMember: viewerUserId ? !!membership : null,
    ...stats,
  };
}

export async function joinCommunityWithLink(token: string, userId: string) {
  return joinAsParticipant(await resolveJoinLink(token), userId);
}

/** Communities are open: anyone signed in can join from the public page. */
export async function joinCommunityBySlug(slug: string, userId: string) {
  const community = await findCommunityBySlug(slug);
  if (!community) throw notFound('Community');
  return joinAsParticipant(community, userId);
}

async function joinAsParticipant(
  organization: { id: string; slug: string },
  userId: string
): Promise<
  MembershipResult & { organizationId: string; alreadyMember: boolean }
> {
  const alreadyMember = !!(await findMembership(userId, organization.id));
  await joinCommunity(userId, organization.id);
  return {
    organizationId: organization.id,
    alreadyMember,
    organizationSlug: organization.slug,
    redirectTo: communityHomePath(organization.slug),
  };
}

// ── Profile (settings + about) ──────────────────────────────────────────────

export async function describeCommunitySettings(
  organizationId: string
): Promise<CommunitySettings> {
  const [organization, setting] = await Promise.all([
    findOrganizationById(organizationId),
    ensureCommunitySetting(organizationId),
  ]);
  if (!organization || !setting) throw notFound('Community');
  return toCommunitySettings({
    ...setting,
    name: organization.name,
    logo: organization.logo,
    brandColor: organization.brandColor,
    pageThemeColor: organization.pageThemeColor,
    pageThemeMode: organization.pageThemeMode,
    timeZone: organization.timeZone,
    hideCardsFromSearch: organization.hideCardsFromSearch,
  });
}

/** Rich text is sanitized on write, so every renderer can trust stored HTML. */
export async function updateCommunitySettings(
  organizationId: string,
  changes: UpdateCommunitySettingsRequest
): Promise<CommunitySettings> {
  if (changes.organizerMemberId) {
    const organizer = await findMemberInOrganization(
      changes.organizerMemberId,
      organizationId
    );
    if (!organizer || organizer.role !== 'admin') {
      throw badRequest(
        'Choose an organizer of this community.',
        'invalid_organizer'
      );
    }
  }

  if (changes.timeZone) {
    await updateOrganizationTimeZone(organizationId, changes.timeZone);
  }
  const organization = await updateOrganizationProfile(organizationId, {
    name: changes.name,
    logo: changes.logoUrl,
    brandColor: changes.brandColor,
    pageThemeColor: changes.pageThemeColor,
    pageThemeMode: changes.pageThemeMode,
    hideCardsFromSearch: changes.hideCardsFromSearch,
  });
  if (!organization) throw notFound('Community');

  const setting = await upsertCommunitySettingByOrganizationId(organizationId, {
    description: sanitizeRichText(changes.description) ?? '',
    guidelines: sanitizeRichText(changes.guidelines) ?? '',
    whyJoin: sanitizeRichText(changes.whyJoin) ?? '',
    coverUrl: changes.coverImageUrl,
    organizerMemberId: changes.organizerMemberId,
    foundedYear: changes.foundedYear,
  });
  if (!setting) throw notFound('Community');
  return toCommunitySettings({
    ...setting,
    name: organization.name,
    logo: organization.logo,
    brandColor: organization.brandColor,
    pageThemeColor: organization.pageThemeColor,
    pageThemeMode: organization.pageThemeMode,
    timeZone: organization.timeZone,
    hideCardsFromSearch: organization.hideCardsFromSearch,
  });
}

export async function describeCommunityAbout(
  organizationId: string
): Promise<CommunityAbout> {
  const [settings, counts, organizerCardSlug] = await Promise.all([
    describeCommunitySettings(organizationId),
    countMembersAndEvents(organizationId),
    findOrganizerCardSlug(organizationId),
  ]);
  return { ...settings, ...counts, organizerCardSlug };
}

export async function describePublicCommunity(
  slug: string,
  viewerUserId: string | null
): Promise<PublicCommunityPage> {
  const community = await findCommunityBySlug(slug);
  if (!community) throw notFound('Community');
  const [about, membership] = await Promise.all([
    describeCommunityAbout(community.id),
    viewerUserId ? findMembership(viewerUserId, community.id) : null,
  ]);
  return {
    viewer: { isMember: !!membership },
    name: about.name,
    logoUrl: about.logoUrl,
    coverImageUrl: about.coverImageUrl,
    description: about.description,
    guidelines: about.guidelines,
    whyJoin: about.whyJoin,
    memberCount: about.memberCount,
    eventCount: about.eventCount,
    foundedYear: about.foundedYear,
    organizerCardSlug: about.organizerCardSlug,
  };
}
