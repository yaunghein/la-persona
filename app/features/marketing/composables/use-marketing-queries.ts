import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { AnnouncementOptOut } from '~~/shared/contracts/marketing';

export const marketingQueryKeys = {
  all: ['marketing'] as const,
  announcementOptOut: (token: string) =>
    [...marketingQueryKeys.all, 'announcement-opt-out', token] as const,
};

const optOutUrl = (token: string): string =>
  `/api/public/announcement-opt-outs/${encodeURIComponent(token)}`;

export function useAnnouncementOptOutQuery(token: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() =>
      marketingQueryKeys.announcementOptOut(toValue(token))
    ),
    queryFn: () => $fetch<AnnouncementOptOut>(optOutUrl(toValue(token))),
    enabled: () => !!toValue(token),
    retry: false,
  });
}

export function useSetAnnouncementOptOutMutation(
  token: MaybeRefOrGetter<string>
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (optedOut: boolean) =>
      $fetch<null>(optOutUrl(toValue(token)), {
        method: optedOut ? 'POST' : 'DELETE',
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: marketingQueryKeys.announcementOptOut(toValue(token)),
      }),
  });
}
