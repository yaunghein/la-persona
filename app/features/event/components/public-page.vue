<script setup lang="ts">
import { clearEventFormDraft } from '~/features/event/utils/event-form-draft';
import { eventPlace, type PublicEventDTO } from '~~/shared/contracts/event';
import {
  checkInPhase,
  eventPhase,
  joinsWaitlist,
  registrationBlockReason,
} from '~~/shared/utils/event-datetime';
import type { RegistrationIntent } from '~~/shared/utils/event-flow';
import { ROUTES } from '~~/shared/utils/routes';

const props = withDefaults(
  defineProps<{
    intent?: RegistrationIntent;
  }>(),
  { intent: 'public' }
);

const route = useRoute();
const router = useRouter();
const eventId = computed(() => String(route.params.eventId || ''));

const { data: session } = await authClient.useSession(useFetch);

const {
  data: event,
  pending,
  error,
  refresh,
} = await useFetch<PublicEventDTO>(() => `/api/public/events/${eventId.value}`);

usePageTheme(() => event.value?.theme);

if (props.intent === 'walk_in') {
  // Online events have no door.
  const phase =
    event.value && event.value.format === 'in_person'
      ? checkInPhase(
          event.value.startsAt,
          event.value.endsAt,
          event.value.timeZone
        )
      : 'before';
  if (phase !== 'live') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Page not found',
    });
  }
}

const hasEnded = computed(
  () => !!event.value && new Date(event.value.endsAt).getTime() < Date.now()
);

function eventPath() {
  return props.intent === 'walk_in'
    ? ROUTES.EVENTS.WALK_IN(eventId.value)
    : ROUTES.EVENTS.PUBLIC(eventId.value);
}

usePageSeo({
  title: () =>
    event.value?.title || (error.value ? 'Event not found' : 'Event'),
  description: () => {
    if (!event.value) return null;
    const { organizer, description } = event.value;
    return truncateSeoText(
      [
        eventPlace(event.value),
        organizer?.name && `Hosted by ${organizer.name}`,
        description || 'Register on LA PERSONA.',
      ]
        .filter(Boolean)
        .join(' • ')
    );
  },
  image: () => resolveObjectStorageUrl(event.value?.coverUrl),
  imageAlt: () => event.value?.title,
});

useInAppBrowserPreview(() => {
  if (!event.value) return null;
  const { coverUrl, title, description } = event.value;
  return {
    heading: 'Register for This Event in Your\u00a0Browser',
    item: {
      imageUrl: resolveObjectStorageUrl(coverUrl) || null,
      title,
      description: description ? truncateSeoText(description, 100) : null,
    },
  };
});

const orgSlug = computed(() => event.value?.organizer?.slug || '');
const viewer = computed(() => event.value?.viewer ?? null);
const account = computed(() =>
  session.value
    ? { name: session.value.user.name, email: session.value.user.email }
    : null
);

// Registered members land on the same "You're all set" screen as the register flow.
const registeredStatus = computed(() => {
  const status = viewer.value?.viewerRegistrationStatus ?? 'none';
  if (status === 'none' || status === 'declined' || !viewer.value?.cardSlug) {
    return null;
  }
  return status === 'pending' || status === 'waitlisted'
    ? status
    : 'registered';
});
const canCancel = computed(() => {
  if (!event.value) return false;
  const phase = eventPhase(event.value.startsAt, event.value.endsAt);
  if (registeredStatus.value === 'waitlisted') return phase !== 'past';
  return (
    viewer.value?.viewerRegistrationStatus === 'registered' &&
    phase === 'before'
  );
});
const toast = useToast();
const { mutate: cancelRegistration, isPending: isCancelling } =
  useCancelRegistrationMutation();
function cancelOwnRegistration() {
  const wasWaitlisted = registeredStatus.value === 'waitlisted';
  cancelRegistration(eventId.value, {
    onSuccess: async () => {
      await refresh();
      toast.add({
        title: wasWaitlisted
          ? 'You left the waitlist'
          : 'Your registration is cancelled',
        color: 'success',
      });
    },
    onError: (cancelError) =>
      toast.add({
        title: 'Could not cancel',
        description: apiErrorMessage(cancelError),
        color: 'error',
      }),
  });
}
// Server-side fetches carry no session cookie, so load the private card in the browser only.
const isMounted = useMounted();
const { data: viewerCard } = useCardQuery(() =>
  isMounted.value && registeredStatus.value ? viewer.value?.cardSlug || '' : ''
);
const {
  canAdd: canAddToGoogleCalendar,
  isAdding: isAddingToGoogleCalendar,
  isAdded: isAddedToGoogleCalendar,
  add: addToGoogleCalendar,
} = useRegisteredEventCalendar({
  eventId,
  orgSlug,
  endsAt: () => event.value?.endsAt,
  isRegistered: () => registeredStatus.value === 'registered',
  returnPath: () => eventPath(),
});

const registrationBlock = computed(() => {
  if (!event.value) return null;
  const block = registrationBlockReason({
    startsAt: event.value.startsAt,
    endsAt: event.value.endsAt,
    registrationMode: event.value.registrationMode,
    registrationClosesAt: event.value.registrationClosesAt,
    capacity: event.value.capacity,
    registeredCount: event.value.registeredCount,
    waitlistEnabled: props.intent !== 'walk_in' && event.value.waitlistEnabled,
  });
  if (
    props.intent === 'walk_in' &&
    (block === 'closed' || block === 'invite_only')
  ) {
    return null;
  }
  return block;
});

const isWaitlistRegistration = computed(
  () =>
    !!event.value &&
    props.intent !== 'walk_in' &&
    joinsWaitlist({
      capacity: event.value.capacity,
      registeredCount: event.value.registeredCount,
      waitlistEnabled: event.value.waitlistEnabled,
      hasWaitlist: event.value.hasWaitlist,
    })
);

// Members with nothing to answer register in one tap; everyone else gets the form.
const canRegister = computed(
  () =>
    registrationBlock.value === null &&
    !!viewer.value?.isMember &&
    !event.value?.fields.length
);
// In the URL so a refresh keeps the step.
const registrationStep = computed(() => {
  const step = route.query.step;
  return step === 'form' || step === 'community' || step === 'sent'
    ? step
    : null;
});
function setRegistrationStep(step: 'form' | 'community' | 'sent' | null) {
  router.replace({ query: { ...route.query, step: step ?? undefined } });
}

// However they got registered (here, or via the email link in another tab),
// the form's saved answers and step are done.
watch([isMounted, registeredStatus], () => {
  if (!isMounted.value || !registeredStatus.value) return;
  clearEventFormDraft(eventId.value);
  if (registrationStep.value) setRegistrationStep(null);
});
// Why the form sent before signing in couldn't become a registration.
const missedMessage = ref<string | null>(null);
// They arrived from the magic link, so the success screen also confirms their email.
const isEmailVerified = ref(false);

const { mutate: confirmRegistration, isPending: isConfirming } =
  useRegisterForEventMutation();

// The magic link brings them back signed in; their saved form registers them now.
watch(
  [isMounted, viewer],
  () => {
    if (
      !isMounted.value ||
      !viewer.value?.hasRegistrationRequest ||
      isConfirming.value ||
      missedMessage.value
    ) {
      return;
    }
    confirmRegistration(
      { eventId: eventId.value, isWalkIn: props.intent === 'walk_in' },
      {
        onSuccess: () => {
          isEmailVerified.value = true;
          refresh();
        },
        onError: (confirmError) => {
          missedMessage.value = apiErrorMessage(
            confirmError,
            'Your registration could not be completed.'
          );
          refresh();
        },
      }
    );
  },
  { immediate: true }
);

function onRegister() {
  if (registrationBlock.value) return;
  if (canRegister.value) {
    refresh();
    return;
  }
  setRegistrationStep('form');
}

function onRegistered() {
  setRegistrationStep(null);
  refresh();
}

function onBlocked() {
  setRegistrationStep(null);
  refresh();
}
</script>

<template>
  <div class="flex h-dvh overflow-hidden bg-surface">
    <div class="flex h-full min-h-0 w-full flex-col bg-surface">
      <div v-if="pending" class="flex flex-1 items-center justify-center">
        <UIcon
          name="i-lucide-loader-circle"
          class="size-6 animate-spin text-subtle"
        />
      </div>

      <div
        v-else-if="error || !event"
        class="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
      >
        <p class="text-sm text-subtle">
          {{ apiErrorMessage(error, 'This event could not be found.') }}
        </p>
      </div>

      <div
        v-else-if="isConfirming"
        class="flex flex-1 flex-col items-center justify-center gap-3"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-8 animate-spin text-ink"
        />
        <p class="text-sm text-subtle">Confirming your registration...</p>
      </div>

      <div
        v-else-if="missedMessage && !registeredStatus"
        class="flex min-h-0 flex-1 flex-col"
      >
        <div class="hide-scrollbar min-h-0 flex-1 overflow-y-auto">
          <div
            class="mx-auto flex w-full max-w-120 flex-col items-center gap-2.5 px-6 py-13 text-center sm:max-w-md"
          >
            <UIcon name="i-lucide-calendar-x" class="size-23 text-subtle" />
            <div class="flex w-full max-w-82 flex-col items-center gap-4">
              <p
                class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
              >
                Sorry, you missed&nbsp;it
              </p>
              <p class="text-sm leading-normal text-ink">
                {{ missedMessage }} Your registration for
                <span class="font-bold">{{ event.title }}</span>
                wasn't&nbsp;completed.
              </p>
            </div>
          </div>
        </div>
        <div class="shrink-0 border-t border-line px-6 py-4 sm:px-8 lg:px-16">
          <div
            class="mx-auto flex w-full max-w-120 flex-col items-center gap-4 sm:max-w-md"
          >
            <UButton
              label="Back to Event"
              color="neutral"
              block
              class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
              @click="
                () => {
                  missedMessage = null;
                }
              "
            />
          </div>
        </div>
      </div>

      <EventOnboardingRegistered
        v-else-if="registeredStatus"
        class="min-h-0 flex-1"
        :event-title="event.title"
        :registration-status="registeredStatus"
        :is-email-verified="isEmailVerified"
        :can-add-to-google-calendar="canAddToGoogleCalendar"
        :adding-to-google-calendar="isAddingToGoogleCalendar"
        :is-added-to-google-calendar="isAddedToGoogleCalendar"
        :first-name="viewerCard?.firstName"
        :last-name="viewerCard?.lastName"
        :position="viewerCard?.position"
        :phone="viewerCard?.phone"
        :phone-country-code="viewerCard?.phoneCountryCode"
        :email="viewerCard?.email"
        :website="viewerCard?.website"
        :spline-url="viewerCard?.splineUrl"
        :joined-at="viewerCard?.createdAt"
        :join-path="viewer?.joinPath"
        :recording-url="event.recordingUrl"
        :has-ended="hasEnded"
        :can-cancel="canCancel"
        :is-cancelling="isCancelling"
        @add-to-google-calendar="addToGoogleCalendar()"
        @cancel="cancelOwnRegistration"
      />

      <EventRegistrationForm
        v-else-if="registrationStep && !registrationBlock"
        class="min-h-0 flex-1"
        :step="registrationStep"
        :event="event"
        :organizer-name="event.organizer?.name || 'this community'"
        :organizer-logo-url="event.organizer?.logoUrl ?? null"
        :is-walk-in="intent === 'walk_in'"
        :is-waitlist="isWaitlistRegistration"
        :account="account"
        @registered="onRegistered"
        @blocked="onBlocked"
        @update:step="setRegistrationStep"
        @cancel="setRegistrationStep(null)"
      />

      <EventRegisterFlow
        v-else
        class="min-h-0 flex-1"
        variant="page"
        :intent="intent"
        :event="event"
        :organizer="event.organizer"
        :organization-slug="orgSlug"
        :can-register="canRegister"
        :is-waitlist="isWaitlistRegistration"
        :viewer-registration-status="viewer?.viewerRegistrationStatus"
        @register="onRegister"
      />
    </div>
  </div>
</template>
