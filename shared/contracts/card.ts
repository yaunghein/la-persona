import { z } from 'zod';
import { AdminPaginationQuery } from '~~/shared/contracts/collection';
import type { SubscriptionStatus } from '~~/shared/utils/subscription';
import {
  BACKGROUND_THEMES,
  type BackgroundTheme,
  type OrganizationType,
} from '~~/shared/utils/constants';
import {
  isObjectStorageUrl,
  objectStorageKey,
} from '~~/shared/utils/object-storage';

export const CardRouteParams = z.object({
  cardSlug: z.string().trim().min(1),
});

/** `signature` is set on an exchange email's link, locked to the holder at the exchange. */
export const CardVcardQuery = z.object({
  signature: z.string().trim().min(1).max(100).optional(),
});

export const CARD_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Web links on a card. Script-capable schemes (`javascript:`, `data:`…) are rejected. */
export const CardLinkUrl = z
  .url({
    protocol: /^(https?|mailto|tel)$/,
    message: 'Enter a valid link (https, email or phone).',
  })
  .max(2048);

export const WebsiteUrl = z
  .union([
    z.literal(''),
    z
      .url({ protocol: /^https?$/, message: 'Enter a valid website link.' })
      .max(2048),
  ])
  .transform((value) => value || null);

export const CardSocialLink = z.object({
  label: z.string().trim().min(1, 'Label is required').max(60),
  value: CardLinkUrl,
});

export type CardSocialLink = z.infer<typeof CardSocialLink>;

/** An uploaded object key (`organizations/…/x.webp`) or a URL in our own bucket. */
export const StoredImageReference = z
  .string()
  .trim()
  .max(1024)
  .refine(
    (value) =>
      value === '' ||
      isObjectStorageUrl(value) ||
      /^[\w-]+(\/[\w.-]+)+$/.test(value),
    'Upload the image again.'
  )
  .transform((value) => objectStorageKey(value) || null);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullish();

/** `members` cards open only for signed-in LA PERSONA users. */
const CARD_VISIBILITIES = ['public', 'members'] as const;

export const CardVisibility = z.enum(CARD_VISIBILITIES);

export type CardVisibility = z.infer<typeof CardVisibility>;

/**
 * Fields a card holder may change. Ownership, organization and design assets
 * (Spline scene, wallpaper, card back) are managed by La Persona and cannot be
 * set through this request.
 */
export const UpdateCardRequest = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required').max(80),
    lastName: optionalText(80),
    position: z.string().trim().min(1, 'Position is required').max(200),
    company: optionalText(200),
    phone: optionalText(40),
    phoneCountryCode: optionalText(4),
    email: z
      .union([z.literal(''), z.email('Enter a valid email').max(254)])
      .transform((value) => value || null)
      .nullish(),
    website: WebsiteUrl.nullish(),
    avatarUrl: StoredImageReference.nullish(),
    socials: z.array(CardSocialLink).max(30),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Please enter a card URL slug.')
      .max(80)
      .regex(
        CARD_SLUG_PATTERN,
        'Card URL slugs can only include lowercase letters, numbers, and hyphens.'
      ),
    visibility: CardVisibility,
    hideFromSearch: z.boolean(),
    departmentId: z.string().trim().min(1).nullable(),
  })
  .partial();

export type UpdateCardRequest = z.infer<typeof UpdateCardRequest>;

export type CardSubscriptionSummary = {
  status: SubscriptionStatus;
  planCode: string | null;
  planName: string | null;
  isTrial: boolean;
};

/** A card as its holder and organization managers see it. */
export type CardDetail = {
  id: string;
  slug: string;
  firstName: string;
  lastName: string | null;
  position: string;
  company: string | null;
  phone: string | null;
  phoneCountryCode: string | null;
  email: string | null;
  website: string | null;
  avatarUrl: string | null;
  socials: CardSocialLink[];
  splineUrl: string | null;
  backgroundTheme: BackgroundTheme;
  wallpaperUrl: string | null;
  cardBackUrl: string | null;
  visibility: CardVisibility;
  hideFromSearch: boolean;
  organizationId: string;
  departmentId: string | null;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  organization: {
    name: string;
    slug: string;
    type: OrganizationType;
    hideCardsFromSearch: boolean;
  };
  subscription: CardSubscriptionSummary | null;
};

/** What anyone with the card link sees: no internal ids, no ownership data. */
export type PublicCard = Pick<
  CardDetail,
  | 'slug'
  | 'firstName'
  | 'lastName'
  | 'position'
  | 'company'
  | 'phone'
  | 'phoneCountryCode'
  | 'email'
  | 'website'
  | 'avatarUrl'
  | 'socials'
  | 'splineUrl'
  | 'backgroundTheme'
  | 'wallpaperUrl'
  | 'cardBackUrl'
> & {
  /** Whether the card holder has a La Persona account (enables Seamless Exchange). */
  isClaimed: boolean;
  joinedAt: string;
  /** Shown to explain a paused card ("Your trial has wrapped up"). */
  plan: {
    code: string | null;
    isTrial: boolean;
    status: SubscriptionStatus;
  } | null;
  /**
   * Someone paid for the current term. Every other card (trial, free month,
   * complimentary plan, lapsed) shows "Powered by LA PERSONA".
   */
  hasPaidPeriod: boolean;
  /** The holder or the organization asked search engines not to index the card. */
  isHiddenFromSearch: boolean;
  /**
   * The subscription ended: the card stays visible, but analytics
   * and contact exchanges are paused until it is extended.
   */
  isPaused: boolean;
};

/**
 * Shown instead of the card. `paused`: a company card with no holder yet.
 * `retired`: the holder left the company.
 */
export type UnavailablePublicCard = {
  availability: 'paused' | 'retired';
  organizationType: OrganizationType;
  /** Set for company cards. */
  companyName: string | null;
};

/** Contact details printed on a requested card. */
export const RequestedCardDetails = z.object({
  name: z.string().trim().min(1, 'Name is required').max(160),
  position: optionalText(200),
  company: optionalText(200),
  phone: optionalText(40),
  phoneCountryCode: optionalText(4),
  email: z
    .union([z.literal(''), z.email('Enter a valid email').max(254)])
    .nullish()
    .transform((value) => value || null),
  website: WebsiteUrl.nullish(),
  socials: z.array(CardSocialLink).max(30).default([]),
});

export type RequestedCardDetails = z.infer<typeof RequestedCardDetails>;

const receiptUrl = StoredImageReference.pipe(
  z.string({ message: 'Please upload a payment receipt.' })
);

/**
 * Buy a new card. `new_design` gets a custom design on the premium plan;
 * `existing_design` reuses one of the organization's card designs and plan.
 */
export const CreateCardRequestRequest = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('new_design'),
    card: RequestedCardDetails,
    receiptUrl,
  }),
  z.object({
    type: z.literal('existing_design'),
    sourceCardId: z
      .string()
      .trim()
      .min(1, 'Please choose an existing card design.'),
    card: RequestedCardDetails,
    receiptUrl,
  }),
]);

export type CreateCardRequestRequest = z.infer<typeof CreateCardRequestRequest>;

export type CardRequestReceipt = {
  requestId: string;
  paymentId: string;
  cardSlug: string;
  planCode: string;
};

export const CardRequestRouteParams = z.object({
  cardRequestId: z.string().trim().min(1),
});

export const CARD_REQUEST_STATUSES = [
  'pending',
  'approved',
  'declined',
] as const;

export const ListCardRequestsQuery = AdminPaginationQuery.extend({
  status: z.enum(CARD_REQUEST_STATUSES).optional(),
});

export type ListCardRequestsQuery = z.infer<typeof ListCardRequestsQuery>;

/** Thakhin decides a pending card request (and its linked payment). */
export const ReviewCardRequestRequest = z.object({
  status: z.enum(['approved', 'declined']),
});

export type ReviewCardRequestRequest = z.infer<typeof ReviewCardRequestRequest>;

export type CardRequestForReview = {
  id: string;
  type: 'new_design' | 'existing_design';
  status: string;
  paymentReceiptUrl: string;
  cardData: {
    name?: string;
    position?: string;
    company?: string;
    phone?: string;
    phoneCountryCode?: string;
    email?: string;
    website?: string;
    socials?: CardSocialLink[];
    sourceCardId?: string;
  };
  requesterName: string | null;
  requesterEmail: string | null;
  createdAt: string;
  updatedAt: string;
  paymentId: string | null;
  paymentStatus: string | null;
};

export const CardUpdateRequestRouteParams = z.object({
  cardUpdateRequestId: z.string().trim().min(1),
});

export const ListCardUpdateRequestsQuery = AdminPaginationQuery.extend({
  status: z.enum(CARD_REQUEST_STATUSES).optional(),
});

export type ListCardUpdateRequestsQuery = z.infer<
  typeof ListCardUpdateRequestsQuery
>;

export type CardUpdateRequestForReview = {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
  requested: {
    firstName: string | null;
    lastName: string | null;
    position: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
  };
  card: {
    id: string;
    slug: string;
    firstName: string;
    lastName: string | null;
    position: string;
    phone: string | null;
    email: string | null;
    website: string | null;
  };
  requesterName: string;
  requesterEmail: string;
};

// ── Back office (Thakhin) ───────────────────────────────────────────────────

export const AdminCardRouteParams = z.object({
  cardId: z.string().trim().min(1),
});

export const DeleteAdminCardQuery = z.object({
  /** `true`: also delete the holder's account. */
  withUser: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
});

export const ListAdminCardsQuery = z.object({
  /** `false`: cards not yet linked to an account (onboarding candidates). */
  claimed: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

const optionalHttpsUrl = z
  .union([z.literal(''), z.url({ protocol: /^https?$/ }).max(2048)])
  .nullish()
  .transform((value) => (value === undefined ? undefined : value || null));

/** S3 object key (path), not a URL. */
const optionalObjectKey = (label: string) =>
  z
    .string()
    .trim()
    .max(1024)
    .refine((value) => !/^[a-z][a-z\d+.-]*:/i.test(value), {
      message: `${label} must be an S3 object key (path), not a URL`,
    })
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

const adminCardFields = {
  lastName: optionalText(80),
  company: optionalText(200),
  phone: optionalText(40),
  phoneCountryCode: optionalText(4),
  email: z
    .union([z.literal(''), z.email().max(254)])
    .nullish()
    .transform((value) => value || null),
  website: WebsiteUrl.nullish(),
  splineUrl: optionalHttpsUrl,
  backgroundTheme: z.enum(BACKGROUND_THEMES).optional(),
  avatarUrl: optionalHttpsUrl,
  wallpaperUrl: optionalObjectKey('Wallpaper'),
  cardBackUrl: optionalObjectKey('Card back'),
};

/** Thakhin creates an unclaimed card (defaults to the placeholder organization). */
export const CreateAdminCardRequest = z.object({
  organizationId: z.string().trim().min(1).optional(),
  firstName: z.string().trim().max(80).nullish(),
  position: z.string().trim().max(200).nullish(),
  ...adminCardFields,
});

export type CreateAdminCardRequest = z.infer<typeof CreateAdminCardRequest>;

export const UpdateAdminCardRequest = z
  .object({
    organizationId: z.string().trim().min(1),
    firstName: z.string().trim().min(1).max(80),
    position: z.string().trim().min(1).max(200),
    ...adminCardFields,
  })
  .partial();

export type UpdateAdminCardRequest = z.infer<typeof UpdateAdminCardRequest>;

export type AdminCardSummary = {
  id: string;
  slug: string;
  firstName: string;
  lastName: string | null;
  position: string;
  company: string | null;
  phone: string | null;
  phoneCountryCode: string | null;
  email: string | null;
  website: string | null;
  splineUrl: string | null;
  backgroundTheme: BackgroundTheme;
  avatarUrl: string | null;
  wallpaperUrl: string | null;
  cardBackUrl: string | null;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  organizationType: OrganizationType | null;
  userId: string | null;
  linkedUserEmail: string | null;
  socials: CardSocialLink[];
  /** Contact exchanges collected on this card, across every holder. */
  connectionCount: number;
  createdAt: string;
  updatedAt: string;
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionPlanCode: string | null;
  subscriptionStartAt: string | null;
  subscriptionEndAt: string | null;
  /** Paid when the current period came from an approved payment above 0. */
  subscriptionBilling: 'paid' | 'free' | null;
};

export type AdminCardDetail = AdminCardSummary & {
  pendingInvitation: { id: string; email: string; expiresAt: string } | null;
};
