<script setup lang="ts">
import {
  FORM_FILE_CONTENT_TYPES,
  FORM_FILE_MAX_BYTES,
  type FormField,
  type FormUploadTicket,
  type PublicForm,
} from '~~/shared/contracts/form';
import { DEFAULT_PHONE_COUNTRY_CODE } from '~~/shared/utils/phone';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';

type FileAnswer = { key: string; name: string };
type PhoneAnswer = { number: string; countryCode: string };
// UInput with type="number" stores a number, not a string.
type AnswerValue =
  | string
  | number
  | string[]
  | PhoneAnswer
  | FileAnswer
  | undefined;

const route = useRoute();
const sourceId = computed(() => String(route.params.sourceId || ''));

const {
  data: form,
  pending,
  error,
  refresh,
} = await useFetch<PublicForm>(
  () => `/api/public/form-sources/${sourceId.value}`
);

usePageSeo({
  title: () => form.value?.title || 'Form',
  description: () =>
    form.value?.description
      ? truncateSeoText(form.value.description)
      : form.value
        ? `Fill in this form from ${form.value.organization.name} on LA PERSONA.`
        : null,
  noindex: true,
});

const storageKey = computed(() => `lp-form-answers:${sourceId.value}`);
const answers = ref<Record<string, AnswerValue>>({});
const fieldErrors = ref<Record<string, string>>({});
const uploadingFieldIds = ref<string[]>([]);
const isSubmitting = ref(false);
const isSubmitted = ref(false);
const isStale = ref(false);
const turnstileToken = ref<string | null>(null);
const turnstileWidget = ref<{ reset: () => void }>();

const fields = computed(() => form.value?.fields ?? []);
const isCommunity = computed(
  () => form.value?.organization.type === ORGANIZATION_TYPES.COMMUNITY
);

function emptyAnswer(field: FormField): AnswerValue {
  if (field.type === 'checkboxes') return [];
  if (field.type === 'input' && field.inputType === 'phone') {
    return { number: '', countryCode: DEFAULT_PHONE_COUNTRY_CODE };
  }
  if (field.type === 'file') return undefined;
  return '';
}

function readSaved(): Record<string, AnswerValue> {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey.value) || '{}');
  } catch {
    return {};
  }
}

answers.value = Object.fromEntries(
  fields.value.map((field) => [field.id, emptyAnswer(field)])
);

// Answers survive a refresh (e.g. after "this form was updated"), never a submit.
onMounted(() => {
  const saved = readSaved();
  for (const field of fields.value) {
    if (saved[field.id] !== undefined)
      answers.value[field.id] = saved[field.id];
  }

  $fetch(`/api/public/form-sources/${sourceId.value}/views` as string, {
    method: 'POST',
  }).catch(() => {});
});

watch(
  answers,
  (value) => {
    try {
      sessionStorage.setItem(storageKey.value, JSON.stringify(value));
    } catch {
      // Private mode or storage off: the form still works, it just won't restore.
    }
  },
  { deep: true }
);

const phoneAnswer = (field: FormField) =>
  answers.value[field.id] as PhoneAnswer;
const fileAnswer = (field: FormField) =>
  answers.value[field.id] as FileAnswer | undefined;

const inputUi = {
  base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};
const formFieldUi = {
  label: 'text-sm font-medium text-ink',
  description: 'text-sm text-subtle',
  container: 'mt-1.5',
  error: 'mt-2 text-sm',
};

function inputType(field: FormField) {
  if (field.inputType === 'email') return 'email';
  if (field.inputType === 'number') return 'number';
  return 'text';
}

async function uploadFile(field: FormField, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  const contentType = FORM_FILE_CONTENT_TYPES.find(
    (type) => type === file.type
  );
  if (!contentType || file.size > FORM_FILE_MAX_BYTES) {
    fieldErrors.value[field.id] = 'Upload a JPG, PNG, WebP or PDF up to 10 MB.';
    return;
  }

  delete fieldErrors.value[field.id];
  uploadingFieldIds.value.push(field.id);
  try {
    const ticket = await $fetch<FormUploadTicket>(
      `/api/public/form-sources/${sourceId.value}/uploads` as string,
      {
        method: 'POST',
        body: {
          fieldId: field.id,
          fileName: file.name,
          contentType,
          contentLength: file.size,
        },
      }
    );
    const response = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      body: file,
      headers: ticket.headers,
    });
    if (!response.ok) throw new Error('Upload failed. Please try again.');
    answers.value[field.id] = { key: ticket.key, name: file.name };
  } catch (uploadError) {
    if (apiErrorCode(uploadError) === 'form_changed') isStale.value = true;
    fieldErrors.value[field.id] = apiErrorMessage(uploadError);
  } finally {
    uploadingFieldIds.value = uploadingFieldIds.value.filter(
      (id) => id !== field.id
    );
  }
}

function removeFile(field: FormField) {
  answers.value[field.id] = undefined;
}

function isBlank(value: AnswerValue) {
  if (value === undefined) return true;
  if (typeof value === 'number') return Number.isNaN(value);
  if (typeof value === 'string') return !value.trim();
  if (Array.isArray(value)) return !value.length;
  if ('number' in value) return !value.number.trim();
  return false;
}

function missingRequired() {
  const errors: Record<string, string> = {};
  for (const field of fields.value) {
    if (field.required && isBlank(answers.value[field.id])) {
      errors[field.id] = 'This question is required.';
    }
  }
  return errors;
}

function scrollToFirstError() {
  const firstId = fields.value.find((field) => fieldErrors.value[field.id])?.id;
  if (!firstId) return;
  document.getElementById(`field-${firstId}`)?.scrollIntoView({
    behavior: 'smooth',
    block: 'center',
  });
}

async function submit() {
  if (!form.value || isSubmitting.value || uploadingFieldIds.value.length)
    return;
  fieldErrors.value = missingRequired();
  if (Object.keys(fieldErrors.value).length) {
    scrollToFirstError();
    return;
  }
  // The check sits below the last question; it may be waiting for a tap.
  if (!turnstileToken.value) {
    document.getElementById('bot-check')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    return;
  }

  isSubmitting.value = true;
  try {
    const payload = Object.fromEntries(
      Object.entries(answers.value).filter(([, value]) => !isBlank(value))
    );
    await $fetch(
      `/api/public/form-sources/${sourceId.value}/submissions` as string,
      {
        method: 'POST',
        body: {
          answers: payload,
          formVersion: form.value.version,
          turnstileToken: turnstileToken.value,
        },
      }
    );
    try {
      sessionStorage.removeItem(storageKey.value);
    } catch {
      // Nothing to clean up when storage is off.
    }
    isSubmitted.value = true;
  } catch (submitError) {
    const code = apiErrorCode(submitError);
    if (code === 'form_changed') {
      isStale.value = true;
    } else if (code === 'form_closed') {
      await refresh();
    } else if (code === 'validation_failed') {
      fieldErrors.value = Object.fromEntries(
        apiErrorDetails(submitError).map((detail) => [
          // `fieldId` or `fieldId.number` (phone): the question is the first part.
          detail.field.split('.')[0]!,
          detail.message,
        ])
      );
      scrollToFirstError();
    } else {
      useToast().add({
        title: 'Could not send your response',
        description: apiErrorMessage(submitError),
        color: 'error',
      });
    }
  } finally {
    isSubmitting.value = false;
    turnstileWidget.value?.reset();
  }
}

function reloadPage() {
  window.location.reload();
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
        v-else-if="error || !form"
        class="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
      >
        <p class="text-sm text-subtle">This form could not be&nbsp;found.</p>
      </div>

      <template v-else-if="isSubmitted || form.closedReason">
        <p
          class="shrink-0 border-b border-line px-2.5 py-6 text-center text-sm font-bold leading-[1.1] text-ink"
        >
          {{ form.organization.name }}
        </p>
        <div class="hide-scrollbar min-h-0 flex-1 overflow-y-auto">
          <div
            class="mx-auto flex w-full max-w-120 flex-col items-center gap-10 px-6 py-13 text-center sm:max-w-md"
          >
            <div class="flex flex-col items-center gap-2.5">
              <UIcon
                :name="
                  isSubmitted
                    ? 'i-material-symbols:verified'
                    : 'i-lucide-circle-pause'
                "
                class="size-23"
                :class="isSubmitted ? 'text-green' : 'text-subtle'"
              />
              <div class="flex w-full max-w-82 flex-col items-center gap-4">
                <p
                  class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase"
                  :class="isSubmitted ? 'text-green' : 'text-ink'"
                >
                  {{ isSubmitted ? 'Thank you!' : 'Form closed' }}
                </p>
                <p class="text-sm leading-normal text-ink">
                  <template v-if="isSubmitted">
                    Your response to
                    <span class="font-bold">{{ form.title }}</span> was sent to
                    {{ form.organization.name }}.
                  </template>
                  <template v-else>
                    <span class="font-bold">{{ form.title }}</span> is no longer
                    accepting&nbsp;responses.
                  </template>
                </p>
              </div>
            </div>

            <FormCommunityPromo
              v-if="isCommunity"
              :name="form.organization.name"
              :slug="form.organization.slug"
              :logo-url="form.organization.logoUrl"
            />
          </div>
        </div>
        <div class="shrink-0 border-t border-line px-6 py-4 sm:px-8 lg:px-16">
          <div
            class="mx-auto flex w-full max-w-120 flex-col items-center sm:max-w-md"
          >
            <UiPoweredByLaPersona />
          </div>
        </div>
      </template>

      <template v-else>
        <div
          class="hide-scrollbar min-h-0 flex-1 overflow-y-auto p-6 sm:p-8 lg:px-16 lg:py-10"
        >
          <form
            id="lead-form"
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
                This form was just updated. Please refresh. Your answers will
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

            <div class="flex flex-col gap-4">
              <p
                class="text-xs font-medium uppercase tracking-[1.2px] text-subtle"
              >
                {{ form.organization.name }}
              </p>
              <h1
                :lang="textLang(form.title)"
                class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
              >
                {{ form.title }}
              </h1>
              <UiRichText
                v-if="form.description"
                :content="form.description"
                :lang="textLang(form.description)"
                class="text-sm font-normal leading-normal text-subtle"
              />
            </div>

            <div class="flex flex-col gap-8">
              <UFormField
                v-for="field in fields"
                :id="`field-${field.id}`"
                :key="field.id"
                :label="field.label"
                :description="field.helpText || undefined"
                :required="field.required"
                :error="fieldErrors[field.id]"
                :ui="formFieldUi"
              >
                <UiPhoneField
                  v-if="field.type === 'input' && field.inputType === 'phone'"
                  v-model="phoneAnswer(field).number"
                  v-model:country-code="phoneAnswer(field).countryCode"
                  :placeholder="field.placeholder || undefined"
                  variant="subtle"
                  size="xl"
                />
                <UInput
                  v-else-if="field.type === 'input'"
                  v-model="answers[field.id] as string"
                  :type="inputType(field)"
                  :inputmode="
                    field.inputType === 'number' ? 'decimal' : undefined
                  "
                  :min="field.inputType === 'number' ? 0 : undefined"
                  :autocomplete="
                    field.inputType === 'email' ? 'email' : undefined
                  "
                  :placeholder="field.placeholder || undefined"
                  :maxlength="500"
                  class="w-full"
                  :ui="inputUi"
                />
                <UTextarea
                  v-else-if="field.type === 'textarea'"
                  v-model="answers[field.id] as string"
                  :placeholder="field.placeholder || undefined"
                  :maxlength="5000"
                  :rows="4"
                  autoresize
                  class="w-full"
                  :ui="{
                    base: 'rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
                  }"
                />
                <URadioGroup
                  v-else-if="field.type === 'radio'"
                  v-model="answers[field.id] as string"
                  :items="field.options ?? []"
                  value-key="id"
                  label-key="label"
                  color="neutral"
                  variant="card"
                  :ui="{
                    fieldset: 'gap-2',
                    item: 'rounded-[4px] border-line bg-raised has-data-[state=checked]:border-ink',
                    label: 'text-sm text-ink',
                    base: 'ring-ink/40',
                  }"
                />
                <UCheckboxGroup
                  v-else-if="field.type === 'checkboxes'"
                  v-model="answers[field.id] as string[]"
                  :items="field.options ?? []"
                  value-key="id"
                  label-key="label"
                  color="neutral"
                  variant="card"
                  :ui="{
                    fieldset: 'gap-2',
                    item: 'rounded-[4px] border-line bg-raised has-data-[state=checked]:border-ink',
                    label: 'text-sm text-ink',
                    base: 'ring-ink/40',
                  }"
                />
                <div v-else-if="field.type === 'file'">
                  <div
                    v-if="fileAnswer(field)"
                    class="flex items-center justify-between gap-3 rounded-[4px] border border-line bg-raised px-4 py-3"
                  >
                    <span
                      class="flex min-w-0 items-center gap-2 text-sm text-ink"
                    >
                      <UIcon
                        name="i-lucide-paperclip"
                        class="size-4 shrink-0"
                      />
                      <span class="truncate">{{
                        fileAnswer(field)!.name
                      }}</span>
                    </span>
                    <UButton
                      icon="i-lucide-x"
                      color="neutral"
                      variant="ghost"
                      class="size-8 shrink-0 cursor-pointer justify-center rounded-full text-ink hover:bg-ink/10"
                      aria-label="Remove file"
                      @click="removeFile(field)"
                    />
                  </div>
                  <label
                    v-else
                    class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[4px] border border-dashed border-line bg-raised/50 px-4 py-6 text-center hover:bg-raised"
                  >
                    <UIcon
                      :name="
                        uploadingFieldIds.includes(field.id)
                          ? 'i-lucide-loader-circle'
                          : 'i-lucide-upload'
                      "
                      class="size-5 text-ink"
                      :class="
                        uploadingFieldIds.includes(field.id) && 'animate-spin'
                      "
                    />
                    <span class="text-sm font-medium text-ink">
                      {{
                        uploadingFieldIds.includes(field.id)
                          ? 'Uploading…'
                          : 'Choose a file'
                      }}
                    </span>
                    <span class="text-xs text-subtle">
                      JPG, PNG, WebP or PDF, up to 10&nbsp;MB
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      class="sr-only"
                      :disabled="uploadingFieldIds.includes(field.id)"
                      @change="uploadFile(field, $event)"
                    />
                  </label>
                </div>
              </UFormField>
            </div>

            <FormTurnstileWidget
              id="bot-check"
              ref="turnstileWidget"
              v-model="turnstileToken"
            />
          </form>
        </div>

        <div class="shrink-0 border-t border-line px-6 py-4 sm:px-8 lg:px-16">
          <div
            class="mx-auto flex w-full max-w-120 flex-col items-center gap-4 sm:max-w-md"
          >
            <UButton
              type="submit"
              form="lead-form"
              :label="form.submitLabel || 'Submit'"
              color="neutral"
              block
              :loading="isSubmitting"
              :disabled="uploadingFieldIds.length > 0"
              class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            />
            <p class="text-center text-xs text-subtle">
              Your answers are shared with
              {{ form.organization.name }}.
            </p>
            <UiPoweredByLaPersona />
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
