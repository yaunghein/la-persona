import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type {
  AddToGoogleCalendarResult,
  AttendeeExportQuery,
  AttendeeLabelSummary,
  CreateAttendeeLabelRequest,
  CreateWalkInRequest,
  EventAttendeeCollection,
  EventBroadcastKind,
  EventCollection,
  EventDetailDTO,
  EventJoinLink,
  EventJoinResult,
  EventQuestionStats,
  EventQuestionStatsQuery,
  RegisterForEventRequest,
  ReviewRegistrationRequest,
  SubmitEventFormRequest,
  TicketLookup,
  UpdateAttendeeLabelRequest,
} from '~~/shared/contracts/event';
import type { Collection } from '~~/shared/contracts/collection';
import type { Label } from '~~/shared/contracts/label';
import type { ContactEvent } from '~~/shared/contracts/contact';
import { timezoneOffsetQuery } from '~~/shared/utils/datetime';
import { organizationQueryKeys } from '~/features/organization/composables/use-user-organizations';

export const eventQueryKeys = {
  all: ['events'] as const,
  list: (organizationSlug: string) =>
    [...eventQueryKeys.all, 'list', organizationSlug] as const,
  detail: (eventId: string) =>
    [...eventQueryKeys.all, 'detail', eventId] as const,
  attendees: (eventId: string) =>
    [...eventQueryKeys.all, 'attendees', eventId] as const,
  stats: (eventId: string, filters: EventQuestionStatsQuery) =>
    [...eventQueryKeys.all, 'stats', eventId, filters] as const,
  registered: () => [...eventQueryKeys.all, 'registered'] as const,
  attendeeLabels: (organizationSlug: string) =>
    [...eventQueryKeys.all, 'attendee-labels', organizationSlug] as const,
  joinLink: (joinToken: string) =>
    [...eventQueryKeys.all, 'join-link', joinToken] as const,
};

const eventUrl = (eventId: string, path = ''): string =>
  `/api/events/${eventId}${path ? `/${path}` : ''}`;

export function useRegisteredEventsQuery(
  options: { enabled?: MaybeRefOrGetter<boolean> } = {}
) {
  return useQuery({
    queryKey: eventQueryKeys.registered(),
    queryFn: () => $fetch<Collection<ContactEvent>>('/api/me/events'),
    enabled: () => toValue(options.enabled ?? true),
  });
}

export function useOrganizationEventsQuery(
  organizationSlug: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() => eventQueryKeys.list(toValue(organizationSlug))),
    queryFn: () =>
      $fetch<EventCollection>(
        `/api/organizations/${toValue(organizationSlug)}/events` as string
      ),
    enabled: () => !!toValue(organizationSlug),
  });
}

export function useEventQuery(eventId: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => eventQueryKeys.detail(toValue(eventId))),
    queryFn: () =>
      $fetch<EventDetailDTO>(eventUrl(toValue(eventId)), {
        query: timezoneOffsetQuery(),
      }),
    enabled: () => !!toValue(eventId),
  });
}

export function useEventAttendeesQuery(
  eventId: MaybeRefOrGetter<string>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {}
) {
  return useQuery({
    queryKey: computed(() => eventQueryKeys.attendees(toValue(eventId))),
    queryFn: () =>
      $fetch<EventAttendeeCollection>(
        eventUrl(toValue(eventId), 'registrations')
      ),
    select: (collection) => collection.items,
    enabled: () => !!toValue(eventId) && toValue(options.enabled ?? true),
  });
}

export function useEventQuestionStatsQuery(
  eventId: MaybeRefOrGetter<string>,
  filters: MaybeRefOrGetter<EventQuestionStatsQuery>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {}
) {
  return useQuery({
    queryKey: computed(() =>
      eventQueryKeys.stats(toValue(eventId), { ...toValue(filters) })
    ),
    queryFn: () =>
      $fetch<EventQuestionStats>(eventUrl(toValue(eventId), 'stats'), {
        query: toValue(filters),
      }),
    enabled: () => !!toValue(eventId) && toValue(options.enabled ?? true),
    placeholderData: (previous) => previous,
  });
}

/** Guest list (`registered`) or check-ins (`checked_in`) as CSV. */
export function downloadAttendeesCsv(
  eventId: string,
  roster: AttendeeExportQuery['roster']
): Promise<Blob> {
  return $fetch<Blob>(eventUrl(eventId, 'registrations'), {
    query: { roster },
    headers: { Accept: 'text/csv' },
    responseType: 'blob',
  });
}

function useInvalidateEvents() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
}

/**
 * The signed-in visitor registers and joins the event's community
 * (idempotent). A form they sent before signing in supplies the answers.
 */
export function registerForEvent(input: {
  eventId: string;
  isWalkIn: boolean;
  body?: Partial<RegisterForEventRequest>;
}) {
  return $fetch<{ id: string; status: string }>(
    eventUrl(
      input.eventId,
      input.isWalkIn ? 'walk-in-registrations' : 'registrations'
    ),
    { method: 'POST', body: input.body ?? {} }
  );
}

export function useRegisterForEventMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: registerForEvent,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: eventQueryKeys.all }),
        // They may have just joined the community.
        queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all }),
      ]),
  });
}

/** The attendee cancels their registration or leaves the waitlist. */
export function useCancelRegistrationMutation() {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: (eventId: string) =>
      $fetch<void>(eventUrl(eventId, 'registrations/me'), {
        method: 'DELETE',
      }),
    onSuccess: invalidateEvents,
  });
}

/** A visitor who isn't signed in sends the event form; a magic link confirms it. */
export function useSubmitEventFormMutation() {
  return useMutation({
    mutationFn: ({
      eventId,
      ...body
    }: SubmitEventFormRequest & { eventId: string }) =>
      $fetch<{ email: string }>(
        `/api/public/events/${eventId}/registration-requests` as string,
        { method: 'POST', body }
      ),
  });
}

/** An organizer approves or declines (with a reason) a pending or waitlisted registration. */
export function useReviewRegistrationMutation() {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: ({
      registrationId,
      ...body
    }: ReviewRegistrationRequest & { registrationId: string }) =>
      $fetch<{ id: string; status: string }>(
        `/api/registrations/${registrationId}` as string,
        { method: 'PATCH', body }
      ),
    onSuccess: invalidateEvents,
  });
}

export function useCreateWalkInMutation(eventId: MaybeRefOrGetter<string>) {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: (input: CreateWalkInRequest) =>
      $fetch<{ id: string }>(eventUrl(toValue(eventId), 'walk-ins'), {
        method: 'POST',
        body: input,
      }),
    onSuccess: invalidateEvents,
  });
}

/** The community's attendee labels (organizers manage them, volunteers read them). */
export function useAttendeeLabelsQuery(
  organizationSlug: MaybeRefOrGetter<string>
) {
  return useQuery({
    queryKey: computed(() =>
      eventQueryKeys.attendeeLabels(toValue(organizationSlug))
    ),
    queryFn: () =>
      $fetch<Collection<AttendeeLabelSummary>>(
        `/api/organizations/${toValue(organizationSlug)}/attendee-labels` as string
      ),
    select: (collection) => collection.items,
    enabled: () => !!toValue(organizationSlug),
  });
}

// Label changes show up on attendee rows, so every event query refetches.
export function useCreateAttendeeLabelMutation(
  organizationSlug: MaybeRefOrGetter<string>
) {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: (input: CreateAttendeeLabelRequest) =>
      $fetch<AttendeeLabelSummary>(
        `/api/organizations/${toValue(organizationSlug)}/attendee-labels` as string,
        { method: 'POST', body: input }
      ),
    onSuccess: invalidateEvents,
  });
}

export function useUpdateAttendeeLabelMutation() {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: ({
      labelId,
      input,
    }: {
      labelId: string;
      input: UpdateAttendeeLabelRequest;
    }) =>
      $fetch<Label>(`/api/attendee-labels/${labelId}` as string, {
        method: 'PATCH',
        body: input,
      }),
    onSuccess: invalidateEvents,
  });
}

export function useDeleteAttendeeLabelMutation() {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: (labelId: string) =>
      $fetch<void>(`/api/attendee-labels/${labelId}` as string, {
        method: 'DELETE',
      }),
    onSuccess: invalidateEvents,
  });
}

export function useReplaceRegistrationLabelsMutation() {
  const invalidateEvents = useInvalidateEvents();
  return useMutation({
    mutationFn: ({
      registrationId,
      labelIds,
    }: {
      registrationId: string;
      labelIds: string[];
    }) =>
      $fetch<Collection<Label>>(
        `/api/registrations/${registrationId}/labels` as string,
        { method: 'PUT', body: { labelIds } }
      ),
    onSuccess: invalidateEvents,
  });
}

export function useDeleteEventMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) =>
      $fetch<void>(`/api/events/${eventId}` as string, { method: 'DELETE' }),
    // Not awaited, so the caller can leave the detail page before its refetch 404s.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
    },
  });
}

export function useBroadcastEventEmailMutation(
  eventId: MaybeRefOrGetter<string>
) {
  return useMutation({
    mutationFn: (kind: EventBroadcastKind) =>
      $fetch<{ recipientCount: number; skipped: number }>(
        eventUrl(toValue(eventId), 'broadcasts'),
        { method: 'POST', body: { kind } }
      ),
  });
}

export function lookUpTicket(eventId: string, cardSlug: string) {
  return $fetch<TicketLookup>(
    eventUrl(eventId, `tickets/${encodeURIComponent(cardSlug)}`)
  );
}

export function checkInAttendee(eventId: string, cardSlug: string) {
  return $fetch<{ id: string; status: string }>(
    eventUrl(eventId, 'check-ins'),
    {
      method: 'POST',
      body: { cardSlug },
    }
  );
}

export function addEventToGoogleCalendar(eventId: string) {
  return $fetch<AddToGoogleCalendarResult>(
    eventUrl(eventId, 'calendar-entries'),
    {
      method: 'POST',
    }
  );
}

/** An online event's personal join link. Reading it never records attendance. */
export function useEventJoinLinkQuery(joinToken: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => eventQueryKeys.joinLink(toValue(joinToken))),
    queryFn: () =>
      $fetch<EventJoinLink>(
        `/api/public/event-join-links/${toValue(joinToken)}` as string
      ),
    enabled: () => !!toValue(joinToken),
    retry: false,
  });
}

/** The attendee clicked Join: records attendance and returns the meeting link. */
export function useJoinEventMutation() {
  return useMutation({
    mutationFn: (joinToken: string) =>
      $fetch<EventJoinResult>(
        `/api/public/event-join-links/${joinToken}/joins` as string,
        { method: 'POST' }
      ),
  });
}
