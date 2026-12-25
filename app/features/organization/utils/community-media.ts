const COMMUNITY_LOGO_PLACEHOLDER = '/images/community-placeholder.jpg';
const COMMUNITY_COVER_PLACEHOLDER = '/images/community-cover-placeholder.jpg';

/** Null when unset, so `UiAvatar` shows the community's initials. */
export function communityLogoSrc(url: string | null | undefined) {
  const value = resolveObjectStorageUrl(url);
  if (!value || value === COMMUNITY_LOGO_PLACEHOLDER) return null;
  return value;
}

export function communityCoverSrc(url: string | null | undefined) {
  const value = resolveObjectStorageUrl(url);
  if (!value || value === COMMUNITY_COVER_PLACEHOLDER) return null;
  return value;
}

export const INVITATION_COVER_FALLBACK = '/images/reveal-image.webp';

/** Undefined when unset, so the invitation screen shows its icon instead. */
export function invitationCoverSrc(url: string | null | undefined) {
  return communityCoverSrc(url) || undefined;
}

export function invitationLogoSrc(url: string | null | undefined) {
  const value = resolveObjectStorageUrl(url);
  if (!value || value === COMMUNITY_LOGO_PLACEHOLDER) return undefined;
  return value;
}

export function communityInviteMeta(params: {
  memberCount: number;
  eventCount: number;
  foundedYear: number;
}) {
  const memberLabel = params.memberCount === 1 ? 'Person' : 'People';
  return [
    `${params.memberCount.toLocaleString()} ${memberLabel}`,
    `${params.eventCount.toLocaleString()} ${params.eventCount === 1 ? 'Event' : 'Events'}`,
    `Founded in ${params.foundedYear}`,
  ];
}
