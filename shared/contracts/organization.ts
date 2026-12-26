import { z } from 'zod';
import { StoredImageReference, WebsiteUrl } from '~~/shared/contracts/card';
import {
  COMMUNITY_ASSIGNABLE_ROLES,
  COMMUNITY_INVITE_ROLES,
  type OrganizationMemberRole,
} from '~~/shared/permissions/organization';
import {
  BACKGROUND_THEMES,
  type BackgroundTheme,
  type OrganizationType,
} from '~~/shared/utils/constants';
import { isTimeZone } from '~~/shared/utils/time-zone';

export const OrganizationRouteParams = z.object({
  orgSlug: z.string().trim().min(1),
});

/** The admin types the organization's name to confirm. */
export const DeleteOrganizationRequest = z.object({
  confirmName: z.string().trim().max(200),
});

export const MemberRouteParams = z.object({
  memberId: z.string().trim().min(1),
});

export const InvitationRouteParams = z.object({
  invitationId: z.string().trim().min(1),
});

/** `#rrggbb` for email buttons, stored lowercase; null clears it. */
export const BrandColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{6}$/i, 'Enter a 6-digit hex color like #2b5597')
  .transform((value) => value.toLowerCase())
  .nullable();

/** Light or dark for public event and form pages; null passes the choice down (page → organization → visitor's app mode). */
export const PageThemeMode = z.enum(BACKGROUND_THEMES).nullable();

/**
 * A public event or form page's resolved theme: the page's own choice, else
 * its organization's. A null color is La Persona's neutral palette.
 */
export type PageTheme = { color: string | null; mode: BackgroundTheme | null };

/** An IANA zone, e.g. "Asia/Yangon": an organization's or an event's. */
export const TimeZoneName = z
  .string()
  .trim()
  .max(64)
  .refine(isTimeZone, 'Choose a time zone from the list');

export const JoinLinkRouteParams = z.object({
  token: z.string().trim().min(1).max(64),
});

/** An organization the signed-in user belongs to, with their role in it. */
export type UserOrganization = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  type: OrganizationType;
  role: OrganizationMemberRole;
  /** IANA zone the organization's dates and times are read and shown in. */
  timeZone: string;
};

// ── Members ─────────────────────────────────────────────────────────────────

export type CommunityMemberStatus = 'active' | 'pending';

export type CommunityMembersTab = 'all' | 'active' | 'pending';

/** A members-list row: an active member, or a pending email invitation. */
export type CommunityMember = {
  id: string;
  kind: 'member' | 'invitation';
  name: string;
  /** Card job title (or the org role for managers without a title). */
  role: string;
  company: string;
  connections: number;
  eventsAttended: number;
  status: CommunityMemberStatus;
  memberRole: OrganizationMemberRole;
  email?: string | null;
  /** UTC ISO string; format it in the browser. */
  joinedAt: string;
  avatarUrl?: string | null;
  cardSlug?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  linkedin?: string | null;
};

export const UpdateMemberRequest = z.object({
  role: z.enum(COMMUNITY_ASSIGNABLE_ROLES),
});

export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequest>;

// ── Invitations ─────────────────────────────────────────────────────────────

export const CreateInvitationRequest = z.object({
  email: z.email('A valid email is required').trim().toLowerCase(),
  role: z.enum(COMMUNITY_INVITE_ROLES).default('member'),
});

export type CreateInvitationRequest = z.infer<typeof CreateInvitationRequest>;

/** `accepted`: only the invitee, to join. `canceled`: a manager withdraws it. */
export const ReviewInvitationRequest = z.object({
  status: z.enum(['accepted', 'canceled']),
});

export type ReviewInvitationRequest = z.infer<typeof ReviewInvitationRequest>;

export type InvitationInvitee = { email: string };

export type InvitationReviewResult =
  | { status: 'accepted'; organizationSlug: string; redirectTo: string }
  | { status: 'canceled' };

export type CommunityInviteStats = {
  coverUrl: string | null;
  memberCount: number;
  eventCount: number;
  foundedYear: number;
};

export type CommunityInvitationPreview = CommunityInviteStats & {
  id: string;
  email: string;
  organizationName: string;
  organizationSlug: string;
  organizationType: OrganizationType;
  logoUrl: string | null;
  alreadyMember: boolean;
  expired: boolean;
  status: string;
};

// ── Join links ──────────────────────────────────────────────────────────────

export type JoinLink = {
  url: string;
};

/** What anyone holding a join link can see, signed in or not. */
export type JoinLinkPreview = CommunityInviteStats & {
  organizationName: string;
  organizationSlug: string;
  logoUrl: string | null;
  /** Only known when the visitor is signed in. */
  alreadyMember: boolean | null;
};

export type MembershipResult = {
  organizationSlug: string;
  redirectTo: string;
};

// ── Community profile (settings + about) ────────────────────────────────────

export type CommunitySettingsFormValues = {
  name: string;
  description: string;
  guidelines: string;
  whyJoin: string;
  coverImageUrl: string;
  logoUrl: string;
  /** Email button color; '' uses the platform dark. */
  brandColor: string;
  /** Public event and form page tint; '' uses La Persona's neutral. */
  pageThemeColor: string;
  pageThemeMode: BackgroundTheme | null;
  splineUrl: string;
  wallpaperUrl: string;
  cardBackUrl: string;
  /** Member id of the organizer "Contact Organizer" opens; '' hides the button. */
  organizerMemberId: string;
  foundedYear: number;
  timeZone: string;
  hideCardsFromSearch: boolean;
};

/** Community-branded email artwork; only Thakhin edits these. */
export type CommunityEmailImages = {
  emailQrBackgroundUrl: string;
  emailContactExchangeUrl: string;
  emailAfterEventUrl: string;
};

export type CommunitySettings = CommunitySettingsFormValues &
  CommunityEmailImages & { backgroundTheme: BackgroundTheme };

const richText = z.string().max(20_000);

/**
 * Rich-text fields are sanitized on the server before they are stored.
 * Images are sent only when they change; an omitted image is kept.
 */
export const UpdateCommunitySettingsRequest = z.object({
  name: z.string().trim().min(1, 'Organization name cannot be empty.').max(120),
  description: richText,
  guidelines: richText,
  whyJoin: richText,
  logoUrl: StoredImageReference.optional(),
  coverImageUrl: StoredImageReference.optional(),
  brandColor: BrandColor.optional(),
  pageThemeColor: BrandColor.optional(),
  pageThemeMode: PageThemeMode.optional(),
  timeZone: TimeZoneName.optional(),
  hideCardsFromSearch: z.boolean().optional(),
  /** null clears the choice; omitted keeps it. */
  organizerMemberId: z.string().trim().min(1).nullable().optional(),
  foundedYear: z
    .number()
    .int()
    .min(1900)
    .refine((year) => year <= new Date().getFullYear(), {
      message: 'Founded year cannot be in the future.',
    })
    .optional(),
});

export type UpdateCommunitySettingsRequest = z.infer<
  typeof UpdateCommunitySettingsRequest
>;

export type CommunityAbout = CommunitySettings & {
  memberCount: number;
  eventCount: number;
  organizerCardSlug: string | null;
};

/** The public community page: the About content without settings-only fields. */
export type PublicCommunity = Pick<
  CommunityAbout,
  | 'name'
  | 'logoUrl'
  | 'coverImageUrl'
  | 'description'
  | 'guidelines'
  | 'whyJoin'
  | 'memberCount'
  | 'eventCount'
  | 'foundedYear'
  | 'organizerCardSlug'
>;

/** Signed-in members see "Open Community" instead of "Join Community". */
export type PublicCommunityPage = PublicCommunity & {
  viewer: { isMember: boolean };
};

export function toCommunitySettings(params: {
  name: string;
  logo?: string | null;
  brandColor?: string | null;
  pageThemeColor?: string | null;
  pageThemeMode?: BackgroundTheme | null;
  coverUrl?: string | null;
  description?: string | null;
  guidelines?: string | null;
  whyJoin?: string | null;
  splineUrl?: string | null;
  backgroundTheme?: BackgroundTheme | null;
  wallpaperUrl?: string | null;
  cardBackUrl?: string | null;
  emailQrBackgroundUrl?: string | null;
  emailContactExchangeUrl?: string | null;
  emailAfterEventUrl?: string | null;
  organizerMemberId?: string | null;
  foundedYear?: number | null;
  timeZone: string;
  hideCardsFromSearch: boolean;
}): CommunitySettings {
  return {
    name: params.name,
    logoUrl: params.logo?.trim() || '',
    brandColor: params.brandColor ?? '',
    pageThemeColor: params.pageThemeColor ?? '',
    pageThemeMode: params.pageThemeMode ?? null,
    coverImageUrl: params.coverUrl?.trim() || '',
    description: params.description ?? '',
    guidelines: params.guidelines ?? '',
    whyJoin: params.whyJoin ?? '',
    splineUrl: params.splineUrl?.trim() || '',
    backgroundTheme: params.backgroundTheme ?? 'dark',
    wallpaperUrl: params.wallpaperUrl?.trim() || '',
    cardBackUrl: params.cardBackUrl?.trim() || '',
    emailQrBackgroundUrl: params.emailQrBackgroundUrl?.trim() || '',
    emailContactExchangeUrl: params.emailContactExchangeUrl?.trim() || '',
    emailAfterEventUrl: params.emailAfterEventUrl?.trim() || '',
    organizerMemberId: params.organizerMemberId ?? '',
    foundedYear: params.foundedYear ?? new Date().getFullYear(),
    timeZone: params.timeZone,
    hideCardsFromSearch: params.hideCardsFromSearch,
  };
}

/** Data the members page renders (page-owned copy + server members). */
export type CommunityMembersData = {
  title: string;
  searchPlaceholder: string;
  inviteLink: string;
  statusOptions: { label: string; value: string }[];
  participationOptions: { label: string; value: string }[];
  /** Role filter options; `value: ''` shows every role. */
  roleOptions: { label: string; value: OrganizationMemberRole | '' }[];
  infoItems: { icon: string; title: string; description: string }[];
  members: CommunityMember[];
};

// ── Back office (Thakhin) ───────────────────────────────────────────────────

export const AdminOrganizationRouteParams = z.object({
  organizationId: z.string().trim().min(1),
});

const ORGANIZATION_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CreateOrganizationRequest = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    type: z.enum(['personal', 'community', 'company']),
    slug: z.string().trim().max(200).optional(),
    ownerUserId: z.string().trim().min(1).optional(),
    ownerEmail: z.email('Enter a valid email').trim().toLowerCase().optional(),
  })
  .refine(
    (request) =>
      request.type === 'personal'
        ? !request.ownerEmail
        : request.type === 'community'
          ? !request.ownerUserId
          : // A company's first admin is invited through a card.
            !request.ownerEmail && !request.ownerUserId,
    {
      message:
        'Communities take an owner email, personal spaces an owner user, and companies neither.',
      path: ['ownerEmail'],
    }
  );

export type CreateOrganizationRequest = z.infer<
  typeof CreateOrganizationRequest
>;

/** Thakhin invites an organizer (stored as `admin`) to an existing community. */
export const CreateOrganizerInvitationRequest = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
});

export type CreateOrganizerInvitationRequest = z.infer<
  typeof CreateOrganizerInvitationRequest
>;

/** Thakhin repair: give a community member the community card they lack. */
export const CreateMemberCardRequest = z.object({
  userId: z.string().trim().min(1),
});

export type CreateMemberCardRequest = z.infer<typeof CreateMemberCardRequest>;

const optionalAsset = StoredImageReference.optional();
const optionalRichText = richText.optional();

export const UpdateOrganizationRequest = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Slug is required')
    .max(200)
    .regex(
      ORGANIZATION_SLUG_PATTERN,
      'Slug must be lowercase letters, numbers, and hyphens only (e.g. acme-corp)'
    ),
  description: optionalRichText,
  guidelines: optionalRichText,
  whyJoin: optionalRichText,
  logoUrl: optionalAsset,
  coverImageUrl: optionalAsset,
  brandColor: BrandColor.optional(),
  splineUrl: z
    .union([z.literal(''), z.url({ protocol: /^https$/ }).max(2048)])
    .optional(),
  backgroundTheme: z.enum(BACKGROUND_THEMES).optional(),
  /** Companies only; copied onto every company card. */
  website: WebsiteUrl.optional(),
  wallpaperUrl: optionalAsset,
  cardBackUrl: optionalAsset,
  emailQrBackgroundUrl: optionalAsset,
  emailContactExchangeUrl: optionalAsset,
  emailAfterEventUrl: optionalAsset,
  /** Re-brand every member card with the community design. */
  applyToMemberCards: z.boolean().optional(),
});

export type UpdateOrganizationRequest = z.infer<
  typeof UpdateOrganizationRequest
>;

export type AdminOrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  type: OrganizationType;
  createdAt: string;
  memberCount: number;
  cardCount: number;
  /** Lead capture forms; Thakhin sees counts only, never answers. */
  formCount: number;
  submissionCount: number;
};

export type AdminOrganizationDetail = Omit<
  AdminOrganizationSummary,
  'memberCount' | 'cardCount' | 'formCount' | 'submissionCount'
> & {
  members: {
    id: string;
    role: string;
    userId: string;
    userName: string;
    userEmail: string;
  }[];
  cards: {
    id: string;
    slug: string;
    firstName: string;
    lastName: string | null;
    userId: string | null;
  }[];
  community: CommunitySettings | null;
  company: {
    website: string;
    logoUrl: string;
    brandColor: string;
    coverImageUrl: string;
    splineUrl: string;
    backgroundTheme: BackgroundTheme;
  } | null;
};
