export const COMMUNITY_SETUP_STEPS = ['create-card'] as const;

export type CommunitySetupStep = (typeof COMMUNITY_SETUP_STEPS)[number];

export type RegistrationIntent = 'public' | 'walk_in';

export function isCommunityCardComplete(card: {
  firstName?: string | null;
  position?: string | null;
  phone?: string | null;
  email?: string | null;
}) {
  return Boolean(
    String(card.firstName || '').trim() &&
    String(card.position || '').trim() &&
    String(card.phone || '').trim() &&
    String(card.email || '').trim()
  );
}

export function resolveCommunitySetupStep(input: {
  cardComplete: boolean;
}): CommunitySetupStep | null {
  return input.cardComplete ? null : 'create-card';
}
