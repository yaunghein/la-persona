<script setup lang="ts">
import type { EventJoinLink } from '~~/shared/contracts/event';
import { joinPhase } from '~~/shared/utils/event-datetime';
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';
import {
  formatZonedTime,
  formatZonedWeekdayDate,
  timeZoneName,
} from '~~/shared/utils/time-zone';

// Rendered in the browser only, so times use the viewer's own zone.
const props = defineProps<{
  link: EventJoinLink;
  joining?: boolean;
}>();

const emit = defineEmits<{
  join: [];
}>();

const tick = useNow({ interval: 1000 });
const viewerTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

// The server decides when Join works, so the countdown runs on server time:
// a phone clock that is a few minutes off would show the button too early
// or too late. Computed once per fetch, so it uses the time the data arrived.
const clockOffset = computed(
  () => new Date(props.link.serverTime).getTime() - Date.now()
);
const now = computed(() => tick.value.getTime() + clockOffset.value);

// The countdown moves the screen to Live without a reload. Joining always
// needs a click: some email scanners open links and run the page.
const phase = computed(() =>
  joinPhase(props.link.event.startsAt, props.link.event.endsAt, now.value)
);

const coverUrl = computed(() =>
  resolveObjectStorageUrl(props.link.event.coverUrl)
);

const when = computed(() => {
  const { startsAt, endsAt } = props.link.event;
  return {
    date: formatZonedWeekdayDate(startsAt, viewerTimeZone),
    time: `${formatZonedTime(startsAt, viewerTimeZone)} – ${formatZonedTime(endsAt, viewerTimeZone)}`,
    zone: timeZoneName(viewerTimeZone, startsAt),
  };
});

const countdown = computed(() => {
  const totalSeconds = Math.max(
    0,
    Math.floor(
      (new Date(props.link.event.startsAt).getTime() - now.value) / 1000
    )
  );
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
});

// A template link works without signing in to Google; the location is this
// personal page, never the meeting link.
const calendarUrl = computed(() => {
  const { title, startsAt, endsAt } = props.link.event;
  const stamp = (value: string) =>
    new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${stamp(startsAt)}/${stamp(endsAt)}`,
    location: window.location.href,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
});
</script>

<template>
  <div class="flex h-dvh overflow-hidden bg-surface">
    <div class="flex h-full min-h-0 w-full flex-col">
      <div class="hide-scrollbar min-h-0 flex-1 overflow-y-auto">
        <div
          class="mx-auto flex w-full max-w-120 flex-col items-center gap-6 px-6 py-13 text-center sm:max-w-md"
        >
          <img
            v-if="coverUrl"
            :src="coverUrl"
            :alt="link.event.title"
            class="aspect-[4/3] w-full rounded-lg object-cover"
          />
          <div class="flex w-full flex-col items-center gap-2">
            <p class="text-sm text-subtle">{{ link.event.organizerName }}</p>
            <h1
              class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
            >
              {{ link.event.title }}
            </h1>
            <p class="text-sm leading-normal text-ink">
              {{ when.date }}<br />
              {{ when.time }}
              <span class="mt-0.5 block text-xs text-subtle">{{
                when.zone
              }}</span>
            </p>
          </div>

          <div
            v-if="phase === 'not_started'"
            class="flex flex-col items-center gap-1"
          >
            <p class="text-xs tracking-wider text-subtle uppercase">
              Starts in
            </p>
            <p class="text-2xl font-medium tabular-nums text-ink">
              {{ countdown }}
            </p>
            <p class="text-sm text-subtle">
              The Join button opens 15 minutes before the&nbsp;start.
            </p>
          </div>
          <p v-else-if="phase === 'live'" class="text-sm text-ink">
            The event is open. This link is only for&nbsp;you.
          </p>
          <p v-else class="text-sm text-ink">This event has&nbsp;ended.</p>
        </div>
      </div>

      <div class="shrink-0 border-t border-line px-6 py-4 sm:px-8 lg:px-16">
        <div
          class="mx-auto flex w-full max-w-120 flex-col items-center gap-4 sm:max-w-md"
        >
          <UButton
            v-if="phase === 'live'"
            label="Join Now"
            color="neutral"
            block
            :loading="joining"
            class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="emit('join')"
          />
          <UButton
            v-else-if="phase === 'not_started'"
            label="Add to Google Calendar"
            :avatar="{ src: '/images/google-calendar-icon.svg', alt: '' }"
            :ui="{ leadingAvatar: 'rounded-none bg-transparent' }"
            color="neutral"
            block
            :href="calendarUrl"
            target="_blank"
            class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          />
          <UButton
            v-else-if="link.recordingUrl"
            label="Watch Recording"
            color="neutral"
            block
            :href="link.recordingUrl"
            target="_blank"
            class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          />
          <UiPoweredByLaPersona />
        </div>
      </div>
    </div>
  </div>
</template>
