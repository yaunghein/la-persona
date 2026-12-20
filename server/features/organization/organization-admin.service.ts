import { deleteObjects, listObjectsUnder } from '~~/server/lib/object-storage';
import { nanoid } from 'nanoid';
import { env } from '~~/env';
import {
  countOrganizationCardsAndPayments,
  deleteOrganization,
  detachOrganizationPayments,
  findOrganizationDetail,
  hasPersonalOrganization,
  insertOrganizationWithOwner,
  isOrganizationSlugTaken,
  listMemberEmails,
  listOrganizationsWithCounts,
  updateOrganizationIdentity,
  userExists,
} from '~~/server/features/organization/organization-admin.repository';
import {
  findCommunitySettingByOrganizationId,
  upsertCommunitySettingByOrganizationId,
} from '~~/server/features/organization/community-setting.repository';
import {
  upsertPendingInvitation,
  updateCommunityCardsBrand,
} from '~~/server/features/organization/community.repository';
import { ensureCommunityCard } from '~~/server/features/organization/community.service';
import {
  ensureCompanySetting,
  findCompanySetting,
  propagateCompanyBrand,
  updateCompanySettings,
} from '~~/server/features/organization/company.service';
import { sendOrganizerInvitationEmail } from '~~/server/features/organization/invitation.notifications';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import type { Collection } from '~~/shared/contracts/collection';
import {
  toCommunitySettings,
  type AdminOrganizationDetail,
  type AdminOrganizationSummary,
  type CreateOrganizationRequest,
  type UpdateOrganizationRequest,
} from '~~/shared/contracts/organization';
import {
  ORGANIZATION_TYPES,
  type OrganizationType,
} from '~~/shared/utils/constants';
import { slugify } from '~~/shared/utils/slugify';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OWNER_INVITATION_DAYS = 7;

function toSummary(
  row: Awaited<ReturnType<typeof listOrganizationsWithCounts>>[number]
): AdminOrganizationSummary {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logo: row.logo,
    type: row.type as OrganizationType,
    createdAt: row.createdAt.toISOString(),
    memberCount: row.memberCount,
    cardCount: row.cardCount,
    formCount: row.formCount,
    submissionCount: row.submissionCount,
  };
}

export async function listOrganizations(): Promise<
  Collection<AdminOrganizationSummary>
> {
  return { items: (await listOrganizationsWithCounts()).map(toSummary) };
}

/**
 * Personal spaces get their owner at once. A community starts empty and its
 * owner is invited by email; accepting adds them and their community card.
 */
export async function createOrganization(
  request: CreateOrganizationRequest,
  inviterId: string
) {
  const isPersonal = request.type === ORGANIZATION_TYPES.PERSONAL;
  let slug = slugify(request.slug || request.name);
  if (!slug || !SLUG_PATTERN.test(slug)) {
    throw badRequest(
      'Slug must be lowercase letters, numbers, and hyphens only (e.g. acme-corp)',
      'invalid_slug'
    );
  }
  if (await isOrganizationSlugTaken(slug))
    slug = `${slug}-${nanoid(6).toLowerCase()}`;

  const ownerUserId = request.ownerUserId ?? null;
  if (ownerUserId) {
    if (!(await userExists(ownerUserId))) throw notFound('Owner user');
    if (isPersonal && (await hasPersonalOrganization(ownerUserId))) {
      throw conflict(
        'User already has a personal organization.',
        'personal_org_exists'
      );
    }
  }

  const created = await insertOrganizationWithOwner({
    name: isPersonal ? `${request.name}'s Space` : request.name,
    slug,
    type: request.type,
    ownerUserId,
  });
  if (request.type === ORGANIZATION_TYPES.COMPANY) {
    await ensureCompanySetting(created.id);
  }

  const invited =
    !isPersonal && request.ownerEmail
      ? await sendOrganizerInvitation(created, request.ownerEmail, inviterId)
      : null;

  return {
    summary: toSummary({
      ...created,
      memberCount: ownerUserId ? 1 : 0,
      cardCount: 0,
      formCount: 0,
      submissionCount: 0,
    }),
    ownerInvitation: invited?.invitation ?? null,
    emails: invited?.emails ?? null,
  };
}

/** Organizers are stored as `admin` and only Thakhin invites them. */
async function sendOrganizerInvitation(
  organization: {
    id: string;
    name: string;
    type: OrganizationType;
    logo: string | null;
    brandColor: string | null;
  },
  email: string,
  inviterId: string
) {
  const invitation = await upsertPendingInvitation({
    organizationId: organization.id,
    email,
    role: 'admin',
    inviterId,
    expiresAt: new Date(
      Date.now() + OWNER_INVITATION_DAYS * 24 * 60 * 60 * 1000
    ),
  });
  const emails = sendOrganizerInvitationEmail({
    to: invitation.email,
    organization,
    invitationId: invitation.id,
  });
  return { invitation, emails };
}

export async function inviteOrganizer(
  organizationId: string,
  email: string,
  inviterId: string
) {
  const detail = await findOrganizationDetail(organizationId);
  if (!detail) throw notFound('Organization');
  if (detail.organization.type !== ORGANIZATION_TYPES.COMMUNITY) {
    throw conflict('Only communities have organizers.', 'not_community');
  }
  if (detail.members.some((row) => row.userEmail.toLowerCase() === email)) {
    throw conflict(
      'This person is already a member of this community.',
      'already_member'
    );
  }
  return {
    organization: detail.organization,
    ...(await sendOrganizerInvitation(detail.organization, email, inviterId)),
  };
}

/** Creates the community card a member is missing (e.g. owners from before cards came with membership). */
export async function createMemberCommunityCard(
  organizationId: string,
  userId: string
) {
  const detail = await findOrganizationDetail(organizationId);
  if (!detail) throw notFound('Organization');
  if (detail.organization.type !== ORGANIZATION_TYPES.COMMUNITY) {
    throw conflict(
      'Only community members hold community cards.',
      'not_community'
    );
  }
  const holder = detail.members.find((row) => row.userId === userId);
  if (!holder) throw notFound('Member');
  if (detail.cards.some((row) => row.userId === userId)) {
    throw conflict('This member already has a community card.', 'card_exists');
  }
  const card = await ensureCommunityCard(userId, organizationId);
  return { card, holderEmail: holder.userEmail };
}

export async function describeOrganization(
  organizationId: string
): Promise<AdminOrganizationDetail> {
  const detail = await findOrganizationDetail(organizationId);
  if (!detail) throw notFound('Organization');
  const { organization } = detail;
  const isCommunity = organization.type === ORGANIZATION_TYPES.COMMUNITY;
  const setting = isCommunity
    ? await findCommunitySettingByOrganizationId(organizationId)
    : null;
  const isCompany = organization.type === ORGANIZATION_TYPES.COMPANY;
  const companySetting = isCompany
    ? await findCompanySetting(organizationId)
    : null;

  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    logo: organization.logo,
    type: organization.type as OrganizationType,
    createdAt: organization.createdAt.toISOString(),
    members: detail.members,
    cards: detail.cards,
    community: isCommunity
      ? toCommunitySettings({
          ...setting,
          name: organization.name,
          logo: organization.logo,
          brandColor: organization.brandColor,
          timeZone: organization.timeZone,
          hideCardsFromSearch: organization.hideCardsFromSearch,
        })
      : null,
    company: isCompany
      ? {
          website: companySetting?.website ?? '',
          logoUrl: organization.logo ?? '',
          brandColor: organization.brandColor ?? '',
          coverImageUrl: companySetting?.coverUrl ?? '',
          splineUrl: companySetting?.splineUrl ?? '',
          backgroundTheme: companySetting?.backgroundTheme ?? 'dark',
        }
      : null,
  };
}

const COMMUNITY_FIELDS = [
  'description',
  'guidelines',
  'whyJoin',
  'logoUrl',
  'coverImageUrl',
  'splineUrl',
  'backgroundTheme',
  'wallpaperUrl',
  'cardBackUrl',
  'emailQrBackgroundUrl',
  'emailContactExchangeUrl',
  'emailAfterEventUrl',
] as const;

const COMPANY_FIELDS = [
  'website',
  'logoUrl',
  'coverImageUrl',
  'splineUrl',
  'backgroundTheme',
] as const;

export async function updateOrganization(
  organizationId: string,
  changes: UpdateOrganizationRequest
) {
  const detail = await findOrganizationDetail(organizationId);
  if (!detail) throw notFound('Organization');
  const existing = detail.organization;

  if (
    changes.slug !== existing.slug &&
    (await isOrganizationSlugTaken(changes.slug, organizationId))
  ) {
    throw conflict(
      'That slug is already used by another organization.',
      'slug_taken'
    );
  }

  const changedCommunityFields = COMMUNITY_FIELDS.filter(
    (field) => changes[field] !== undefined
  );
  const writesCommunity =
    existing.type === ORGANIZATION_TYPES.COMMUNITY &&
    changedCommunityFields.length > 0;

  const updated = await updateOrganizationIdentity(organizationId, {
    name: changes.name,
    slug: changes.slug,
    ...(writesCommunity && changes.logoUrl !== undefined
      ? { logo: changes.logoUrl }
      : {}),
    ...(existing.type !== ORGANIZATION_TYPES.PERSONAL &&
    changes.brandColor !== undefined
      ? { brandColor: changes.brandColor }
      : {}),
  });
  if (!updated) throw notFound('Organization');

  let cardsUpdated = 0;
  const changedCompanyFields = COMPANY_FIELDS.filter(
    (field) => changes[field] !== undefined
  );
  if (existing.type === ORGANIZATION_TYPES.COMPANY) {
    // Company cards always carry the company name, website and design.
    await updateCompanySettings(organizationId, {
      name: changes.name,
      website: changes.website,
      logoUrl: changes.logoUrl,
      coverImageUrl: changes.coverImageUrl,
    });
    if (changes.splineUrl !== undefined) {
      await propagateCompanyBrand(
        organizationId,
        'splineUrl',
        changes.splineUrl
      );
    }
    if (changes.backgroundTheme !== undefined) {
      await propagateCompanyBrand(
        organizationId,
        'backgroundTheme',
        changes.backgroundTheme
      );
    }
    cardsUpdated = detail.cards.length;
  }
  if (writesCommunity) {
    const brand = (value: string | null | undefined) =>
      value === undefined ? undefined : (value ?? '');
    const setting = await upsertCommunitySettingByOrganizationId(
      organizationId,
      {
        description: sanitizeRichText(changes.description ?? '') ?? '',
        guidelines: sanitizeRichText(changes.guidelines ?? '') ?? '',
        whyJoin: sanitizeRichText(changes.whyJoin ?? '') ?? '',
        coverUrl: changes.coverImageUrl,
        splineUrl: brand(changes.splineUrl),
        backgroundTheme: changes.backgroundTheme,
        wallpaperUrl: brand(changes.wallpaperUrl),
        cardBackUrl: brand(changes.cardBackUrl),
        emailQrBackgroundUrl: brand(changes.emailQrBackgroundUrl),
        emailContactExchangeUrl: brand(changes.emailContactExchangeUrl),
        emailAfterEventUrl: brand(changes.emailAfterEventUrl),
      }
    );

    if (changes.applyToMemberCards && setting) {
      cardsUpdated = detail.cards.length;
      if (cardsUpdated) {
        await updateCommunityCardsBrand(organizationId, {
          splineUrl: setting.splineUrl,
          backgroundTheme: setting.backgroundTheme,
          wallpaperUrl: setting.wallpaperUrl,
          cardBackUrl: setting.cardBackUrl,
        });
      }
    }
  }

  return {
    id: updated.id,
    slug: updated.slug,
    cardsUpdated,
    changedCommunityFields: writesCommunity
      ? changedCommunityFields
      : changedCompanyFields,
  };
}

/** Organizations with cards or payment history are kept for the record. */
export async function removeOrganization(organizationId: string) {
  if (organizationId === env.PLACEHOLDER_ORGANIZATION_ID) {
    throw conflict(
      'The placeholder organization cannot be deleted.',
      'placeholder_org'
    );
  }
  const detail = await findOrganizationDetail(organizationId);
  if (!detail) throw notFound('Organization');

  const { cardCount, paymentCount } =
    await countOrganizationCardsAndPayments(organizationId);
  if (cardCount > 0) {
    throw conflict(
      "Remove this organization's cards before deleting it.",
      'org_has_cards'
    );
  }
  if (paymentCount > 0) {
    throw conflict(
      'This organization has payment records and cannot be deleted.',
      'org_has_payments'
    );
  }

  const memberEmails = await listMemberEmails(organizationId);
  const orphanedFiles = await deleteOrganizationWithFiles(organizationId);
  return { organization: detail.organization, memberEmails, orphanedFiles };
}

/**
 * Deletes the organization (everything it owns cascades) and every file under
 * its prefix: images, receipts, form and opportunity uploads. Returns the
 * storage error, if any: the rows are already gone, so an outage must not fail
 * the request. Callers log it as `orphaned_files`.
 */
export async function deleteOrganizationWithFiles(
  organizationId: string
): Promise<OrphanedFiles | null> {
  await detachOrganizationPayments(organizationId);
  await deleteOrganization(organizationId);
  const prefix = `organizations/${organizationId}/`;
  try {
    await deleteObjects(
      (await listObjectsUnder(prefix)).map((object) => object.key)
    );
    return null;
  } catch (error) {
    return { prefixes: [prefix], error: emailErrorLabel(error) };
  }
}

export type OrphanedFiles = { prefixes: string[]; error: string };

/** An organization admin deletes their community or company. */
export async function deleteOwnOrganization(organization: {
  id: string;
  type: string | null;
}) {
  if (
    organization.type === ORGANIZATION_TYPES.PERSONAL ||
    organization.id === env.PLACEHOLDER_ORGANIZATION_ID
  ) {
    throw conflict(
      'Delete your account to remove your personal workspace.',
      'personal_org'
    );
  }
  const memberEmails = await listMemberEmails(organization.id);
  const orphanedFiles = await deleteOrganizationWithFiles(organization.id);
  return { memberEmails, orphanedFiles };
}
