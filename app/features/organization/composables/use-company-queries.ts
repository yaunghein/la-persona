import { useQuery } from '@tanstack/vue-query';
import type { Collection } from '~~/shared/contracts/collection';
import type {
  CompanyCard,
  CompanySettings,
  Department,
} from '~~/shared/contracts/company';
import { organizationQueryKeys } from '~/features/organization/composables/use-user-organizations';

type QueryOptions = { enabled?: MaybeRefOrGetter<boolean> };

/**
 * Cards change from other screens (card edits, payments, contacts collected),
 * so every visit refetches in the background while the cached list shows.
 */
export function useCompanyCardsQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  options: QueryOptions = {}
) {
  return useQuery({
    queryKey: computed(() =>
      organizationQueryKeys.companyCards(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<Collection<CompanyCard>>(
        `/api/organizations/${toValue(organizationSlug)}/company-cards` as string
      ),
    select: (collection) => collection.items,
    staleTime: 0,
    enabled: () =>
      !!toValue(organizationSlug) && toValue(options.enabled ?? true),
  });
}

export function useDepartmentsQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  options: QueryOptions = {}
) {
  return useQuery({
    queryKey: computed(() =>
      organizationQueryKeys.departments(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<Collection<Department>>(
        `/api/organizations/${toValue(organizationSlug)}/departments` as string
      ),
    select: (collection) => collection.items,
    enabled: () =>
      !!toValue(organizationSlug) && toValue(options.enabled ?? true),
  });
}

export function useCompanySettingsQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  options: QueryOptions = {}
) {
  return useQuery({
    queryKey: computed(() =>
      organizationQueryKeys.companySettings(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<CompanySettings>(
        `/api/organizations/${toValue(organizationSlug)}/company-settings` as string
      ),
    enabled: () =>
      !!toValue(organizationSlug) && toValue(options.enabled ?? true),
  });
}
