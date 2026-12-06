import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import type {
  CardAnalyticsSummary,
  CommunityInsightsData,
} from '~~/shared/contracts/analytics';
import type { CompanyInsights } from '~~/shared/contracts/company';
import type { AnalyticsPeriod } from '~~/shared/utils/analytics-period';
import { timezoneOffsetQuery } from '~~/shared/utils/datetime';

/** One organization's cards, or every card the user holds (`workspace`). */
export type AnalyticsScope = { organizationSlug: string } | { workspace: true };

export const analyticsQueryKeys = {
  all: ['analytics'] as const,
  cards: (
    scope: AnalyticsScope,
    period: AnalyticsPeriod,
    cardId: string | null
  ) => [...analyticsQueryKeys.all, 'cards', scope, period, cardId] as const,
  community: (organizationSlug: string, period: AnalyticsPeriod) =>
    [...analyticsQueryKeys.all, 'community', organizationSlug, period] as const,
  company: (
    organizationSlug: string,
    period: AnalyticsPeriod,
    departmentId: string | null
  ) =>
    [
      ...analyticsQueryKeys.all,
      'company',
      organizationSlug,
      period,
      departmentId,
    ] as const,
};

export function useCardAnalyticsQuery(
  params: MaybeRefOrGetter<{
    scope: AnalyticsScope | null;
    period: AnalyticsPeriod;
    cardId: string | null;
  }>
) {
  return useQuery({
    queryKey: computed(() => {
      const { scope, period, cardId } = toValue(params);
      return analyticsQueryKeys.cards(
        scope ?? { workspace: true },
        period,
        cardId
      );
    }),
    queryFn: () => {
      const { scope, period, cardId } = toValue(params);
      const url =
        scope && 'organizationSlug' in scope
          ? `/api/organizations/${scope.organizationSlug}/analytics`
          : '/api/me/analytics';
      return $fetch<CardAnalyticsSummary>(url, {
        query: {
          period,
          ...(cardId ? { cardId } : {}),
          ...timezoneOffsetQuery(),
        },
      });
    },
    enabled: () => !!toValue(params).scope,
    placeholderData: keepPreviousData,
  });
}

export function useCommunityInsightsQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  period: MaybeRefOrGetter<AnalyticsPeriod>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {}
) {
  return useQuery({
    queryKey: computed(() =>
      analyticsQueryKeys.community(toValue(organizationSlug), toValue(period))
    ),
    queryFn: () =>
      $fetch<CommunityInsightsData>(
        `/api/organizations/${toValue(organizationSlug)}/insights`,
        { query: { period: toValue(period), ...timezoneOffsetQuery() } }
      ),
    enabled: () =>
      !!toValue(organizationSlug) && toValue(options.enabled ?? true),
  });
}

export function useCompanyInsightsQuery(
  params: MaybeRefOrGetter<{
    organizationSlug: string;
    period: AnalyticsPeriod;
    departmentId: string | null;
  }>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {}
) {
  return useQuery({
    queryKey: computed(() => {
      const { organizationSlug, period, departmentId } = toValue(params);
      return analyticsQueryKeys.company(organizationSlug, period, departmentId);
    }),
    queryFn: () => {
      const { organizationSlug, period, departmentId } = toValue(params);
      return $fetch<CompanyInsights>(
        `/api/organizations/${organizationSlug}/company-insights` as string,
        {
          query: {
            period,
            ...(departmentId ? { departmentId } : {}),
            ...timezoneOffsetQuery(),
          },
        }
      );
    },
    // Views and contacts keep coming in, so each visit refetches behind the cached numbers.
    staleTime: 0,
    enabled: () =>
      !!toValue(params).organizationSlug && toValue(options.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}
