<script setup lang="ts">
import {
  eventDisplayTimeZone,
  eventPlace,
  type EventDTO,
  type EventOrganizer,
  type ImageDimensions,
  type PublicEventAttendee,
  type ViewerRegistrationStatus,
} from '~~/shared/contracts/event';
import { useQueryClient } from '@tanstack/vue-query';
import {
  registrationBlockReason,
  spotsRemaining,
} from '~~/shared/utils/event-datetime';
import {
  formatZonedTime,
  formatZonedWeekdayDate,
  timeZoneName,
} from '~~/shared/utils/time-zone';
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';
import { visibleFormFields } from '~~/shared/contracts/form';
import { communityCardPath, ROUTES } from '~~/shared/utils/routes';
import type { RegistrationIntent } from '~~/shared/utils/event-flow';

const props = withDefaults(
  defineProps<{
    event: EventDTO & {
      imageSizes?: Record<string, ImageDimensions>;
      attendees?: PublicEventAttendee[];
      /** Public page only: an online event's recording, once it is shared. */
      recordingUrl?: string | null;
    };
    organizer?: EventOrganizer | null;
    variant?: 'slideover' | 'page';
    organizationSlug?: string;
    canRegister?: boolean;
    /** Registering now joins the waitlist (public page only). */
    isWaitlist?: boolean;
    viewerRegistrationStatus?: ViewerRegistrationStatus;
    intent?: RegistrationIntent;
  }>(),
  {
    variant: 'slideover',
    canRegister: true,
    viewerRegistrationStatus: 'none',
    intent: 'public',
  }
);

const { organizationSlug } = useOrganizationSlug();
const { data: session } = await authClient.useSession(useFetch);
const queryClient = useQueryClient();
const toast = useToast();
const isPage = computed(() => props.variant === 'page');
// The slideover swaps to the event's questions in place.
const isFormOpen = ref(false);
type ShownStatus = 'registered' | 'pending' | 'waitlisted';
function shownStatus(status: string | undefined): ShownStatus {
  return status === 'pending' || status === 'waitlisted'
    ? status
    : 'registered';
}
const registrationStatus = ref<ShownStatus>(
  shownStatus(props.viewerRegistrationStatus)
);

const resolvedOrgSlug = computed(
  () => props.organizationSlug || organizationSlug.value
);

// Server rendering doesn't know the viewer's timezone or clock, so time-based UI fills in after mount.
const isMounted = useMounted();

const {
  isEnabled: isGoogleCalendarEnabled,
  addingEventId,
  addToGoogleCalendar,
} = useGoogleCalendar(resolvedOrgSlug);
const canAddToGoogleCalendar = computed(
  () =>
    isMounted.value &&
    isGoogleCalendarEnabled.value &&
    Boolean(resolvedOrgSlug.value) &&
    registrationStatus.value === 'registered' &&
    new Date(props.event.endsAt).getTime() > Date.now()
);

const organizerCardUrl = computed(() =>
  props.organizer?.cardSlug ? communityCardPath(props.organizer.cardSlug) : ''
);

const emit = defineEmits<{
  register: [event: EventDTO];
  stepChange: [step: RegisterStep];
}>();

type RegisterStep = 'confirm' | 'registering' | 'success';

// A declined person can ask again.
const step = ref<RegisterStep>(
  props.viewerRegistrationStatus === 'none' ||
    props.viewerRegistrationStatus === 'declined'
    ? 'confirm'
    : 'success'
);

// The form's submit says "Request to Join the Event" when approval is on.
const registerLabel = computed(() => {
  if (props.intent === 'walk_in') return 'Register as Walk-in';
  return props.isWaitlist ? 'Join Waitlist' : 'Register';
});

const galleryImages = computed(() => {
  const sizes = props.event.imageSizes ?? {};
  const keys = [props.event.coverUrl, ...(props.event.photoUrls ?? [])];
  return keys.flatMap((key) => {
    const src = resolveObjectStorageUrl(key);
    if (!src) return [];
    const size = sizes[key];
    return [{ src, width: size?.width ?? 0, height: size?.height ?? 0 }];
  });
});

const galleryIndex = ref(0);

watch(
  () => props.event.id,
  () => {
    galleryIndex.value = 0;
  }
);

// The frame uses this ratio from the first paint, so the page below the
// photo does not move when the file finishes loading.
const activeAspectRatio = computed(() => {
  const image =
    galleryImages.value[galleryIndex.value] ?? galleryImages.value[0];
  if (!image?.width || !image.height) return '4 / 3';
  return `${image.width} / ${image.height}`;
});

const registeredCount = computed(() => {
  const value = (props.event as { registeredCount?: number }).registeredCount;
  return typeof value === 'number' ? value : 0;
});

const attendees = computed(() => props.event.attendees ?? []);

function attendeeGradient(seed: string) {
  // FNV-1a plus a final mix, so ids that differ by one character get far-apart hues.
  let hash = 2166136261;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash ^= hash >>> 13;
  const hue = (hash >>> 0) % 360;
  return `linear-gradient(135deg, hsl(${hue} 95% 50%), hsl(${(hue + 120) % 360} 95% 50%))`;
}

const registrationBlock = computed(() => {
  const block = registrationBlockReason({
    startsAt: props.event.startsAt,
    endsAt: props.event.endsAt,
    registrationMode: props.event.registrationMode,
    registrationClosesAt: props.event.registrationClosesAt,
    capacity: props.event.capacity,
    registeredCount: registeredCount.value,
    waitlistEnabled: props.intent !== 'walk_in' && props.event.waitlistEnabled,
  });
  if (
    props.intent === 'walk_in' &&
    (block === 'closed' || block === 'invite_only')
  ) {
    return null;
  }
  return block;
});

// The server render uses the event's zone; the viewer's own follows after mount.
const displayTimeZone = computed(() =>
  isMounted.value ? eventDisplayTimeZone(props.event) : props.event.timeZone
);

const details = computed(() => {
  const timeZone = displayTimeZone.value;
  const rows: {
    label: string;
    value: string;
    /** A smaller, muted second line. */
    note?: string;
    href?: string;
  }[] = [
    {
      label: 'Date',
      value: formatZonedWeekdayDate(props.event.startsAt, timeZone),
    },
    {
      label: 'Time',
      value: `${formatZonedTime(props.event.startsAt, timeZone)} – ${formatZonedTime(props.event.endsAt, timeZone)}`,
      // Always shown, so it renders on the server instead of appearing after load.
      note: timeZoneName(timeZone, props.event.startsAt),
    },
    {
      label: 'Location',
      value: eventPlace(props.event),
      href: props.event.mapUrl || undefined,
    },
  ];

  if (
    'registeredCount' in props.event &&
    typeof (props.event as { registeredCount?: number }).registeredCount ===
      'number' &&
    props.event.capacity != null &&
    !isPage.value
  ) {
    rows.push({
      label: 'Capacity',
      value: `${(props.event as { registeredCount: number }).registeredCount}/${props.event.capacity}`,
    });
  } else if (props.event.capacity != null && !isPage.value) {
    rows.push({
      label: 'Capacity',
      value: `0/${props.event.capacity}`,
    });
  }

  return rows;
});

const spotsLabel = computed(() => {
  const remaining = spotsRemaining(props.event.capacity, registeredCount.value);
  if (remaining == null) return '';
  if (props.isWaitlist) return 'Event full · waitlist open';
  return `${remaining} spot${remaining === 1 ? '' : 's'} available`;
});

async function startRegister() {
  if (step.value !== 'confirm' || registrationBlock.value) return;

  if (isPage.value && !props.canRegister) {
    emit('register', props.event);
    return;
  }
  if (!isPage.value && visibleFormFields(props.event.fields).length) {
    isFormOpen.value = true;
    return;
  }

  step.value = 'registering';
  try {
    const result = await registerForEvent({
      eventId: props.event.id,
      isWalkIn: props.intent === 'walk_in',
    });
    registrationStatus.value = shownStatus(result.status);
    step.value = 'success';
    await queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
    emit('register', props.event);
  } catch (error) {
    step.value = 'confirm';
    toast.add({
      title: 'Could not register',
      description: apiErrorMessage(error, 'Try again.'),
      color: 'error',
    });
  }
}

function onFormRegistered(status: string) {
  isFormOpen.value = false;
  registrationStatus.value = shownStatus(status);
  step.value = 'success';
  emit('register', props.event);
}

function onFormBlocked() {
  isFormOpen.value = false;
  void queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
}

watch(
  step,
  (value) => {
    emit('stepChange', value);
  },
  { immediate: true }
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <EventRegistrationForm
      v-if="isFormOpen && session"
      class="min-h-0 flex-1"
      variant="slideover"
      step="form"
      :event="event"
      :organizer-name="organizer?.name || 'this community'"
      :organizer-logo-url="organizer?.logoUrl ?? null"
      :is-walk-in="intent === 'walk_in'"
      :account="{ name: session.user.name, email: session.user.email }"
      @registered="onFormRegistered"
      @blocked="onFormBlocked"
      @cancel="isFormOpen = false"
    />
    <template v-else>
      <div
        v-if="step !== 'success'"
        class="hide-scrollbar min-h-0 flex-1 overflow-y-auto p-6"
        :class="isPage ? 'sm:p-8 lg:px-16 lg:py-10' : ''"
      >
        <div
          class="mx-auto flex w-full flex-col gap-8"
          :class="isPage ? 'max-w-120 sm:max-w-md' : ''"
        >
          <div
            class="relative w-full overflow-hidden rounded-lg bg-raised"
            :class="
              isPage
                ? 'motion-safe:transition-[aspect-ratio] motion-safe:duration-300 motion-safe:ease-out'
                : 'aspect-[1/0.75]'
            "
            :style="isPage ? { aspectRatio: activeAspectRatio } : undefined"
          >
            <UCarousel
              v-if="galleryImages.length > 1"
              v-slot="{ item }"
              loop
              dots
              align="start"
              :items="galleryImages"
              class="size-full"
              :ui="{
                viewport: 'size-full',
                container: 'ms-0 h-full items-stretch',
                item: 'relative h-full min-h-0 basis-full overflow-hidden ps-0',
                dots: 'absolute inset-x-0 bottom-3 z-10 flex items-center justify-center gap-2',
                dot: 'size-2 rounded-full bg-ink/40 data-[state=active]:bg-ink',
              }"
              @select="galleryIndex = $event"
            >
              <UiSkeletonImage
                :src="item.src"
                :alt="event.title"
                width="480"
                class="absolute inset-0 size-full object-cover"
              />
            </UCarousel>
            <UiSkeletonImage
              v-else-if="galleryImages[0]"
              :src="galleryImages[0].src"
              :alt="event.title"
              width="480"
              :class="
                isPage
                  ? 'absolute inset-0 size-full object-cover'
                  : 'size-full object-cover'
              "
            />
          </div>

          <div class="flex flex-col gap-6">
            <div class="flex flex-col gap-4">
              <h1
                :lang="textLang(event.title)"
                class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
              >
                {{ event.title }}
              </h1>
              <UiRichText
                v-if="event.description"
                :content="event.description"
                class="text-sm font-normal leading-normal text-subtle"
              />
            </div>

            <div class="flex flex-col divide-y divide-line">
              <div
                v-for="item in details"
                :key="item.label"
                class="flex items-start justify-between gap-4 px-4 py-3"
              >
                <span class="shrink-0 text-sm font-normal text-subtle">
                  {{ item.label }}
                </span>
                <a
                  v-if="item.href"
                  :href="item.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="relative min-w-0 text-right text-sm text-ink hover:text-ink/80"
                >
                  {{ item.value }}
                  <UIcon
                    name="i-lucide-external-link"
                    class="absolute top-0.5 left-full ml-1 size-4 text-subtle"
                    aria-hidden="true"
                  />
                </a>
                <span v-else class="text-right text-sm text-ink">
                  {{ item.value }}
                  <span
                    v-if="item.note"
                    class="mt-0.5 block text-xs text-subtle"
                  >
                    {{ item.note }}
                  </span>
                </span>
              </div>
              <div
                v-if="event.attendees"
                class="flex items-start justify-between gap-4 px-4 py-3"
              >
                <span class="shrink-0 text-sm font-normal text-subtle">
                  Attendees
                </span>
                <div class="flex min-w-0 flex-col items-end gap-1">
                  <div v-if="attendees.length" class="flex items-center">
                    <span
                      v-for="(attendee, index) in attendees"
                      :key="attendee.id"
                      class="relative -ml-2 size-6 shrink-0 overflow-hidden rounded-full border-2 border-surface first:ml-0"
                      :style="{
                        zIndex: attendees.length - index,
                        backgroundImage: attendeeGradient(attendee.id),
                      }"
                    >
                      <!-- A photo that fails to load reveals the gradient behind it. -->
                      <img
                        v-if="attendee.avatarUrl"
                        :src="resolveObjectStorageUrl(attendee.avatarUrl)"
                        alt=""
                        class="size-full object-cover"
                        loading="lazy"
                        @error="($event.target as HTMLImageElement).remove()"
                      />
                    </span>
                    <span
                      v-if="registeredCount > attendees.length"
                      class="-ml-2 flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-surface bg-raised"
                      aria-hidden="true"
                    >
                      <UIcon name="i-lucide-plus" class="size-3 text-ink" />
                    </span>
                  </div>
                  <span
                    v-if="!registeredCount"
                    class="text-right text-sm text-ink"
                  >
                    Be the first to&nbsp;join
                  </span>
                  <span v-else class="text-right text-sm text-ink">
                    {{ registeredCount }}
                    {{ registeredCount === 1 ? 'person is' : 'people are' }}
                    going
                  </span>
                </div>
              </div>
              <div
                v-if="organizer?.name"
                class="flex items-center justify-between gap-4 px-4 py-3"
              >
                <span class="shrink-0 text-sm font-normal text-subtle">
                  Organizer
                </span>
                <component
                  :is="organizer.slug ? 'a' : 'div'"
                  :href="
                    organizer.slug
                      ? ROUTES.COMMUNITY.PUBLIC(organizer.slug)
                      : undefined
                  "
                  :target="organizer.slug ? '_blank' : undefined"
                  class="relative flex min-w-0 items-center justify-end gap-2"
                  :class="organizer.slug && 'text-ink hover:text-ink/80'"
                >
                  <UAvatar
                    width="48"
                    height="48"
                    :src="
                      resolveObjectStorageUrl(organizer.logoUrl) || undefined
                    "
                    :alt="organizer.name"
                    icon="i-lucide-users"
                    :ui="{
                      root: 'size-6 bg-raised',
                      icon: 'size-3 text-subtle',
                    }"
                  />
                  <span class="text-right text-sm text-ink">
                    {{ organizer.name }}
                  </span>
                  <UIcon
                    v-if="organizer.slug"
                    name="i-lucide-external-link"
                    class="absolute top-1/2 left-full ml-1 size-4 -translate-y-1/2 text-subtle"
                    aria-hidden="true"
                  />
                </component>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        v-else
        class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-6 py-13 text-center"
        :class="isPage ? 'sm:px-8 lg:px-16' : ''"
      >
        <UIcon
          v-if="registrationStatus === 'waitlisted'"
          name="i-lucide-hourglass"
          class="size-23 text-ink"
        />
        <UIcon
          v-else
          name="i-material-symbols:verified"
          class="size-23 text-green"
        />
        <div class="flex w-full max-w-88 flex-col items-center gap-4">
          <p
            v-if="registrationStatus === 'waitlisted'"
            class="text-xl font-medium leading-[1.35] tracking-[2px] uppercase text-ink"
          >
            The event is&nbsp;full.
          </p>
          <p
            v-else
            class="text-xl font-medium leading-[1.35] tracking-[2px] uppercase text-green"
          >
            We'll see you there.
          </p>
          <p class="text-sm leading-normal text-ink">
            <template v-if="registrationStatus === 'waitlisted'">
              You are on the waitlist for
              <span class="font-bold">{{ event.title }}.</span>
              We'll email you if the organizer gives you a&nbsp;spot.
            </template>
            <template v-else-if="registrationStatus === 'pending'">
              Your registration for
              <span class="font-bold">{{ event.title }}</span>
              is waiting for organizer approval.
            </template>
            <template v-else>
              You're registered for
              <span class="font-bold">{{ event.title }}.</span>
              We'll send you a reminder before the event.
            </template>
          </p>
        </div>
      </div>

      <div
        v-if="isPage || step !== 'success' || canAddToGoogleCalendar"
        class="shrink-0"
        :class="
          isPage
            ? 'border-t border-line px-6 py-4 sm:px-8 lg:px-16'
            : 'border-t-2 border-raised px-6 py-4'
        "
      >
        <div
          class="flex w-full"
          :class="
            isPage
              ? 'mx-auto max-w-120 flex-col items-center gap-4 sm:max-w-md'
              : 'flex-wrap items-center justify-end gap-2'
          "
        >
          <template v-if="step !== 'success'">
            <UButton
              v-if="!isPage && organizerCardUrl"
              label="Contact Organizer"
              color="neutral"
              :href="organizerCardUrl"
              target="_blank"
              class="h-13 cursor-pointer rounded-full bg-raised px-5 text-sm font-medium text-ink hover:bg-line"
            />
            <UButton
              v-if="registrationBlock === 'past' && event.recordingUrl"
              label="Watch Recording"
              color="neutral"
              :href="event.recordingUrl"
              target="_blank"
              :block="isPage"
              class="h-13 cursor-pointer justify-center rounded-full bg-ink px-8 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            />
            <UButton
              v-else-if="registrationBlock"
              :label="
                registrationBlock === 'past'
                  ? 'Event ended'
                  : registrationBlock === 'full'
                    ? 'Event full'
                    : registrationBlock === 'invite_only'
                      ? 'Invite only'
                      : 'Registration closed'
              "
              color="neutral"
              disabled
              class="h-13 justify-center rounded-full bg-ink/10 px-5 text-sm font-medium text-ink/50 disabled:bg-ink/10 disabled:opacity-100"
              :class="isPage && 'w-full'"
            />
            <UButton
              v-else-if="step === 'confirm'"
              color="neutral"
              :block="isPage"
              class="h-13 cursor-pointer justify-center rounded-full bg-ink px-8 text-sm hover:bg-ink/90"
              :ui="{
                base: 'flex-col gap-0.5',
                label:
                  'flex flex-col items-center gap-0.5 whitespace-normal text-center',
              }"
              @click="startRegister"
            >
              <span class="text-sm font-medium leading-[1.1] text-ink-inverse">
                {{ registerLabel }}
              </span>
              <span
                v-if="spotsLabel && intent !== 'walk_in'"
                class="text-[0.6875rem] font-semibold tracking-[0.55px] text-danger-ink"
              >
                {{ spotsLabel }}
              </span>
            </UButton>
            <UButton
              v-else
              label="Registering..."
              color="neutral"
              loading
              class="h-13 justify-center rounded-full bg-ink/10 px-5 text-sm font-medium text-ink/50 disabled:bg-ink/10 disabled:opacity-100"
              :class="isPage && 'w-full'"
            />
            <a
              v-if="isPage && organizerCardUrl"
              :href="organizerCardUrl"
              target="_blank"
              class="text-sm font-medium text-ink underline underline-offset-4 hover:text-ink/80"
            >
              Contact Organizer
            </a>
          </template>
          <UButton
            v-else-if="canAddToGoogleCalendar"
            label="Add to Google Calendar"
            :avatar="{ src: '/images/google-calendar-icon.svg', alt: '' }"
            :ui="{ leadingAvatar: 'rounded-none bg-transparent' }"
            color="neutral"
            :loading="addingEventId === event.id"
            class="h-13 w-full cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="void addToGoogleCalendar(event.id)"
          />
          <UiPoweredByLaPersona v-if="isPage && step === 'success'" />
        </div>
      </div>
    </template>
  </div>
</template>
