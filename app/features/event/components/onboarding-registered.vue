<script setup lang="ts">
import { Application } from '@splinetool/runtime';
import { applyCombinedCardToSpline } from '~/features/card/utils/spline-card';

const props = defineProps<{
  eventTitle?: string | null;
  registrationStatus: 'registered' | 'pending' | 'waitlisted';
  /** They confirmed through the magic link just now. */
  isEmailVerified?: boolean;
  canAddToGoogleCalendar?: boolean;
  addingToGoogleCalendar?: boolean;
  isAddedToGoogleCalendar?: boolean;
  firstName?: string | null;
  lastName?: string | null;
  position?: string | null;
  phone?: string | null;
  phoneCountryCode?: string | null;
  email?: string | null;
  website?: string | null;
  /** `undefined` while the card is still loading; `null` when it has no scene. */
  splineUrl?: string | null;
  joinedAt?: string | null;
  /** Online events: the attendee's personal join link page. */
  joinPath?: string | null;
  /** Online events, after they end, when the organizer shared it. */
  recordingUrl?: string | null;
  hasEnded?: boolean;
  /** Waitlisted until the event ends; registered until it starts. */
  canCancel?: boolean;
  isCancelling?: boolean;
}>();

const emit = defineEmits<{
  addToGoogleCalendar: [];
  cancel: [];
}>();

const isCancelConfirmOpen = ref(false);
function openCancelConfirm() {
  isCancelConfirmOpen.value = true;
}
const isWaitlisted = computed(() => props.registrationStatus === 'waitlisted');

// The modal stays open while the request runs, and closes once it's done.
watch(
  () => props.isCancelling,
  (isCancelling, wasCancelling) => {
    if (wasCancelling && !isCancelling) isCancelConfirmOpen.value = false;
  }
);

const colorMode = useColorMode();
const pageMode = usePageMode();
const canvasEl = ref<HTMLCanvasElement | null>(null);
const splineLoading = ref(false);
const splineFailed = ref(false);
let splineApp: Application | null = null;

const cardFields = computed(() => ({
  firstName: props.firstName,
  lastName: props.lastName,
  position: props.position,
  phone: props.phone,
  phoneCountryCode: props.phoneCountryCode,
  email: props.email,
  website: props.website,
  joinedAt: props.joinedAt,
}));

/**
 * Spline needs a hex color, but a themed page's surface is an oklch() token:
 * read the computed color, then let a 1px canvas convert it.
 */
function surfaceHex(host: HTMLElement) {
  const probe = document.createElement('div');
  probe.className = 'bg-surface';
  host.append(probe);
  const color = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return '#171717';
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return `#${[red, green, blue]
    .map((channel) => (channel ?? 0).toString(16).padStart(2, '0'))
    .join('')}`;
}

function applyVariables() {
  if (!splineApp || !canvasEl.value?.parentElement) return;
  splineApp.setBackgroundColor(surfaceHex(canvasEl.value.parentElement));
  applyCombinedCardToSpline(splineApp, cardFields.value);
}

function disposeSpline() {
  splineApp?.dispose();
  splineApp = null;
}

async function loadSpline() {
  const url = props.splineUrl?.trim();
  if (!import.meta.client || !url) {
    splineFailed.value = !url;
    return;
  }

  await nextTick();
  const canvas = canvasEl.value;
  if (!canvas) return;

  disposeSpline();
  splineLoading.value = true;
  splineFailed.value = false;
  const spline = new Application(canvas);
  splineApp = spline;

  try {
    await spline.load(`${url}?v=${Date.now()}`);
    applyVariables();
  } catch {
    splineFailed.value = true;
    disposeSpline();
  } finally {
    splineLoading.value = false;
  }
}

// The body's theme classes change after render, so read the surface on the next frame.
watch([cardFields, () => pageMode.value ?? colorMode.value], () =>
  requestAnimationFrame(applyVariables)
);
watch(
  () => props.splineUrl,
  () => loadSpline()
);

onMounted(loadSpline);
onBeforeUnmount(disposeSpline);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <p
      class="shrink-0 border-b border-line px-2.5 py-6 text-center text-sm font-bold leading-[1.1] text-ink"
    >
      {{
        registrationStatus === 'pending'
          ? 'Request sent'
          : isWaitlisted
            ? "You're on the waitlist"
            : "You're all set"
      }}
    </p>

    <div class="flex min-h-0 flex-1 flex-col overflow-x-hidden">
      <div
        class="flex shrink-0 flex-col items-center justify-center gap-2.5 px-6 pt-13 text-center"
      >
        <template v-if="registrationStatus === 'pending'">
          <UIcon name="i-lucide-hourglass" class="size-23 text-ink" />
          <div class="flex w-full max-w-82 flex-col items-center gap-4">
            <p
              class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
            >
              Almost&nbsp;there.
            </p>
            <p class="text-sm leading-normal text-ink">
              {{
                isEmailVerified
                  ? 'Your email has been verified and your request to join'
                  : 'Your request to join'
              }}
              <span class="font-bold">{{ eventTitle }}</span>
              has been sent. We'll email you once the organizer
              approves&nbsp;it.
            </p>
          </div>
        </template>
        <template v-else-if="isWaitlisted">
          <UIcon name="i-lucide-hourglass" class="size-23 text-ink" />
          <div class="flex w-full max-w-82 flex-col items-center gap-4">
            <p
              class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
            >
              <template v-if="hasEnded">This event has&nbsp;ended.</template>
              <template v-else>The event is&nbsp;full.</template>
            </p>
            <p v-if="hasEnded" class="text-sm leading-normal text-ink">
              No spot opened for you this time. Thanks for your&nbsp;interest.
            </p>
            <p v-else class="text-sm leading-normal text-ink">
              {{
                isEmailVerified
                  ? 'Your email has been verified and you are on the waitlist for'
                  : 'You are on the waitlist for'
              }}
              <span class="font-bold">{{ eventTitle }}.</span>
              We'll email you if the organizer gives you a&nbsp;spot.
            </p>
          </div>
        </template>
        <template v-else>
          <UIcon
            name="i-material-symbols:verified"
            class="size-23 text-green"
          />
          <div class="flex w-full max-w-82 flex-col items-center gap-4">
            <p
              class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-green"
            >
              <template v-if="hasEnded">Thanks for&nbsp;registering.</template>
              <template v-else>We'll see you&nbsp;there.</template>
            </p>
            <p v-if="hasEnded" class="text-sm leading-normal text-ink">
              This event has&nbsp;ended.
              <template v-if="recordingUrl">
                The recording is ready to&nbsp;watch.
              </template>
            </p>
            <p v-else class="text-sm leading-normal text-ink">
              {{
                isEmailVerified
                  ? 'Your email has been verified and your registration is confirmed.'
                  : 'Your registration is confirmed.'
              }}
              <template v-if="joinPath">
                We'll email you the join link again before it&nbsp;starts.
              </template>
              <template v-else>We look forward to seeing&nbsp;you!</template>
            </p>
          </div>
        </template>
      </div>

      <div class="relative min-h-80 w-full flex-1 overflow-y-clip">
        <div
          class="absolute top-1/2 left-1/2 size-[200%] -translate-x-1/2 -translate-y-1/2 sm:size-full"
        >
          <canvas
            v-show="splineUrl && !splineFailed"
            ref="canvasEl"
            class="absolute inset-0 size-full"
          />
        </div>
        <div
          v-if="splineLoading || splineUrl === undefined"
          class="absolute inset-0 flex items-center justify-center"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="size-6 animate-spin text-subtle"
          />
        </div>
        <p
          v-else-if="!splineUrl || splineFailed"
          class="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-subtle"
        >
          This community card scene is not ready&nbsp;yet.
        </p>
      </div>
    </div>

    <UiConfirmDeleteModal
      v-model:open="isCancelConfirmOpen"
      :title="
        isWaitlisted ? 'Leave the waitlist?' : 'Cancel your registration?'
      "
      :confirm-label="isWaitlisted ? 'Leave Waitlist' : 'Cancel Registration'"
      :pending="isCancelling"
      @confirm="emit('cancel')"
    >
      <template v-if="isWaitlisted">
        You won't get a spot at
        <span class="font-medium text-ink">{{ eventTitle }}</span> if one opens.
        You can join the waitlist again later, at the back of the&nbsp;line.
      </template>
      <template v-else>
        Your spot at
        <span class="font-medium text-ink">{{ eventTitle }}</span> goes to
        someone else. If the event fills up, you may not get it&nbsp;back.
      </template>
    </UiConfirmDeleteModal>

    <div class="shrink-0 border-t border-line px-6 py-4 sm:px-8 lg:px-16">
      <div
        class="mx-auto flex w-full max-w-120 flex-col items-center gap-4 sm:max-w-112"
      >
        <UButton
          v-if="recordingUrl"
          label="Watch Recording"
          color="neutral"
          block
          :href="recordingUrl"
          target="_blank"
          class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        />
        <UButton
          v-else-if="joinPath && !hasEnded"
          label="Join Event"
          color="neutral"
          block
          :to="joinPath"
          class="h-13 cursor-pointer justify-center rounded-full bg-raised px-5 text-sm font-medium text-ink hover:bg-line"
        />
        <UButton
          v-if="canAddToGoogleCalendar"
          :label="
            isAddedToGoogleCalendar
              ? 'Added to Google Calendar'
              : 'Add to Google Calendar'
          "
          :avatar="{ src: '/images/google-calendar-icon.svg', alt: '' }"
          :ui="{ leadingAvatar: 'rounded-none bg-transparent' }"
          color="neutral"
          block
          :loading="addingToGoogleCalendar"
          :disabled="isAddedToGoogleCalendar"
          class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('addToGoogleCalendar')"
        />
        <UButton
          v-if="canCancel"
          :label="isWaitlisted ? 'Leave Waitlist' : 'Cancel Registration'"
          color="neutral"
          variant="link"
          class="cursor-pointer text-sm font-medium text-ink underline underline-offset-4 hover:text-ink/80"
          @click="openCancelConfirm"
        />
        <UiPoweredByLaPersona />
      </div>
    </div>
  </div>
</template>
