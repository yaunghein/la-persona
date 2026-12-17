<script setup lang="ts">
import type { EventListItemDTO } from '~~/shared/contracts/event';
import {
  toCommunityEvent,
  type CommunityEvent,
  type CommunityEventsData,
} from '~~/shared/contracts/event';
import { publicEventAbsoluteUrl, ROUTES } from '~~/shared/utils/routes';
import { GOOGLE_CALENDAR_QUERY_KEY } from '~~/shared/constants/google-calendar';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();
const router = useRouter();

// The detail page's back button returns here with the same tab, page and search.
const listUrl = useState<string>('events:list-url', () => '');
const listPath = route.path;
watch(
  () => route.fullPath,
  (fullPath) => {
    // Skip the detail URL this page can still see while it unmounts.
    if (route.path === listPath) listUrl.value = fullPath;
  },
  { immediate: true }
);
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const { data: userOrgs } = useUserOrganizations();
const isCreateOpen = ref(false);
const isEditOpen = ref(false);
const isViewOpen = ref(false);
const isRegisterOpen = ref(false);
const isRequestCardOpen = ref(false);
const editingEvent = ref<EventListItemDTO | null>(null);
const viewingEvent = ref<EventListItemDTO | null>(null);
const registeringEvent = ref<EventListItemDTO | null>(null);

const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === orgSlug.value)
);
const canManageEvents = computed(() => isCommunityManager(currentOrg.value));

const justJoined = useJustJoinedCommunity();
// Shown once on landing after joining; leaving the page clears it.
const joinedName = computed(() =>
  justJoined.value === orgSlug.value ? currentOrg.value?.name : undefined
);
onBeforeUnmount(() => {
  if (justJoined.value === orgSlug.value) justJoined.value = null;
});
const canOpenEventDetail = computed(() =>
  canRunCommunityCheckIn(currentOrg.value)
);

const memberInfoItems = [
  {
    icon: 'i-lucide-calendar',
    title: 'Find events',
    description: 'Browse upcoming community runs, mixers, and gatherings.',
  },
  {
    icon: 'i-lucide-user-plus',
    title: 'Register',
    description:
      'Sign up for events you want to attend. Registration comes next.',
  },
  {
    icon: 'i-lucide-share-2',
    title: 'Share',
    description: 'Copy an event link and send it to other members.',
  },
];

const ownerInfoItems = [
  {
    icon: 'i-lucide-calendar-plus',
    title: 'Create events',
    description:
      'Publish upcoming gatherings with cover art, schedule, and venue details.',
  },
  {
    icon: 'i-lucide-user-check',
    title: 'Control registration',
    description:
      'Choose open or invite-only registration and how approvals work.',
  },
  {
    icon: 'i-lucide-share-2',
    title: 'Share with members',
    description: 'Send event links so your community can RSVP and show up.',
  },
];

const { data, isLoading, refetch } = useOrganizationEventsQuery(orgSlug);

const eventsListData = computed<CommunityEventsData>(() => ({
  title: canManageEvents.value ? 'Events in Your Community' : 'Events',
  searchPlaceholder: 'Search Events',
  statusOptions: [
    { label: 'Upcoming', value: 'upcoming' },
    { label: 'Registered', value: 'registered' },
    { label: 'Past', value: 'past' },
  ],
  infoItems: canManageEvents.value ? ownerInfoItems : memberInfoItems,
  events: (data.value?.items ?? []).map(toCommunityEvent),
}));

function onCreate() {
  isCreateOpen.value = true;
}

function onEdit(event: CommunityEvent) {
  editingEvent.value =
    data.value?.items.find((item) => item.id === event.id) ?? null;
  isEditOpen.value = true;
}

const eventQueryId = computed(() => {
  const value = route.query.event;
  return typeof value === 'string' ? value : '';
});

function replaceEventQuery(eventId: string | null) {
  const current = eventQueryId.value;
  if ((eventId || '') === current) return;

  const query = { ...route.query };
  if (eventId) query.event = eventId;
  else delete query.event;

  return router.replace({ path: route.path, query });
}

function onView(event: CommunityEvent) {
  if (canOpenEventDetail.value) {
    return navigateTo(ROUTES.EVENTS.PLATFORM(orgSlug.value, event.id));
  }

  return replaceEventQuery(event.id);
}

watch(
  [
    eventQueryId,
    () => data.value?.items,
    canOpenEventDetail,
    () => userOrgs.value,
  ],
  () => {
    if (!userOrgs.value) return;

    if (canOpenEventDetail.value) {
      viewingEvent.value = null;
      isViewOpen.value = false;
      return;
    }

    const id = eventQueryId.value;
    if (!id) {
      viewingEvent.value = null;
      isViewOpen.value = false;
      return;
    }

    if (!data.value) return;

    const match = data.value.items.find((item) => item.id === id) ?? null;
    if (!match) {
      viewingEvent.value = null;
      isViewOpen.value = false;
      replaceEventQuery(null);
      return;
    }

    viewingEvent.value = match;
    isViewOpen.value = true;
  },
  { immediate: true }
);

const {
  isEnabled: isGoogleCalendarEnabled,
  addToGoogleCalendar,
  showConsentError,
} = useGoogleCalendar();

watch(
  () =>
    [route.query[GOOGLE_CALENDAR_QUERY_KEY], viewingEvent.value?.id] as const,
  ([calendarState, eventId]) => {
    if (!calendarState || !eventId || !isGoogleCalendarEnabled.value) return;

    const { error } = route.query;
    const query = { ...route.query };
    delete query[GOOGLE_CALENDAR_QUERY_KEY];
    delete query.error;
    delete query.error_description;
    router.replace({ path: route.path, query });

    if (calendarState === 'add') {
      addToGoogleCalendar(eventId, { afterConsent: true });
    } else {
      showConsentError(error);
    }
  },
  { immediate: true }
);

watch(isViewOpen, (open) => {
  if (open || canOpenEventDetail.value) return;
  replaceEventQuery(null);
});

async function onShare(event: CommunityEvent) {
  const shareUrl = publicEventAbsoluteUrl(event.id);
  try {
    await navigator.clipboard.writeText(shareUrl);
    toast.add({
      title: 'Link copied',
      description: `Share link for “${event.title}” copied.`,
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

const organizer = computed(() =>
  currentOrg.value
    ? {
        name: currentOrg.value.name,
        logoUrl: currentOrg.value.logo,
        slug: currentOrg.value.slug,
        cardSlug: data.value?.organizerCardSlug,
      }
    : null
);

function findEventById(id: string) {
  return data.value?.items.find((item) => item.id === id) ?? null;
}

function onRegister(event: { id: string }) {
  registeringEvent.value = findEventById(event.id);
  if (!registeringEvent.value) return;
  isRegisterOpen.value = true;
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <OrganizationJoinedBanner
      v-if="joinedName"
      :name="joinedName"
      @close="justJoined = null"
    />
    <div v-if="isLoading" class="flex flex-1 flex-col gap-6 pt-2 sm:pt-0">
      <USkeleton class="h-8 w-64 rounded-md" />
      <USkeleton class="h-10 w-full rounded-full" />
      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
        <USkeleton
          v-for="index in 3"
          :key="index"
          class="aspect-[1/0.9] w-full rounded-lg"
        />
      </div>
    </div>

    <EventList
      v-else
      :data="eventsListData"
      :can-manage="canManageEvents"
      @create="onCreate"
      @edit="onEdit"
      @share="onShare"
      @view="onView"
      @register="onRegister"
      @request-card="isRequestCardOpen = true"
    />
  </div>

  <EventCreateSlideover
    v-if="canManageEvents"
    v-model:open="isCreateOpen"
    :time-zone="currentOrg?.timeZone"
    @created="() => refetch()"
  />
  <EventCreateSlideover
    v-if="canManageEvents"
    v-model:open="isEditOpen"
    :event="editingEvent"
    :has-registrations="!!editingEvent?.hasRegistrations"
    @updated="() => refetch()"
  />
  <EventViewSlideover
    v-model:open="isViewOpen"
    :event="viewingEvent"
    @register="onRegister"
  />
  <EventRegisterSlideover
    v-model:open="isRegisterOpen"
    :event="registeringEvent"
    :organizer="organizer"
  />
  <CardRequestSlideover v-model:open="isRequestCardOpen" />
</template>
