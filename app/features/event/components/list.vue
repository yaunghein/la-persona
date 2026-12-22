<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import type {
  CommunityEvent,
  CommunityEventsData,
} from '~~/shared/contracts/event';
import { registrationBlockReason } from '~~/shared/utils/event-datetime';

const props = defineProps<{
  data: CommunityEventsData;
  canManage?: boolean;
}>();

const emit = defineEmits<{
  create: [];
  edit: [event: CommunityEvent];
  share: [event: CommunityEvent];
  view: [event: CommunityEvent];
  register: [event: CommunityEvent];
  'request-card': [];
}>();

type EventsTab = 'upcoming' | 'past' | 'registered';

const searchQuery = ref('');
const activeTab = useQueryState<EventsTab>('tab', 'upcoming', {
  push: true,
  values: ['upcoming', 'past', 'registered'],
});
const page = useQueryPage();
const itemsPerPage = 6;
const { siblingCount, showEdges } = usePaginationWindow();
const isInfoOpen = ref(false);

function isRegisteredEvent(event: CommunityEvent) {
  return event.viewerRegistrationStatus !== 'none';
}

const tabCounts = computed(() => {
  const events = props.data.events;
  return {
    upcoming: events.filter((event) => event.status === 'upcoming').length,
    past: events.filter((event) => event.status === 'past').length,
    registered: events.filter((event) => isRegisteredEvent(event)).length,
  };
});

const tabItems = computed<TabsItem[]>(() => [
  { label: `Upcoming`, value: 'upcoming' },
  { label: `Past`, value: 'past' },
  {
    label: `Registered`,
    value: 'registered',
  },
]);

const selectedTab = computed({
  get: () => activeTab.value,
  set: (value: string | number) => {
    activeTab.value = String(value) as EventsTab;
  },
});

const hasNoEvents = computed(() => props.data.events.length === 0);

const emptyState = computed(() => {
  if (searchQuery.value.trim()) {
    return { title: 'No events match your\u00a0search', description: '' };
  }
  if (hasNoEvents.value || activeTab.value === 'upcoming') {
    return {
      title: hasNoEvents.value ? 'No events yet' : 'No upcoming events',
      description: props.canManage
        ? 'Create an event to start taking registrations from your\u00a0community.'
        : 'New events from this community will appear\u00a0here.',
    };
  }
  if (activeTab.value === 'past') {
    return {
      title: 'No past events',
      description: 'Events move here once they\u00a0end.',
    };
  }
  return {
    title: 'No registered events',
    description: 'Events you register for will appear\u00a0here.',
  };
});

const filteredEvents = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();

  const matches = props.data.events.filter((event) => {
    const matchesTab =
      activeTab.value === 'registered'
        ? isRegisteredEvent(event)
        : event.status === activeTab.value;

    if (!matchesTab) {
      return false;
    }

    if (!query) return true;

    return (
      event.title.toLowerCase().includes(query) ||
      event.location.toLowerCase().includes(query) ||
      event.dateLabel.toLowerCase().includes(query)
    );
  });

  return matches.sort((a, b) => {
    const aTime = Date.parse(a.startsAt);
    const bTime = Date.parse(b.startsAt);
    if (activeTab.value === 'past') return bTime - aTime;
    if (activeTab.value === 'registered' && a.status !== b.status) {
      return a.status === 'past' ? 1 : -1;
    }
    if (activeTab.value === 'registered' && a.status === 'past') {
      return bTime - aTime;
    }
    return aTime - bTime;
  });
});

const total = computed(() => filteredEvents.value.length);
const pagedEvents = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredEvents.value.slice(start, start + itemsPerPage);
});

watch([searchQuery, activeTab], () => {
  page.value = 1;
});

watch(filteredEvents, () => {
  const maxPage = Math.max(1, Math.ceil(total.value / itemsPerPage));
  if (total.value > 0 && page.value > maxPage) page.value = maxPage;
});

function openInfo() {
  isInfoOpen.value = true;
}

function closeInfo() {
  isInfoOpen.value = false;
}

function onView(event: CommunityEvent) {
  emit('view', event);
}

function onRegister(event: CommunityEvent) {
  emit('register', event);
}

function registrationBlock(event: CommunityEvent) {
  if (event.status === 'past') return 'past' as const;
  return registrationBlockReason({
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    registrationMode: event.registrationMode,
    registrationClosesAt: event.registrationClosesAt,
    capacity: event.capacity,
    registeredCount: event.registeredCount,
    waitlistEnabled: event.waitlistEnabled,
  });
}

function canRegister(event: CommunityEvent) {
  return (
    // A declined person can ask again.
    (event.viewerRegistrationStatus === 'none' ||
      event.viewerRegistrationStatus === 'declined') &&
    registrationBlock(event) === null
  );
}

function unavailableLabel(event: CommunityEvent) {
  if (event.viewerRegistrationStatus === 'pending') return 'Pending';
  if (event.viewerRegistrationStatus === 'waitlisted') return 'Waitlisted';
  if (event.viewerRegistrationStatus === 'registered') return 'Registered';
  if (event.viewerRegistrationStatus === 'checked_in') return 'Checked in';

  const block = registrationBlock(event);
  if (block === 'past') return 'Ended';
  if (block === 'invite_only') return 'Invite only';
  if (block === 'closed') return 'Closed';
  if (block === 'full') return 'Full';
  return 'Register';
}
</script>

<template>
  <div
    class="flex flex-col"
    :class="!pagedEvents.length ? 'flex-1' : canManage && 'pb-8 sm:pb-0'"
  >
    <div class="flex flex-col gap-5 pt-2 sm:gap-8 sm:pt-0">
      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:min-h-10"
      >
        <div class="flex items-center gap-3">
          <h1
            class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
          >
            {{ data.title }}
          </h1>
          <UTooltip text="What are events?">
            <UButton
              icon="i-material-symbols:info-outline"
              color="neutral"
              variant="ghost"
              class="size-5 cursor-pointer p-0 text-ink hover:bg-transparent"
              aria-label="What are events?"
              @click="openInfo"
            />
          </UTooltip>
        </div>

        <UButton
          v-if="canManage && pagedEvents.length"
          label="Create Event"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 shadow-lg sm:static sm:translate-x-0 sm:shadow-none h-10 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>

      <div v-if="!hasNoEvents" class="flex flex-col gap-4 sm:gap-6">
        <UInput
          v-model="searchQuery"
          :placeholder="data.searchPlaceholder"
          trailing-icon="i-lucide-search"
          color="neutral"
          variant="soft"
          class="w-full flex-1"
          :ui="{
            base: 'h-10 rounded-full border-0 bg-raised px-5 text-sm font-medium text-ink ring-0 placeholder:text-subtle focus-visible:ring-0',
            trailing: 'pe-4',
            trailingIcon: 'size-4 text-subtle',
          }"
        />

        <UTabs
          v-model="selectedTab"
          :items="tabItems"
          :content="false"
          color="neutral"
          variant="pill"
          :ui="{
            root: 'w-full sm:w-fit',
            list: 'bg-surface w-full sm:w-fit rounded-lg p-1',
            indicator: 'bg-raised',
            trigger:
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0 text-center sm:text-left w-full sm:w-fit',
          }"
        />
      </div>
    </div>

    <div
      v-if="!pagedEvents.length"
      class="flex flex-1 flex-col items-center justify-center gap-4 pt-20 pb-44 sm:pb-48 text-center"
    >
      <UIcon name="i-lucide-calendar" class="size-8 text-muted" />
      <h2 class="text-base font-medium uppercase tracking-widest text-ink">
        {{ emptyState.title }}
      </h2>
      <p v-if="emptyState.description" class="max-w-[18rem] text-sm text-muted">
        {{ emptyState.description }}
      </p>
      <div
        v-if="searchQuery.trim() || canManage"
        class="mt-2 flex items-center gap-2"
      >
        <UButton
          v-if="searchQuery.trim()"
          label="Clear search"
          color="neutral"
          variant="ghost"
          class="h-10 rounded-full px-5 text-sm"
          @click="
            () => {
              searchQuery = '';
            }
          "
        />
        <UButton
          v-if="canManage"
          label="Create Event"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>
    </div>

    <div
      v-else
      class="grid flex-1 grid-cols-1 items-start gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <article
        v-for="event in pagedEvents"
        :key="event.id"
        class="flex aspect-[1/0.9] w-full cursor-pointer flex-col overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        tabindex="0"
        @click="onView(event)"
        @keydown.enter.prevent="onView(event)"
        @keydown.space.prevent="onView(event)"
      >
        <div class="relative min-h-0 flex-1 overflow-hidden">
          <UiSkeletonImage
            :src="event.imageUrl"
            :alt="event.title"
            width="640"
            class="size-full object-cover"
          />
          <span
            class="absolute top-1.5 right-1.5 rounded-md bg-dark px-2.5 py-1.5 text-[0.625rem] font-medium tracking-wider text-white uppercase"
          >
            {{ event.status === 'upcoming' ? 'Upcoming' : 'Past' }}
          </span>
        </div>

        <div
          class="flex shrink-0 justify-between gap-4 bg-surface px-5 pt-5 pb-6"
        >
          <div class="flex min-w-0 flex-col gap-1">
            <h2 class="line-clamp-1 text-base leading-5 text-ink">
              {{ event.title }}
            </h2>
            <p class="flex items-center gap-x-2 text-xs leading-5 text-subtle">
              <span class="whitespace-nowrap">{{ event.dateLabel }}</span>
              <span aria-hidden="true">•</span>
              <span class="line-clamp-1">{{ event.location }}</span>
            </p>
          </div>

          <div v-if="!canManage" class="flex shrink-0 items-center justify-end">
            <UButton
              v-if="canRegister(event)"
              label="Register"
              color="neutral"
              class="h-10 cursor-pointer rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
              @click.stop="onRegister(event)"
            />
            <UButton
              v-else
              :label="unavailableLabel(event)"
              color="neutral"
              disabled
              class="pointer-events-none h-10 rounded-full bg-ink/10 px-5 text-sm font-medium text-ink/50 disabled:bg-ink/10 disabled:opacity-100"
            />
          </div>
        </div>
      </article>

      <BillingPremiumCardCta @request="emit('request-card')" />
    </div>

    <div
      v-if="pagedEvents.length"
      class="mt-auto flex w-full min-w-0 items-center justify-center pt-0 pb-10 sm:justify-end"
    >
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="itemsPerPage"
        :sibling-count="siblingCount"
        :show-edges="showEdges"
        show-controls
        color="neutral"
        variant="outline"
      />
    </div>
  </div>

  <UModal
    v-model:open="isInfoOpen"
    title="What are events?"
    :ui="{
      content: 'sm:max-w-120 rounded-lg bg-surface',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'px-5 py-4 sm:px-6 sm:py-5',
    }"
  >
    <template #body>
      <div class="space-y-5 sm:space-y-6">
        <div class="space-y-2">
          <h3
            class="text-lg font-medium leading-tight tracking-widest uppercase text-ink sm:text-xl"
          >
            Host community events
          </h3>
          <p class="text-sm leading-relaxed text-subtle">
            Create events, manage registration, and keep your community coming
            back.
          </p>
        </div>

        <div class="space-y-0">
          <div
            v-for="(item, index) in data.infoItems"
            :key="item.title"
            class="py-3 sm:py-3.5"
            :class="
              index < data.infoItems.length - 1 ? 'border-b border-line' : ''
            "
          >
            <div class="flex items-start gap-3">
              <UIcon
                :name="item.icon"
                class="mt-0.5 size-4.5 shrink-0 text-ink sm:size-5"
              />
              <div class="min-w-0">
                <p class="text-sm font-medium text-ink">{{ item.title }}</p>
                <p class="mt-1.5 text-sm leading-relaxed text-subtle">
                  {{ item.description }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="flex justify-end">
          <UButton
            label="Understood"
            color="neutral"
            class="h-10 text-sm justify-center rounded-full bg-ink px-5 font-medium text-ink-inverse hover:bg-ink/90"
            @click="closeInfo"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
