<script setup lang="ts">
import {
  FORM_FILE_CONTENT_TYPES,
  FORM_FILE_MAX_BYTES,
  isFormFileAnswer,
  visibleFormFields,
  type FormField,
} from '~~/shared/contracts/form';
import type {
  MyApplication,
  OpportunityDetail,
} from '~~/shared/contracts/opportunity';
import { DEFAULT_PHONE_COUNTRY_CODE } from '~~/shared/utils/phone';
import {
  revealField,
  withoutRemovedPicks,
  type FormAnswerValue,
} from '~/features/form/utils/form-answers';

// Applying, or changing answers while the application is still "Applied".
const props = defineProps<{
  opportunity: OpportunityDetail;
  /** Set when editing; its answers fill the form. */
  application: MyApplication | null;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{ done: [] }>();

const toast = useToast();
const answers = ref<Record<string, FormAnswerValue>>({});
const fieldErrors = ref<Record<string, string>>({});
const uploadingFieldIds = ref<string[]>([]);
const isStale = ref(false);

const fields = computed(() => visibleFormFields(props.opportunity.fields));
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
} = useFormSections(fields, { topId: 'opportunity-apply-form' });
const isEdit = computed(() => !!props.application);
const { mutateAsync: apply, isPending: isApplying } = useApplyMutation(
  () => props.opportunity.id
);
const { mutateAsync: updateAnswers, isPending: isUpdating } =
  useUpdateMyAnswersMutation();

/** Saved answers back into the shape the inputs edit. */
function toEditable(field: FormField): FormAnswerValue {
  const saved = props.application?.answers[field.id];
  if (saved === undefined) return emptyFormAnswer(field);
  if (field.type === 'input' && field.inputType === 'phone') {
    return { number: String(saved), countryCode: DEFAULT_PHONE_COUNTRY_CODE };
  }
  if (field.type === 'input' && field.inputType === 'time') {
    const [hours = 0, minutes = 0] = String(saved).split(':').map(Number);
    return {
      hour: String(hours % 12 || 12),
      minute: String(minutes).padStart(2, '0'),
      period: hours < 12 ? 'AM' : 'PM',
    };
  }
  if (isFormFileAnswer(saved)) return { key: saved.key, name: saved.name };
  // Organizers can remove options after this was sent.
  return withoutRemovedPicks(field, saved as FormAnswerValue);
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  fieldErrors.value = {};
  isStale.value = false;
  sectionIndex.value = 0;
  answers.value = Object.fromEntries(
    fields.value.map((field) => [field.id, toEditable(field)])
  );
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
    const ticket = await createApplicationUploadTicket(props.opportunity.id, {
      fieldId: field.id,
      fileName: file.name,
      contentType,
      contentLength: file.size,
    });
    const response = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      body: file,
      headers: ticket.headers,
    });
    if (!response.ok) throw new Error('Upload failed. Please try again.');
    answers.value[field.id] = { key: ticket.key, name: file.name };
  } catch (error) {
    if (apiErrorCode(error) === 'opportunity_changed') isStale.value = true;
    fieldErrors.value[field.id] = apiErrorMessage(error);
  } finally {
    uploadingFieldIds.value = uploadingFieldIds.value.filter(
      (id) => id !== field.id
    );
  }
}

function removeFile(field: FormField) {
  answers.value[field.id] = undefined;
}

async function showFirstError() {
  const firstId = fields.value.find((field) => fieldErrors.value[field.id])?.id;
  if (!firstId) return;
  showField(firstId);
  await nextTick();
  revealField(firstId);
}

async function submit() {
  if (uploadingFieldIds.value.length) return;
  if (!isLast.value) {
    const sectionErrors = next(formAnswerErrors(fields.value, answers.value));
    if (sectionErrors) {
      fieldErrors.value = sectionErrors;
      showFirstError();
    }
    return;
  }
  fieldErrors.value = formAnswerErrors(fields.value, answers.value);
  if (Object.keys(fieldErrors.value).length) {
    showFirstError();
    return;
  }

  const request = {
    answers: Object.fromEntries(
      Object.entries(answers.value).filter(
        ([, value]) => !isBlankFormAnswer(value)
      )
    ),
    version: props.opportunity.updatedAt,
  };
  try {
    if (props.application) {
      await updateAnswers({ applicationId: props.application.id, ...request });
      toast.add({ title: 'Your answers are saved', color: 'success' });
    } else {
      await apply(request);
      toast.add({
        title: 'You’re in the running!',
        description:
          'Your application is on its way. Follow every step right here.',
        color: 'success',
      });
    }
    open.value = false;
    emit('done');
  } catch (error) {
    const code = apiErrorCode(error);
    if (code === 'opportunity_changed') {
      isStale.value = true;
    } else if (code === 'validation_failed') {
      fieldErrors.value = Object.fromEntries(
        apiErrorDetails(error).map((detail) => [
          detail.field.split('.')[0]!,
          detail.message,
        ])
      );
      showFirstError();
    } else {
      toast.add({
        title: isEdit.value
          ? 'Could not update your answers'
          : 'Could not send your application',
        description: apiErrorMessage(error),
        color: 'error',
      });
    }
  }
}

function reloadPage() {
  window.location.reload();
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    :title="isEdit ? 'Edit your answers' : 'Your application'"
    close-icon="i-material-symbols:close-small"
    :ui="{
      content: 'bg-surface',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template #body>
      <form
        id="opportunity-apply-form"
        class="flex flex-col gap-8 py-2 pb-6"
        novalidate
        @submit.prevent="submit"
      >
        <div
          v-if="isStale"
          class="flex flex-col gap-3 rounded-lg bg-raised p-4"
          role="alert"
        >
          <p class="text-sm text-ink">
            The organizer just updated the questions. Refresh to see the
            latest&nbsp;version.
          </p>
          <UButton
            label="Refresh"
            leading-icon="i-lucide-refresh-cw"
            color="neutral"
            class="h-10 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="reloadPage"
          />
        </div>

        <div v-if="isFirst" class="space-y-2">
          <p class="text-xs font-medium tracking-[1.2px] text-subtle uppercase">
            {{ opportunity.companyName || 'Opportunity' }}
          </p>
          <h2
            class="text-xl leading-[1.35] font-medium tracking-[0.125rem] text-ink uppercase"
          >
            {{ opportunity.title }}
          </h2>
          <p class="text-sm text-subtle sm:text-base">
            Great choice! Your community card comes along, so the organizer
            already knows who you are. Just a few quick questions and you’re
            all&nbsp;set.
          </p>
        </div>

        <FormAnswerFields
          v-if="fields.length"
          :key="sectionIndex"
          v-model="answers"
          :fields="currentSection.fields"
          :section="isFirst ? undefined : currentSection"
          :errors="fieldErrors"
          :uploading-field-ids="uploadingFieldIds"
          @upload="uploadFile"
          @remove-file="removeFile"
        />
        <p v-else class="text-sm text-subtle sm:text-base">
          No questions this time. Your community card says it all, so just send
          it&nbsp;over.
        </p>

        <div class="flex w-full flex-col gap-3">
          <FormProgressBar
            v-if="sections.length > 1"
            :value="progress"
            :label="`Page ${sectionIndex + 1} of ${sections.length}`"
            :submitting="isApplying || isUpdating"
          />
          <UButton
            type="submit"
            :label="
              !isLast
                ? 'Next'
                : isEdit
                  ? 'Save My Answers'
                  : 'Send My Application'
            "
            :leading-icon="
              !isLast ? undefined : isEdit ? 'i-lucide-check' : 'i-lucide-send'
            "
            color="neutral"
            block
            :loading="isApplying || isUpdating"
            :disabled="uploadingFieldIds.length > 0"
            class="h-12 cursor-pointer justify-center rounded-full border-[0.5px] border-ink/10 bg-ink px-5 text-sm font-bold text-ink-inverse hover:bg-ink/90"
          />
          <button
            v-if="!isFirst"
            type="button"
            class="mx-auto cursor-pointer text-sm font-medium text-ink underline underline-offset-4 hover:text-ink/80"
            @click="goTo(sectionIndex - 1)"
          >
            Back
          </button>
          <p v-if="isLast" class="text-center text-xs text-subtle">
            No pressure: you can change your answers until the organizer opens
            your&nbsp;application.
          </p>
        </div>
      </form>
    </template>
  </USlideover>
</template>
