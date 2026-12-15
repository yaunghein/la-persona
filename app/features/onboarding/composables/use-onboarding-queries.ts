import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { OnboardingInvitationPreview } from '~~/shared/contracts/onboarding';

export const onboardingQueryKeys = {
  all: ['onboarding'] as const,
  invitation: (invitationId: string) =>
    [...onboardingQueryKeys.all, 'invitation', invitationId] as const,
};

const invitationUrl = (invitationId: string) =>
  `/api/onboarding-invitations/${invitationId}` as string;

export function useOnboardingInvitationQuery(
  invitationId: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() =>
      onboardingQueryKeys.invitation(toValue(invitationId))
    ),
    queryFn: () =>
      $fetch<OnboardingInvitationPreview>(invitationUrl(toValue(invitationId))),
    enabled: () => !!toValue(invitationId),
  });
}

export function useAcceptOnboardingInvitationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) =>
      $fetch<{
        organizationSlug: string;
        cardSlug: string;
        needsSetup: boolean;
      }>(invitationUrl(invitationId), {
        method: 'PATCH',
        body: { status: 'accepted' },
      }),
    // The new workspace and its card show up in the user's lists.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: cardQueryKeys.all }),
      ]),
  });
}
