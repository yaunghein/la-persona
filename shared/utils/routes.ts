import { env } from '~~/env';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import { getSafeInternalPath } from '~~/shared/utils/safe-redirect';
const PLATFORM_ROOT = '/platform';
const THAKHIN_ROOT = '/thakhin';
const INVITE_ROOT = '/invite';

export const ROUTES = {
  HOME: '/',
  SIGN_IN: '/sign-in',
  UNSUBSCRIBE: (token: string) => `/unsubscribe/${token}`,
  EVENTS: {
    PUBLIC: (eventId: string) => `/events/${eventId}`,
    PUBLIC_MINGALARBAR: (eventId: string) =>
      `/events/${eventId}?onboarding=mingalarbar`,
    WALK_IN: (eventId: string) => `/events/${eventId}/walk-in`,
    WALK_IN_MINGALARBAR: (eventId: string) =>
      `/events/${eventId}/walk-in?onboarding=mingalarbar`,
    PLATFORM_LIST: (orgSlug: string) => `${PLATFORM_ROOT}/${orgSlug}/events`,
    PLATFORM_LIST_EVENT: (orgSlug: string, eventId: string) =>
      `${PLATFORM_ROOT}/${orgSlug}/events?event=${encodeURIComponent(eventId)}`,
    PLATFORM: (orgSlug: string, eventId: string) =>
      `${PLATFORM_ROOT}/${orgSlug}/events/${eventId}`,
  },
  COMMUNITY: {
    PUBLIC: (orgSlug: string) => `/community/${orgSlug}`,
  },
  FORMS: {
    PUBLIC: (sourceId: string) => `/f/${sourceId}`,
    PLATFORM_LIST: (orgSlug: string) => `${PLATFORM_ROOT}/${orgSlug}/forms`,
    PLATFORM: (orgSlug: string, formId: string) =>
      `${PLATFORM_ROOT}/${orgSlug}/forms/${formId}`,
  },
  OPPORTUNITIES: {
    PLATFORM_LIST: (orgSlug: string) =>
      `${PLATFORM_ROOT}/${orgSlug}/opportunities`,
    PLATFORM: (orgSlug: string, opportunityId: string) =>
      `${PLATFORM_ROOT}/${orgSlug}/opportunities/${opportunityId}`,
  },
  COMMUNITY_SETUP: {
    BOOTSTRAP: (orgSlug: string, eventId: string) =>
      `${PLATFORM_ROOT}/${orgSlug}/community-setup/${eventId}`,
    CARD: (
      orgSlug: string,
      cardSlug: string,
      params?: { step?: string; eventId?: string; intent?: string }
    ) => {
      const path = `${PLATFORM_ROOT}/${orgSlug}/cards/${cardSlug}/community-setup`;
      const query = new URLSearchParams();
      if (params?.step) query.set('step', params.step);
      if (params?.eventId) query.set('eventId', params.eventId);
      if (params?.intent) query.set('intent', params.intent);
      const qs = query.toString();
      return qs ? `${path}?${qs}` : path;
    },
  },
  INVITE: {
    ROOT: INVITE_ROOT,
    CARD: (token: string) => `${INVITE_ROOT}/card/${token}`,
    COMMUNITY_ACCEPT: (token: string) =>
      `${INVITE_ROOT}/community/accept/${token}`,
    COMMUNITY_JOIN: (token: string) => `${INVITE_ROOT}/community/join/${token}`,
  },
  PLATFORM: {
    ROOT: PLATFORM_ROOT,
    CARDS: `${PLATFORM_ROOT}/cards`,
    CONTACTS: `${PLATFORM_ROOT}/contacts`,
    EMAIL_PREFERENCES: `${PLATFORM_ROOT}/email-preferences`,
  },
  THAKHIN: {
    ROOT: THAKHIN_ROOT,
    REQUESTS: `${THAKHIN_ROOT}/requests`,
    PAYMENTS: `${THAKHIN_ROOT}/payments`,
    ORGANIZATIONS: `${THAKHIN_ROOT}/organizations`,
    USERS: `${THAKHIN_ROOT}/users`,
    ACTIVITY: `${THAKHIN_ROOT}/activity`,
    CARDS: `${THAKHIN_ROOT}/cards`,
    INVITATIONS: `${THAKHIN_ROOT}/invitations`,
    OPPORTUNITIES: `${THAKHIN_ROOT}/opportunities`,
    INBOX: `${THAKHIN_ROOT}/inbox`,
    FAQS: `${THAKHIN_ROOT}/faqs`,
  },
  API: '/api',
} as const;

/** Cards list for the personal workspace, or the first workspace they belong to. */
export function workspaceCardsPath(
  organizations: readonly { type: string; slug: string }[]
) {
  const workspace =
    organizations.find((org) => org.type === ORGANIZATION_TYPES.PERSONAL) ||
    organizations[0];
  return workspace
    ? `${ROUTES.PLATFORM.ROOT}/${workspace.slug}/cards`
    : ROUTES.PLATFORM.ROOT;
}

/** Community join links stay public so signed-out visitors and link previews see the community. */
export function isProtectedInvitePath(path: string) {
  return /^\/invite\/(?:card|community\/accept)\/[^/]+\/?$/.test(path);
}

export function parseInvitePath(path: string) {
  const match = path.match(
    /^\/invite\/(card|community\/accept)\/([^/?#]+)\/?(?:[?#]|$)/
  );
  if (!match) return null;
  return {
    kind: match[1] === 'card' ? ('card' as const) : ('community' as const),
    id: match[2]!,
  };
}

export function parsePlatformEventDetailPath(path: string) {
  const match = path.match(/^\/platform\/([^/]+)\/events\/([^/]+)\/?$/);
  if (!match) return null;
  return { orgSlug: match[1]!, eventId: match[2]! };
}

export function isCommunitySetupBootstrapPath(path: string) {
  return /^\/platform\/[^/?#]+\/community-setup\/[^/?#]+\/?(?:[?#]|$)/.test(
    path
  );
}

export function publicEventAbsoluteUrl(eventId: string) {
  return `${env.BASE_URL.replace(/\/$/, '')}${ROUTES.EVENTS.PUBLIC(eventId)}`;
}

export function publicWalkInAbsoluteUrl(eventId: string) {
  return `${env.BASE_URL.replace(/\/$/, '')}${ROUTES.EVENTS.WALK_IN(eventId)}`;
}

export function publicFormAbsoluteUrl(sourceId: string) {
  return `${env.BASE_URL.replace(/\/$/, '')}${ROUTES.FORMS.PUBLIC(sourceId)}`;
}

export function opportunityAbsoluteUrl(orgSlug: string, opportunityId: string) {
  return `${env.BASE_URL.replace(/\/$/, '')}${ROUTES.OPPORTUNITIES.PLATFORM(orgSlug, opportunityId)}`;
}

export function communityCardPath(cardSlug: string) {
  return `/c/${cardSlug}`;
}

/** Signed-in visits to the marketing home and sign-in page go to the workspace. */
export function signedInGuestRedirect(path: string, redirectTo?: unknown) {
  const pathname = (path.split('?')[0] || '/').replace(/\/+$/, '') || '/';
  if (pathname !== ROUTES.HOME && pathname !== ROUTES.SIGN_IN) return null;

  const safe = getSafeInternalPath(redirectTo);
  if (safe && safe !== ROUTES.HOME && !safe.startsWith(ROUTES.SIGN_IN)) {
    return `${ROUTES.PLATFORM.ROOT}?redirectTo=${encodeURIComponent(safe)}`;
  }
  return ROUTES.PLATFORM.ROOT;
}
