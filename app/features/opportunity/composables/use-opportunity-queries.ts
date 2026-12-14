import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { Collection, Page } from '~~/shared/contracts/collection';
import type { AddToGoogleCalendarResult } from '~~/shared/contracts/event';
import type {
  FormFileLink,
  FormUploadTicket,
  CreateFormUploadRequest,
} from '~~/shared/contracts/form';
import type {
  AdminOpportunityRow,
  ApplicationStatus,
  ApplyToOpportunityRequest,
  CommunityEmailPreference,
  CreateOpportunityRequest,
  MyApplication,
  MyApplicationSummary,
  OpportunityApplicationRow,
  OpportunityApplicationsPage,
  OpportunityDetail,
  OpportunityEmailOptOut,
  OpportunityOrganizer,
  OpportunityStats,
  OpportunitySummary,
  UpdateApplicationStatusRequest,
  UpdateOpportunityRequest,
} from '~~/shared/contracts/opportunity';
import { timezoneOffsetQuery } from '~~/shared/utils/datetime';

export const opportunityQueryKeys = {
  all: ['opportunities'] as const,
  list: (organizationSlug: string) =>
    [...opportunityQueryKeys.all, 'list', organizationSlug] as const,
  detail: (opportunityId: string) =>
    [...opportunityQueryKeys.all, 'detail', opportunityId] as const,
  organizers: (organizationSlug: string) =>
    [...opportunityQueryKeys.all, 'organizers', organizationSlug] as const,
  applications: (
    opportunityId: string,
    status: ApplicationStatus | '',
    page: number
  ) =>
    [
      ...opportunityQueryKeys.all,
      'applications',
      opportunityId,
      status,
      page,
    ] as const,
  application: (applicationId: string) =>
    [...opportunityQueryKeys.all, 'application', applicationId] as const,
  stats: (opportunityId: string) =>
    [...opportunityQueryKeys.all, 'stats', opportunityId] as const,
  mine: () => [...opportunityQueryKeys.all, 'mine'] as const,
  admin: (page: number) =>
    [...opportunityQueryKeys.all, 'admin', page] as const,
  emailPreferences: () =>
    [...opportunityQueryKeys.all, 'email-preferences'] as const,
  emailOptOut: (token: string) =>
    [...opportunityQueryKeys.all, 'email-opt-out', token] as const,
};

const opportunityUrl = (opportunityId: string, path = ''): string =>
  `/api/opportunities/${opportunityId}${path ? `/${path}` : ''}`;

export function useOrganizationOpportunitiesQuery(
  organizationSlug: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() =>
      opportunityQueryKeys.list(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<Collection<OpportunitySummary>>(
        `/api/organizations/${toValue(organizationSlug)}/opportunities` as string
      ),
    select: (collection) => collection.items,
    enabled: () => !!toValue(organizationSlug),
  });
}

export function useOpportunityQuery(opportunityId: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() =>
      opportunityQueryKeys.detail(toValue(opportunityId))
    ),
    queryFn: () =>
      $fetch<OpportunityDetail>(opportunityUrl(toValue(opportunityId))),
    enabled: () => !!toValue(opportunityId),
  });
}

export function useOrganizersQuery(
  organizationSlug: MaybeRefOrGetter<string>,
  options?: { enabled?: MaybeRefOrGetter<boolean> }
) {
  return useQuery({
    queryKey: computed(() =>
      opportunityQueryKeys.organizers(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<Collection<OpportunityOrganizer>>(
        `/api/organizations/${toValue(organizationSlug)}/organizers` as string
      ),
    select: (collection) => collection.items,
    enabled: () =>
      !!toValue(organizationSlug) && (toValue(options?.enabled) ?? true),
  });
}

export const OPPORTUNITY_APPLICATIONS_PAGE_SIZE = 25;

export function useOpportunityApplicationQuery(
  applicationId: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() =>
      opportunityQueryKeys.application(toValue(applicationId))
    ),
    queryFn: () =>
      $fetch<OpportunityApplicationRow>(
        `/api/opportunity-applications/${toValue(applicationId)}` as string
      ),
    enabled: computed(() => !!toValue(applicationId)),
  });
}

export function useOpportunityApplicationsQuery(
  opportunityId: MaybeRefOrGetter<string>,
  status: MaybeRefOrGetter<ApplicationStatus | ''>,
  page: MaybeRefOrGetter<number>,
  options?: { enabled?: MaybeRefOrGetter<boolean> }
) {
  return useQuery({
    queryKey: computed(() =>
      opportunityQueryKeys.applications(
        toValue(opportunityId),
        toValue(status),
        toValue(page)
      )
    ),
    queryFn: () =>
      $fetch<OpportunityApplicationsPage>(
        opportunityUrl(toValue(opportunityId), 'applications'),
        {
          query: {
            status: toValue(status) || undefined,
            limit: OPPORTUNITY_APPLICATIONS_PAGE_SIZE,
            offset: (toValue(page) - 1) * OPPORTUNITY_APPLICATIONS_PAGE_SIZE,
          },
        }
      ),
    placeholderData: (previous) => previous,
    enabled: () =>
      !!toValue(opportunityId) && (toValue(options?.enabled) ?? true),
  });
}

export function useOpportunityStatsQuery(
  opportunityId: MaybeRefOrGetter<string>,
  options?: { enabled?: MaybeRefOrGetter<boolean> }
) {
  return useQuery({
    queryKey: computed(() =>
      opportunityQueryKeys.stats(toValue(opportunityId))
    ),
    queryFn: () =>
      $fetch<OpportunityStats>(
        opportunityUrl(toValue(opportunityId), 'stats'),
        {
          query: timezoneOffsetQuery(),
        }
      ),
    enabled: () =>
      !!toValue(opportunityId) && (toValue(options?.enabled) ?? true),
  });
}

export function useMyApplicationsQuery(options?: {
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return useQuery({
    queryKey: opportunityQueryKeys.mine(),
    queryFn: () =>
      $fetch<Collection<MyApplicationSummary>>(
        '/api/me/opportunity-applications'
      ),
    select: (collection) => collection.items,
    enabled: () => toValue(options?.enabled) ?? true,
  });
}

export function useAdminOpportunitiesQuery(
  page: MaybeRefOrGetter<number>,
  limit: number
) {
  return useQuery({
    queryKey: computed(() => opportunityQueryKeys.admin(toValue(page))),
    queryFn: () =>
      $fetch<Page<AdminOpportunityRow>>('/api/admin/opportunities', {
        query: { limit, offset: (toValue(page) - 1) * limit },
      }),
    placeholderData: (previous) => previous,
  });
}

export function downloadOpportunityApplicationsCsv(
  opportunityId: string
): Promise<Blob> {
  return $fetch<Blob>(opportunityUrl(opportunityId, 'applications'), {
    headers: { Accept: 'text/csv' },
    responseType: 'blob',
  });
}

export function fetchApplicationFileLink(
  applicationId: string,
  fieldId: string
) {
  return $fetch<FormFileLink>(
    `/api/opportunity-applications/${applicationId}/files/${fieldId}` as string
  );
}

export function createApplicationUploadTicket(
  opportunityId: string,
  request: CreateFormUploadRequest
) {
  return $fetch<FormUploadTicket>(opportunityUrl(opportunityId, 'uploads'), {
    method: 'POST',
    body: request,
  });
}

/** Counted once per page visit; failures don't matter to the member. */
export function recordOpportunityView(opportunityId: string) {
  return $fetch(opportunityUrl(opportunityId, 'views'), {
    method: 'POST',
  }).catch(() => {});
}

export function addInterviewToGoogleCalendar(applicationId: string) {
  return $fetch<AddToGoogleCalendarResult>(
    `/api/opportunity-applications/${applicationId}/calendar-entries` as string,
    { method: 'POST' }
  );
}

function useInvalidateOpportunities() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: opportunityQueryKeys.all });
}

export function useCreateOpportunityMutation(
  organizationSlug: MaybeRefOrGetter<string>
) {
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: (request: CreateOpportunityRequest) =>
      $fetch<OpportunityDetail>(
        `/api/organizations/${toValue(organizationSlug)}/opportunities` as string,
        { method: 'POST', body: request }
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateOpportunityMutation(
  opportunityId: MaybeRefOrGetter<string>
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: (request: UpdateOpportunityRequest) =>
      $fetch<OpportunityDetail>(opportunityUrl(toValue(opportunityId)), {
        method: 'PATCH',
        body: request,
      }),
    onSuccess: (opportunity) => {
      queryClient.setQueryData(
        opportunityQueryKeys.detail(opportunity.id),
        opportunity
      );
      return invalidate();
    },
  });
}

export function useDeleteOpportunityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (opportunityId: string) =>
      $fetch<null>(opportunityUrl(opportunityId), { method: 'DELETE' }),
    onSuccess: (_, opportunityId) => {
      queryClient.removeQueries({
        queryKey: opportunityQueryKeys.detail(opportunityId),
      });
      return queryClient.invalidateQueries({
        queryKey: [...opportunityQueryKeys.all, 'list'],
      });
    },
  });
}

export function useAnnounceOpportunityMutation(
  opportunityId: MaybeRefOrGetter<string>
) {
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: () =>
      $fetch<{ recipients: number }>(
        opportunityUrl(toValue(opportunityId), 'announcements'),
        { method: 'POST' }
      ),
    onSuccess: invalidate,
  });
}

export function useDeclineRemainingMutation(
  opportunityId: MaybeRefOrGetter<string>
) {
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: (note: string | null) =>
      $fetch<{ declined: number }>(
        opportunityUrl(toValue(opportunityId), 'declines'),
        { method: 'POST', body: { note } }
      ),
    onSuccess: invalidate,
  });
}

export function useApplyMutation(opportunityId: MaybeRefOrGetter<string>) {
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: (request: ApplyToOpportunityRequest) =>
      $fetch<{ id: string }>(
        opportunityUrl(toValue(opportunityId), 'applications'),
        { method: 'POST', body: request }
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateMyAnswersMutation() {
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: ({
      applicationId,
      ...request
    }: ApplyToOpportunityRequest & { applicationId: string }) =>
      $fetch<MyApplication>(
        `/api/me/opportunity-applications/${applicationId}` as string,
        { method: 'PATCH', body: request }
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateApplicationStatusMutation() {
  const invalidate = useInvalidateOpportunities();
  return useMutation({
    mutationFn: ({
      applicationId,
      ...request
    }: UpdateApplicationStatusRequest & { applicationId: string }) =>
      $fetch<OpportunityApplicationRow>(
        `/api/opportunity-applications/${applicationId}` as string,
        { method: 'PATCH', body: request }
      ),
    onSuccess: invalidate,
  });
}

export function useEmailPreferencesQuery() {
  return useQuery({
    queryKey: opportunityQueryKeys.emailPreferences(),
    queryFn: () =>
      $fetch<Collection<CommunityEmailPreference>>(
        '/api/me/email-preferences' as string
      ),
    select: (collection) => collection.items,
  });
}

export function useUpdateEmailPreferenceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationSlug,
      opportunityEmails,
    }: {
      organizationSlug: string;
      opportunityEmails: boolean;
    }) =>
      $fetch<CommunityEmailPreference>(
        `/api/me/email-preferences/${organizationSlug}` as string,
        { method: 'PATCH', body: { opportunityEmails } }
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: opportunityQueryKeys.emailPreferences(),
      }),
  });
}

const optOutUrl = (token: string): string =>
  `/api/public/opportunity-email-opt-outs/${encodeURIComponent(token)}`;

export function useEmailOptOutQuery(token: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => opportunityQueryKeys.emailOptOut(toValue(token))),
    queryFn: () => $fetch<OpportunityEmailOptOut>(optOutUrl(toValue(token))),
    enabled: () => !!toValue(token),
    retry: false,
  });
}

/** `optedOut: true` unsubscribes, `false` turns the emails back on. */
export function useSetEmailOptOutMutation(token: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (optedOut: boolean) =>
      $fetch<null>(optOutUrl(toValue(token)), {
        method: optedOut ? 'POST' : 'DELETE',
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: opportunityQueryKeys.emailOptOut(toValue(token)),
      }),
  });
}
