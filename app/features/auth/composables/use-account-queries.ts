import { useMutation, useQuery } from '@tanstack/vue-query';
import type { OwnAccount } from '~~/shared/contracts/account';

export const accountQueryKeys = {
  all: ['account'] as const,
  own: () => [...accountQueryKeys.all, 'own'] as const,
};

export function useOwnAccountQuery() {
  return useQuery({
    queryKey: accountQueryKeys.own(),
    queryFn: () => $fetch<OwnAccount>('/api/me' as string),
  });
}

export function useDeleteOwnAccountMutation() {
  return useMutation({
    mutationFn: (confirmEmail: string) =>
      $fetch('/api/me' as string, {
        method: 'DELETE',
        body: { confirmEmail },
      }),
  });
}
