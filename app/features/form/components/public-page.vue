<script setup lang="ts">
import { NuxtLink } from '#components';
import { ROUTES } from '~~/shared/utils/routes';
import {
  FORM_FILE_CONTENT_TYPES,
  FORM_FILE_MAX_BYTES,
  type FormField,
  type FormUploadTicket,
  type PublicForm,
} from '~~/shared/contracts/form';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import {
  revealField,
  withoutRemovedPicks,
  type FormAnswerValue,
} from '~/features/form/utils/form-answers';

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
  image: () => form.value?.imageUrl,
  noindex: true,
});

const storageKey = computed(() => `lp-form-answers:${sourceId.value}`);
const answers = ref<Record<string, FormAnswerValue>>({});
const fieldErrors = ref<Record<string, string>>({});
const uploadingFieldIds = ref<string[]>([]);
const isSubmitting = ref(false);
const isSubmitted = ref(false);
const isStale = ref(false);
const turnstileToken = ref<string | null>(null);
const turnstileWidget = ref<{ reset: () => void }>();

const fields = computed(() => form.value?.fields ?? []);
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
} = useFormSections(fields, { topId: 'lead-form' });
const sectionKey = computed(() => `lp-form-section:${sourceId.value}`);
// Companies are white-label; communities carry our badge.
const isCompany = computed(
  () => form.value?.organization.type === ORGANIZATION_TYPES.COMPANY
);
const isCommunity = computed(
  () => form.value?.organization.type === ORGANIZATION_TYPES.COMMUNITY
);
const successButtonClass =
  'h-13 cursor-pointer justify-center rounded-full border-[0.5px] border-ink/10 bg-ink px-5 text-sm font-bold text-ink-inverse hover:bg-ink/90';

function readSaved(): Record<string, FormAnswerValue> {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey.value) || '{}');
  } catch {
    return {};
  }
}

answers.value = Object.fromEntries(
  fields.value.map((field) => [field.id, emptyFormAnswer(field)])
);

// Answers survive a refresh (e.g. after "this form was updated"), never a submit.
onMounted(() => {
  const saved = readSaved();
  for (const field of fields.value) {
    if (saved[field.id] !== undefined)
      answers.value[field.id] = withoutRemovedPicks(field, saved[field.id]);
  }
  try {
    sectionIndex.value = Math.min(
      Number(sessionStorage.getItem(sectionKey.value)) || 0,
      sections.value.length - 1
    );
  } catch {
    // Storage off: start at the first section.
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

watch(sectionIndex, (value) => {
  try {
    sessionStorage.setItem(sectionKey.value, String(value));
  } catch {
    // Storage off: a refresh starts at the first section.
  }
});

async function uploadFile(field: FormField, file: File) {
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

async function scrollToFirstError() {
  const firstId = fields.value.find((field) => fieldErrors.value[field.id])?.id;
  if (!firstId) return;
  showField(firstId);
  await nextTick();
  revealField(firstId);
}

async function submit() {
  if (!form.value || isSubmitting.value || uploadingFieldIds.value.length)
    return;
  if (!isLast.value) {
    const sectionErrors = next(formAnswerErrors(fields.value, answers.value));
    if (sectionErrors) {
      fieldErrors.value = sectionErrors;
      scrollToFirstError();
    }
    return;
  }
  fieldErrors.value = formAnswerErrors(fields.value, answers.value);
  if (Object.keys(fieldErrors.value).length) {
    scrollToFirstError();
    return;
  }
  isSubmitting.value = true;
  const token = await until(turnstileToken).toBeTruthy({ timeout: 30_000 });
  if (!token) {
    isSubmitting.value = false;
    document.getElementById('bot-check')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    return;
  }
  try {
    const payload = Object.fromEntries(
      Object.entries(answers.value).filter(
        ([, value]) => !isBlankFormAnswer(value)
      )
    );
    await $fetch(
      `/api/public/form-sources/${sourceId.value}/submissions` as string,
      {
        method: 'POST',
        body: {
          answers: payload,
          formVersion: form.value.version,
          turnstileToken: token,
        },
      }
    );
    try {
      sessionStorage.removeItem(storageKey.value);
      sessionStorage.removeItem(sectionKey.value);
    } catch {
      // Nothing to clean up when storage is off.
    }
    const emailField = fields.value.find(
      (field) => field.type === 'input' && field.inputType === 'email'
    );
    const emailAnswer = emailField && payload[emailField.id];
    if (typeof emailAnswer === 'string') rememberSignInEmail(emailAnswer);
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
  <div class="flex min-h-dvh bg-canvas">
    <div class="flex w-full flex-col">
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
        <div>
          <div
            class="mx-auto flex w-full max-w-120 flex-col items-center gap-6 p-6 text-center sm:max-w-md"
          >
            <div class="flex w-full flex-col items-center gap-2">
              <UIcon
                :name="
                  isSubmitted
                    ? 'i-material-symbols:verified'
                    : 'i-lucide-circle-pause'
                "
                class="size-23"
                :class="isSubmitted ? 'text-green' : 'text-subtle'"
              />
              <p
                class="text-xl font-medium leading-[1.35] tracking-[0.125rem] uppercase"
                :class="isSubmitted ? 'text-green' : 'text-ink'"
              >
                {{ isSubmitted ? 'Thank you!' : 'Form closed' }}
              </p>
              <p class="max-w-71 text-base leading-[1.3] text-ink">
                <template v-if="isSubmitted">
                  Your response to
                  <span class="font-bold">{{ form.title }}</span> was sent
                  to&nbsp;{{ form.organization.name }}
                </template>
                <template v-else>
                  <span class="font-bold">{{ form.title }}</span> is no longer
                  accepting&nbsp;responses.
                </template>
              </p>
            </div>

            <FormCommunityPromo v-if="isCommunity" />

            <!-- The organizer's own button, else a community's Join. -->
            <template v-if="form.successButton || isCommunity">
              <p v-if="isCommunity" class="text-sm leading-normal text-subtle">
                <template v-if="form.successButton">
                  In the meantime, join our social media group to get updates,
                  connect with others, and stay in the&nbsp;loop.
                </template>
                <template v-else>
                  In the meantime,
                  {{ form.viewer.isMember ? 'visit' : 'join' }}
                  {{ form.organization.name }} to get updates, connect with
                  others, and stay in the&nbsp;loop.
                </template>
              </p>
              <UButton
                v-if="form.successButton"
                :label="form.successButton.label"
                :to="form.successButton.url"
                target="_blank"
                rel="noopener noreferrer"
                color="neutral"
                block
                :class="successButtonClass"
              />
              <UButton
                v-else
                :label="
                  form.viewer.isMember ? 'View Community' : 'Join Community'
                "
                :to="ROUTES.COMMUNITY.PUBLIC(form.organization.slug)"
                color="neutral"
                block
                :class="successButtonClass"
              />
            </template>

            <UiPoweredByLaPersona v-if="!isCompany" />
          </div>
        </div>
      </template>

      <template v-else>
        <div class="p-6 sm:p-8 lg:px-16 lg:py-10">
          <form
            id="lead-form"
            class="mx-auto flex w-full max-w-xl flex-col gap-8"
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

            <header v-if="isFirst" class="flex flex-col gap-6">
              <UiSkeletonImage
                v-if="form.imageUrl"
                :src="form.imageUrl"
                alt=""
                class="h-auto max-h-96 min-h-32 w-full rounded-lg object-cover"
                :style="
                  form.imageSize && {
                    aspectRatio: `${form.imageSize.width} / ${form.imageSize.height}`,
                  }
                "
              />
              <div class="flex flex-col gap-6">
                <h1
                  :lang="textLang(form.title)"
                  class="text-[1.75rem] font-medium leading-tight text-balance text-ink sm:text-[2rem]"
                >
                  {{ form.title }}
                </h1>
                <UiRichText
                  v-if="form.description"
                  :content="form.description"
                  class="text-sm font-normal leading-normal text-ink sm:text-base"
                />
              </div>
              <component
                :is="isCommunity ? NuxtLink : 'div'"
                :to="
                  isCommunity
                    ? ROUTES.COMMUNITY.PUBLIC(form.organization.slug)
                    : undefined
                "
                class="flex w-fit max-w-full items-center gap-3 text-sm text-subtle sm:text-base"
                :class="isCommunity && 'group cursor-pointer'"
              >
                <UAvatar
                  width="64"
                  height="64"
                  :src="form.organization.logoUrl || undefined"
                  :alt="form.organization.name"
                  icon="i-lucide-users"
                  :ui="{ root: 'size-8 bg-raised', icon: 'size-4 text-subtle' }"
                />
                <span class="min-w-0 truncate">
                  By
                  <span
                    class="font-medium text-ink group-hover:underline group-hover:underline-offset-2"
                    >{{ form.organization.name }}</span
                  >
                </span>
              </component>
            </header>

            <FormAnswerFields
              :key="sectionIndex"
              v-model="answers"
              :fields="currentSection.fields"
              :section="isFirst ? undefined : currentSection"
              :errors="fieldErrors"
              :uploading-field-ids="uploadingFieldIds"
              @upload="uploadFile"
              @remove-file="removeFile"
            />

            <FormTurnstileWidget
              id="bot-check"
              ref="turnstileWidget"
              v-model="turnstileToken"
              interaction-only
            />

            <div class="mt-4 flex flex-col items-center gap-5">
              <FormProgressBar
                v-if="sections.length > 1"
                :value="progress"
                :label="`Page ${sectionIndex + 1} of ${sections.length}`"
                :submitting="isSubmitting"
              />
              <UButton
                type="submit"
                :label="isLast ? form.submitLabel || 'Submit' : 'Next'"
                color="neutral"
                block
                :loading="isSubmitting"
                :disabled="uploadingFieldIds.length > 0"
                class="h-12 cursor-pointer justify-center rounded-full border-[0.5px] border-ink/10 bg-ink px-5 text-sm font-bold text-ink-inverse hover:bg-ink/90"
              />
              <button
                v-if="!isFirst"
                type="button"
                class="cursor-pointer text-sm font-medium text-ink underline underline-offset-4 hover:text-ink/80"
                @click="goTo(sectionIndex - 1)"
              >
                Back
              </button>
              <UiPoweredByLaPersona v-if="!isCompany" />
            </div>
          </form>
        </div>
      </template>
    </div>
  </div>
</template>
