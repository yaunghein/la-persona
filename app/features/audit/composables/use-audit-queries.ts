import { useQuery } from '@tanstack/vue-query';
import type { AuditEventSummary } from '~~/shared/contracts/audit';
import type { Page } from '~~/shared/contracts/collection';

export const AUDIT_EVENTS_PAGE_SIZE = 25;

export const auditQueryKeys = {
  all: ['audit'] as const,
  events: (organizationSlug: string, page: number) =>
    [...auditQueryKeys.all, 'events', organizationSlug, page] as const,
};

export function useAuditEventsQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number>
) {
  return useQuery({
    queryKey: computed(() =>
      auditQueryKeys.events(toValue(organizationSlug), toValue(page))
    ),
    queryFn: () =>
      $fetch<Page<AuditEventSummary>>(
        `/api/organizations/${toValue(organizationSlug)}/audit-events` as string,
        {
          query: {
            limit: AUDIT_EVENTS_PAGE_SIZE,
            offset: (toValue(page) - 1) * AUDIT_EVENTS_PAGE_SIZE,
          },
        }
      ),
    placeholderData: (previous) => previous,
    enabled: () => !!toValue(organizationSlug),
  });
}
