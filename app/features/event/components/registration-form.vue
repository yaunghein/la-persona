<script setup lang="ts">
import {
  clearEventFormDraft,
  eventFormDraftKey,
} from '~/features/event/utils/event-form-draft';
import type { FormField } from '~~/shared/contracts/form';
import {
  revealField,
  withoutRemovedPicks,
  type FormAnswerValue,
} from '~/features/form/utils/form-answers';

const props = withDefaults(
  defineProps<{
    event: {
      id: string;
      title: string;
      fields: FormField[];
      updatedAt: string;
      approvalMode: 'everyone' | 'manual';
    };
    organizerName: string;
    organizerLogoUrl: string | null;
    isWalkIn: boolean;
    /** The event is full (or people wait), so this joins the waitlist. */
    isWaitlist?: boolean;
    /** The signed-in visitor; their email is locked to the account. */
    account: { name: string; email: string } | null;
    variant?: 'page' | 'slideover';
  }>(),
  { variant: 'page' }
);

const emit = defineEmits<{
  registered: [status: string];
  /** Registration closed or filled up while they were on the form. */
  blocked: [];
  cancel: [];
}>();

const toast = useToast();
const { mutateAsync: registerForEvent } = useRegisterForEventMutation();
const { mutateAsync: submitEventForm } = useSubmitEventFormMutation();

const BLOCKED_CODES = [
  'event_full',
  'registration_closed',
  'registration_past',
  'registration_invite_only',
];

const storageKey = computed(() => eventFormDraftKey(props.event.id));
const name = ref(props.account?.name ?? '');
const email = ref(props.account?.email ?? '');
const answers = ref<Record<string, FormAnswerValue>>(
  Object.fromEntries(
    props.event.fields.map((field) => [field.id, emptyFormAnswer(field)])
  )
);
const fieldErrors = ref<Record<string, string>>({});
const isSubmitting = ref(false);
const isStale = ref(false);
const turnstileToken = ref<string | null>(null);
const turnstileWidget = ref<{ reset: () => void }>();
const step = defineModel<'form' | 'community' | 'sent'>('step', {
  required: true,
});
const sentAt = ref(0);
// A fixed name or email drops its message; question answers do the same in FormAnswerFields.
watch(name, () => delete fieldErrors.value.name);
watch(email, () => delete fieldErrors.value.email);
const {
  sections,
  index: sectionIndex,
  current: currentSection,
  isFirst,
  isLast,
  progress,
  goTo,
  next,
  showField,
} = useFormSections(() => props.event.fields, {
  topId: 'event-registration-form',
});

const submitLabel = computed(() => {
  if (props.isWalkIn) return 'Register as Walk-in';
  if (!props.account) return 'Continue';
  if (props.isWaitlist) return 'Join the Waitlist';
  return props.event.approvalMode === 'manual'
    ? 'Request to Join the Event'
    : 'Register';
});

const inputUi = {
  base: 'h-12 rounded-[4px] border-line bg-raised text-sm font-medium text-ink placeholder:font-normal placeholder:text-subtle/50 disabled:opacity-60 sm:text-base',
};
const formFieldUi = {
  label: 'text-base leading-normal font-semibold text-ink sm:text-lg',
  container: 'mt-4',
  error: 'mt-2 text-sm',
};

onMounted(() => {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(storageKey.value) || '{}'
    ) as {
      name?: string;
      email?: string;
      answers?: Record<string, FormAnswerValue>;
      sentAt?: number;
      section?: number;
    };
    if (saved.name) name.value = saved.name;
    if (saved.email && !props.account) email.value = saved.email;
    for (const field of props.event.fields) {
      if (saved.answers?.[field.id] !== undefined) {
        answers.value[field.id] = withoutRemovedPicks(
          field,
          saved.answers[field.id]
        );
      }
    }
    if (saved.sentAt) sentAt.value = saved.sentAt;
    if (saved.section) {
      sectionIndex.value = Math.min(saved.section, sections.value.length - 1);
    }
  } catch {
    // A corrupt or unreadable saved draft just starts the form empty.
  }
  // A later step needs a filled form; a shared or stale URL starts over.
  if (
    step.value !== 'form' &&
    (props.account || Object.keys(ownFieldErrors()).length)
  ) {
    step.value = 'form';
  }
});

watch(
  [name, email, answers, sentAt, sectionIndex],
  () => {
    try {
      sessionStorage.setItem(
        storageKey.value,
        JSON.stringify({
          name: name.value,
          email: email.value,
          answers: answers.value,
          sentAt: sentAt.value,
          section: sectionIndex.value,
        })
      );
    } catch {
      // Private mode: the form still works, it just won't restore.
    }
  },
  { deep: true }
);

function ownFieldErrors() {
  const errors: Record<string, string> = formAnswerErrors(
    props.event.fields,
    answers.value
  );
  if (!name.value.trim()) errors.name = 'Enter your name.';
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) {
    errors.email = 'Enter a valid email.';
  }
  return errors;
}

async function scrollToFirstError() {
  const firstId = [
    'name',
    'email',
    ...props.event.fields.map((f) => f.id),
  ].find((id) => fieldErrors.value[id]);
  if (!firstId) return;
  showField(firstId);
  await nextTick();
  revealField(firstId);
}

function answerPayload() {
  return Object.fromEntries(
    Object.entries(answers.value).filter(
      ([, value]) => !isBlankFormAnswer(value)
    )
  );
}

function showSubmitError(error: unknown) {
  const code = apiErrorCode(error);
  if (code === 'event_changed') {
    step.value = 'form';
    isStale.value = true;
  } else if (code === 'validation_failed') {
    step.value = 'form';
    fieldErrors.value = Object.fromEntries(
      apiErrorDetails(error).map((detail) => [
        // `fieldId` or `fieldId.number` (phone): the question is the first part.
        detail.field.split('.')[0]!,
        detail.message,
      ])
    );
    scrollToFirstError();
  } else {
    toast.add({
      title: 'Could not register',
      description: apiErrorMessage(error),
      color: 'error',
    });
    if (code && BLOCKED_CODES.includes(code)) emit('blocked');
  }
}

async function sendLink() {
  const token = await until(turnstileToken).toBeTruthy({ timeout: 30_000 });
  if (!token) {
    document.getElementById('bot-check')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    return false;
  }
  turnstileToken.value = null;
  try {
    await submitEventForm({
      eventId: props.event.id,
      name: name.value.trim(),
      email: email.value.trim().toLowerCase(),
      answers: answerPayload(),
      version: props.event.updatedAt,
      source: props.isWalkIn ? 'walk_in' : 'online',
      turnstileToken: token,
    });
  } finally {
    // Tokens are single-use, so fetch a fresh one for a retry or resend.
    turnstileWidget.value?.reset();
  }
  sentAt.value = Date.now();
  return true;
}

async function submit() {
  if (isSubmitting.value) return;
  if (!isLast.value) {
    const sectionErrors = next(ownFieldErrors());
    if (sectionErrors) {
      fieldErrors.value = sectionErrors;
      scrollToFirstError();
    }
    return;
  }
  fieldErrors.value = ownFieldErrors();
  if (Object.keys(fieldErrors.value).length) {
    scrollToFirstError();
    return;
  }

  if (!props.account) {
    step.value = 'community';
    return;
  }

  isSubmitting.value = true;
  try {
    const result = await registerForEvent({
      eventId: props.event.id,
      isWalkIn: props.isWalkIn,
      body: {
        name: name.value.trim(),
        answers: answerPayload(),
        version: props.event.updatedAt,
      },
    });
    clearEventFormDraft(props.event.id);
    emit('registered', result.status);
  } catch (error) {
    showSubmitError(error);
  } finally {
    isSubmitting.value = false;
  }
}

async function sendVerification() {
  if (isSubmitting.value) return;
  isSubmitting.value = true;
  try {
    // The draft stays so Resend still has the answers after a refresh.
    if (await sendLink()) step.value = 'sent';
  } catch (error) {
    showSubmitError(error);
  } finally {
    isSubmitting.value = false;
  }
}

async function resend() {
  isSubmitting.value = true;
  try {
    if (await sendLink()) {
      toast.add({ title: 'Link sent again', color: 'success' });
    }
  } catch (error) {
    showSubmitError(error);
  } finally {
    isSubmitting.value = false;
  }
}

function reloadPage() {
  window.location.reload();
}
</script>

<template>
  <div
    class="flex h-full min-h-0 flex-col"
    :class="variant === 'page' && 'bg-canvas'"
  >
    <template v-if="step === 'sent'">
      <div class="hide-scrollbar min-h-0 flex-1 overflow-y-auto">
        <UiCheckInbox
          :sent-at="sentAt"
          :sending="isSubmitting"
          :can-resend="!!turnstileToken"
          @resend="resend"
        >
          <FormTurnstileWidget
            id="bot-check"
            ref="turnstileWidget"
            v-model="turnstileToken"
            interaction-only
          />
        </UiCheckInbox>
      </div>
    </template>

    <EventRegisterCommunity
      v-else-if="step === 'community'"
      class="min-h-0 flex-1"
      :organizer-name="organizerName"
      :logo-url="organizerLogoUrl"
      :sending="isSubmitting"
      @send="sendVerification"
      @back="step = 'form'"
    >
      <FormTurnstileWidget
        id="bot-check"
        ref="turnstileWidget"
        v-model="turnstileToken"
        interaction-only
      />
    </EventRegisterCommunity>

    <template v-else>
      <div
        class="hide-scrollbar min-h-0 flex-1 overflow-y-auto p-6"
        :class="variant === 'page' && 'sm:p-8 lg:px-16 lg:py-10'"
      >
        <form
          id="event-registration-form"
          class="mx-auto flex w-full max-w-120 flex-col gap-8 sm:max-w-md"
          novalidate
          @submit.prevent="submit"
        >
          <div
            v-if="isStale"
            class="flex flex-col gap-3 rounded-lg bg-raised p-4"
            role="alert"
          >
            <p class="text-sm text-ink">
              This event was just updated. Please refresh. Your answers will
              stay&nbsp;filled&nbsp;in.
            </p>
            <UButton
              label="Refresh"
              leading-icon="i-lucide-refresh-cw"
              color="neutral"
              class="h-10 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
              @click="reloadPage"
            />
          </div>

          <header v-if="isFirst" class="flex flex-col gap-6">
            <h1
              class="text-[1.75rem] font-medium leading-tight tracking-[0.175rem] uppercase text-ink sm:text-[2rem]"
            >
              Register for this&nbsp;event
            </h1>
            <p class="text-sm leading-normal text-subtle sm:text-base">
              Fill in your details to reserve your&nbsp;spot.
            </p>
          </header>

          <section class="flex flex-col gap-8">
            <template v-if="isFirst">
              <UFormField
                id="field-name"
                label="Full name"
                required
                :error="fieldErrors.name"
                :ui="formFieldUi"
              >
                <UInput
                  v-model="name"
                  autocomplete="name"
                  class="w-full"
                  :ui="inputUi"
                />
              </UFormField>
              <UFormField
                id="field-email"
                label="Email address"
                required
                :help="
                  account
                    ? 'The email of the account you’re signed in\u00a0with.'
                    : 'We’ll send your registration confirmation to this\u00a0email.'
                "
                :error="fieldErrors.email"
                :ui="{
                  ...formFieldUi,
                  help: 'mt-3 text-sm font-medium text-ink/50',
                }"
              >
                <UInput
                  v-model="email"
                  type="email"
                  autocomplete="email"
                  :disabled="!!account"
                  class="w-full"
                  :ui="inputUi"
                />
              </UFormField>
            </template>

            <template v-if="currentSection.fields.length">
              <hr v-if="isFirst" class="border-line" />
              <FormAnswerFields
                :key="sectionIndex"
                v-model="answers"
                :fields="currentSection.fields"
                :section="isFirst ? undefined : currentSection"
                :errors="fieldErrors"
                :uploading-field-ids="[]"
              />
            </template>
          </section>

          <p
            v-if="!account && isLast"
            class="text-sm leading-normal text-subtle"
          >
            By creating a La Persona account, you agree to our
            <NuxtLink
              href="/privacy-policy"
              class="whitespace-nowrap text-ink underline underline-offset-2"
              >E-sign Consent</NuxtLink
            >
            and
            <NuxtLink
              href="/privacy-policy"
              class="whitespace-nowrap text-ink underline underline-offset-2"
              >User Agreement</NuxtLink
            >.
          </p>

          <div class="flex flex-col items-center gap-4">
            <FormProgressBar
              v-if="sections.length > 1"
              :value="progress"
              :label="`Page ${sectionIndex + 1} of ${sections.length}`"
              :submitting="isSubmitting"
            />
            <UButton
              type="submit"
              :label="isLast ? submitLabel : 'Next'"
              color="neutral"
              block
              :loading="isSubmitting"
              class="h-12 cursor-pointer justify-center rounded-full border-[0.5px] border-ink/10 bg-ink px-5 text-sm font-bold text-ink-inverse hover:bg-ink/90"
            />
            <button
              type="button"
              class="cursor-pointer text-sm font-medium text-ink underline underline-offset-4 hover:text-ink/80"
              @click="isFirst ? emit('cancel') : goTo(sectionIndex - 1)"
            >
              {{ isFirst ? 'Cancel' : 'Back' }}
            </button>
          </div>
        </form>
      </div>
    </template>
  </div>
</template>
