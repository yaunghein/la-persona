<script setup lang="ts">
import { format } from 'date-fns';
import {
  eventDisplayTimeZone,
  eventPlace,
  type CommunityEventDetailData,
  type CommunityEventDetailTab,
  type EventAttendee,
  type EventBroadcastKind,
  type EventQuestionStatsQuery,
} from '~~/shared/contracts/event';
import {
  isChoiceField,
  isGridField,
  visibleFormFields,
} from '~~/shared/contracts/form';
import {
  publicEventAbsoluteUrl,
  publicWalkInAbsoluteUrl,
} from '~~/shared/utils/routes';
import { slugify } from '~~/shared/utils/slugify';
import {
  checkInPhase,
  eventPhase,
  formatEventDateTimeRange,
} from '~~/shared/utils/event-datetime';
import {
  timeZoneName,
  viewerTimeZoneSuffix,
  zonedDateValue,
} from '~~/shared/utils/time-zone';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();
const { organizationSlug } = useOrganizationSlug();
const eventId = computed(() => String(route.params.eventId || ''));
const { data: userOrgs } = useUserOrganizations();
const canManage = computed(() =>
  isCommunityManager(
    (userOrgs.value || []).find((org) => org.slug === organizationSlug.value)
  )
);

const activeTab = useQueryState<CommunityEventDetailTab>('tab', 'overview', {
  push: true,
  values: ['overview', 'attendees', 'check-in', 'settings'],
});
const isScannerOpen = ref(false);
const isWalkInOpen = ref(false);
const isManualRegistrationOpen = ref(false);
const isEditOpen = ref(false);
const isBroadcastOpen = ref(false);
const broadcastKind = ref<EventBroadcastKind>('reminder');

const {
  data: event,
  isLoading,
  error: eventError,
  refetch: refetchEvent,
} = useEventQuery(eventId);
const {
  data: attendees,
  isLoading: isAttendeesLoading,
  refetch: refetchAttendees,
} = useEventAttendeesQuery(eventId);
const hasChartedQuestions = computed(() =>
  visibleFormFields(event.value?.fields ?? []).some(
    (field) =>
      isChoiceField(field.type) ||
      isGridField(field.type) ||
      field.type === 'scale'
  )
);
const questionFilters = ref<EventQuestionStatsQuery>({ status: 'active' });
const { data: questionStats } = useEventQuestionStatsQuery(
  eventId,
  questionFilters,
  {
    enabled: () =>
      canManage.value &&
      hasChartedQuestions.value &&
      activeTab.value === 'overview',
  }
);
const { data: attendeeLabels } = useAttendeeLabelsQuery(() =>
  canManage.value && hasChartedQuestions.value ? organizationSlug.value : ''
);
const { mutate: reviewRegistration, isPending: isReviewing } =
  useReviewRegistrationMutation();
const decliningAttendee = ref<EventAttendee | null>(null);
const isDeclineOpen = ref(false);

function approveAttendee(attendee: EventAttendee) {
  reviewRegistration(
    { registrationId: attendee.id, status: 'registered' },
    {
      onSuccess: () =>
        toast.add({ title: 'Registration approved', color: 'success' }),
      onError: (error) =>
        toast.add({
          title: 'Could not approve',
          description: apiErrorMessage(error),
          color: 'error',
        }),
    }
  );
}

function openDecline(attendee: EventAttendee) {
  decliningAttendee.value = attendee;
  isDeclineOpen.value = true;
}

function declineAttendee(reason: string) {
  if (!decliningAttendee.value) return;
  reviewRegistration(
    {
      registrationId: decliningAttendee.value.id,
      status: 'declined',
      reason,
    },
    {
      onSuccess: () => {
        isDeclineOpen.value = false;
        toast.add({ title: 'Registration declined', color: 'success' });
      },
      onError: (error) =>
        toast.add({
          title: 'Could not decline',
          description: apiErrorMessage(error),
          color: 'error',
        }),
    }
  );
}

// Online: the viewer's own clock, named. In person: the venue's, named when it differs.
function eventDateTime(record: NonNullable<typeof event.value>) {
  const timeZone = eventDisplayTimeZone(record);
  const range = formatEventDateTimeRange(
    record.startsAt,
    record.endsAt,
    timeZone
  );
  return record.format === 'online'
    ? `${range} (${timeZoneName(timeZone, record.startsAt)})`
    : `${range}${viewerTimeZoneSuffix(record.startsAt, timeZone)}`;
}

const eventDetail = computed<CommunityEventDetailData | null>(() => {
  if (!event.value) return null;

  return {
    id: event.value.id,
    title: event.value.title,
    status:
      eventPhase(event.value.startsAt, event.value.endsAt) === 'past'
        ? 'past'
        : 'upcoming',
    overview: {
      dateTime: eventDateTime(event.value),
      place: eventPlace(event.value),
      registrationStatus: event.value.registrationMode,
      registrations: event.value.overview.registrations,
      checkedIn: event.value.overview.checkedIn,
      attendanceRate: event.value.overview.attendanceRate,
      newMembersJoined: event.value.overview.newMembersJoined,
      connectionsMade: event.value.overview.connectionsMade,
      registrationTrend: event.value.overview.registrationTrend,
    },
    attendees: attendees.value ?? [],
    settings: {
      title: event.value.title,
      date: zonedDateValue(event.value.startsAt, event.value.timeZone),
      location: eventPlace(event.value),
      registration: event.value.registrationMode,
      approval: event.value.approvalMode,
    },
  };
});

const isOnline = computed(() => event.value?.format === 'online');

// Online events have no Check-in tab; an old link lands on the dashboard.
watch([isOnline, activeTab], () => {
  if (isOnline.value && activeTab.value === 'check-in') {
    activeTab.value = 'overview';
  }
});

const phase = computed(() =>
  event.value ? eventPhase(event.value.startsAt, event.value.endsAt) : 'before'
);

const checkInWindow = computed(() =>
  event.value
    ? checkInPhase(
        event.value.startsAt,
        event.value.endsAt,
        event.value.timeZone
      )
    : 'before'
);

const canWalkIn = computed(() => checkInWindow.value === 'live');

const walkInUrl = computed(() => publicWalkInAbsoluteUrl(eventId.value));

const listUrl = useState<string>('events:list-url', () => '');
function goBack() {
  const list = `/platform/${organizationSlug.value}/events`;
  navigateTo(listUrl.value.split('?')[0] === list ? listUrl.value : list);
}
const goBackToPrevious = useBackNavigation(goBack);

// In the URL so email links and refreshes open the profile.
const attendeeParam = useQueryState<string>('attendee', '');
// Kept after closing, so the profile doesn't empty while it slides out.
const shownAttendeeId = ref('');
watch(
  attendeeParam,
  (id) => {
    if (id) shownAttendeeId.value = id;
  },
  { immediate: true }
);
// Follows refetches, so label edits made in the profile show up right away.
const profileAttendee = computed(
  () =>
    attendees.value?.find((item) => item.id === shownAttendeeId.value) ?? null
);
const isProfileOpen = computed({
  get: () => !!attendeeParam.value && !!profileAttendee.value,
  set: (open) => {
    if (!open) attendeeParam.value = '';
  },
});

function onSelectAttendee(attendee: EventAttendee) {
  attendeeParam.value = attendee.id;
}

function rosterFileName(kind: 'attendees' | 'check-ins') {
  const title = slugify(event.value?.title ?? '').slice(0, 48);
  return `${kind}-${title || eventId.value}-${format(new Date(), 'yyyy-MM-dd')}.csv`;
}

async function exportRoster(roster: 'registered' | 'checked_in') {
  const rows = (attendees.value ?? []).filter((attendee) =>
    roster === 'checked_in'
      ? attendee.status === 'checked_in'
      : attendee.status === 'registered' || attendee.status === 'checked_in'
  );
  if (!rows.length) {
    toast.add({
      title: 'Nothing to export',
      description:
        roster === 'checked_in'
          ? 'Nobody has checked in yet.'
          : 'Nobody has registered yet.',
      color: 'warning',
    });
    return;
  }
  try {
    const blob = await downloadAttendeesCsv(eventId.value, roster);
    downloadFile({
      blob,
      fileName: rosterFileName(
        roster === 'checked_in' ? 'check-ins' : 'attendees'
      ),
    });
  } catch (error) {
    toast.add({
      title: 'Export failed',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}

function onOpenScanner() {
  if (checkInWindow.value !== 'live') return;
  isScannerOpen.value = true;
}

function onOpenWalkIn() {
  if (!canWalkIn.value) return;
  isWalkInOpen.value = true;
}

function onOpenManualRegistration() {
  if (checkInWindow.value !== 'live') return;
  isManualRegistrationOpen.value = true;
}

function onEdit() {
  isEditOpen.value = true;
}

async function onShare() {
  if (!eventDetail.value) return;

  const shareUrl = publicEventAbsoluteUrl(eventId.value);
  try {
    await navigator.clipboard.writeText(shareUrl);
    toast.add({
      title: 'Link copied',
      description: `Share link for “${eventDetail.value.title}” copied.`,
      color: 'success',
    });
  } catch {
    toast.add({
      title: 'Copy failed',
      description: 'Could not copy event link.',
      color: 'error',
    });
  }
}

const broadcastRecipientCount = computed(() => {
  return (attendees.value ?? []).filter((attendee) =>
    // Online after-event emails also reach people who did not join (the recording).
    broadcastKind.value === 'reminder' || isOnline.value
      ? attendee.status === 'registered' || attendee.status === 'checked_in'
      : attendee.status === 'checked_in'
  ).length;
});

const broadcastLastSentAt = computed(() =>
  broadcastKind.value === 'reminder'
    ? (event.value?.reminderEmailSentAt ?? null)
    : (event.value?.afterEventEmailSentAt ?? null)
);

function onSendEmail(kind: EventBroadcastKind) {
  broadcastKind.value = kind;
  isBroadcastOpen.value = true;
}

const { mutate: broadcastEmail, isPending: isSendingBroadcast } =
  useBroadcastEventEmailMutation(eventId);

function sendBroadcast(kind: EventBroadcastKind) {
  broadcastEmail(kind, {
    onSuccess: async (result) => {
      isBroadcastOpen.value = false;
      await refetchEvent();
      toast.add({
        title: 'Emails on the way',
        description:
          `Sending to ${result.recipientCount} ${result.recipientCount === 1 ? 'attendee' : 'attendees'}.` +
          (result.skipped > 0
            ? ` ${result.skipped} without a community card were skipped (no QR ticket).`
            : ''),
        color: 'success',
      });
    },
    onError: (error) =>
      toast.add({
        title: 'Could not send emails',
        description: apiErrorMessage(error),
        color: 'error',
      }),
  });
}

const isDeleteOpen = ref(false);
const { mutate: deleteEvent, isPending: isDeleting } = useDeleteEventMutation();

function confirmDelete() {
  deleteEvent(eventId.value, {
    onSuccess: () => {
      isDeleteOpen.value = false;
      goBack();
      toast.add({ title: 'Event deleted', color: 'success' });
    },
    onError: (error) =>
      toast.add({
        title: 'Failed to delete event',
        description: apiErrorMessage(error),
        color: 'error',
      }),
  });
}

function reloadEvent() {
  refetchEvent();
}

async function onCheckedIn() {
  await Promise.all([refetchEvent(), refetchAttendees()]);
}
</script>

<template>
  <div v-if="isLoading || isAttendeesLoading" class="flex flex-col gap-6 py-2">
    <USkeleton class="h-8 w-80 rounded-md" />
    <USkeleton class="h-10 w-72 rounded-md" />
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
    </div>
  </div>

  <UiNotFoundState
    v-else-if="!eventDetail"
    icon="i-lucide-calendar-search"
    title="We couldn’t find this&nbsp;event"
    description="It may have been deleted, or the link is out of date. There’s always something new happening in your&nbsp;community."
    back-label="See What’s Coming Up"
    back-icon="i-lucide-calendar-heart"
    :error="eventError"
    @back="goBack"
    @retry="refetchEvent()"
  />

  <EventDetailShell
    v-else
    :title="eventDetail.title"
    :status="eventDetail.status"
    :active-tab="activeTab"
    :phase="phase"
    :can-edit="canManage"
    :is-online="isOnline"
    @back="goBackToPrevious"
    @edit="onEdit"
    @share="onShare"
    @send-email="onSendEmail"
    @delete="isDeleteOpen = true"
    @update:active-tab="activeTab = $event"
  >
    <EventOverview
      v-if="activeTab === 'overview'"
      v-model:filters="questionFilters"
      :data="eventDetail.overview"
      :is-online="isOnline"
      :question-stats="
        canManage && hasChartedQuestions ? questionStats : undefined
      "
      :labels="attendeeLabels"
    />

    <EventAttendees
      v-else-if="activeTab === 'attendees'"
      :attendees="eventDetail.attendees"
      :format="event?.format ?? 'in_person'"
      :allow-approve="canManage && phase !== 'past'"
      :can-manage-labels="canManage"
      :can-export="canManage"
      @select="onSelectAttendee"
      @approve="approveAttendee"
      @decline="openDecline"
      @export="exportRoster('registered')"
    />

    <EventCheckIn
      v-else-if="activeTab === 'check-in'"
      :event-id="eventId"
      :attendees="eventDetail.attendees"
      :check-in-phase="checkInWindow"
      :can-walk-in="canWalkIn"
      :can-export="canManage"
      @open-scanner="onOpenScanner"
      @open-walk-in="onOpenWalkIn"
      @open-manual-registration="onOpenManualRegistration"
      @checked-in="onCheckedIn"
      @select="onSelectAttendee"
      @export="exportRoster('checked_in')"
    />
  </EventDetailShell>

  <EventAttendeeProfileSlideover
    :key="shownAttendeeId || 'attendee-profile'"
    v-model:open="isProfileOpen"
    :attendee="profileAttendee"
    :fields="event?.fields ?? []"
    :can-edit-labels="canManage"
    :is-online="isOnline"
    :can-review="canManage && phase !== 'past'"
    :reviewing="isReviewing"
    @approve="approveAttendee"
    @decline="openDecline"
  />

  <EventCheckInScanner
    v-if="eventDetail && !isOnline"
    v-model:open="isScannerOpen"
    :event-id="eventId"
    :attendees="eventDetail.attendees"
    @checked-in="onCheckedIn"
  />

  <EventBroadcastEmailModal
    v-if="canManage"
    v-model:open="isBroadcastOpen"
    :kind="broadcastKind"
    :recipient-count="broadcastRecipientCount"
    :last-sent-at="broadcastLastSentAt"
    :is-online="isOnline"
    :sending="isSendingBroadcast"
    @confirm="sendBroadcast(broadcastKind)"
  />

  <UiConfirmDeleteModal
    v-if="canManage"
    v-model:open="isDeleteOpen"
    title="Delete Event?"
    :pending="isDeleting"
    @confirm="confirmDelete"
  >
    This action cannot be undone. The event
    <span class="font-medium text-ink">"{{ event?.title }}"</span>
    will be&nbsp;removed.
  </UiConfirmDeleteModal>

  <EventDeclineModal
    v-if="canManage"
    v-model:open="isDeclineOpen"
    :attendee-name="decliningAttendee?.name ?? ''"
    :pending="isReviewing"
    @confirm="declineAttendee"
  />

  <EventWalkInRegistrationSlideover
    v-model:open="isWalkInOpen"
    :walk-in-url="walkInUrl"
  />

  <EventManualRegistrationSlideover
    v-model:open="isManualRegistrationOpen"
    :event-id="eventId"
  />

  <EventCreateSlideover
    v-if="event && canManage"
    v-model:open="isEditOpen"
    :event="event"
    :has-registrations="!!attendees?.length"
    @updated="reloadEvent"
  />
</template>
