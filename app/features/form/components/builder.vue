<script setup lang="ts">
import {
  FORM_SUBMIT_LABEL_MAX,
  FORM_TITLE_MAX,
  type FormDetail,
  type FormTemplate,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';
import type { FormDraftField } from '~/features/form/utils/form-question-drafts';

type Draft = {
  title: string;
  description: string;
  submitLabel: string;
  fields: FormDraftField[];
};

const props = defineProps<{
  form: FormDetail;
  templates?: FormTemplate[];
  saving?: boolean;
}>();

const emit = defineEmits<{
  save: [changes: Omit<UpdateFormRequest, 'expectedUpdatedAt'>];
}>();

const toast = useToast();

const hasResponses = computed(() => props.form.submissionCount > 0);

function toDraft(form: FormDetail): Draft {
  return {
    title: form.title,
    description: form.description,
    submitLabel: form.submitLabel ?? '',
    fields: toQuestionDrafts(form.fields),
  };
}

const draft = ref<Draft>(toDraft(props.form));
const savedSnapshot = ref(JSON.stringify(draft.value));

// A save from the other tab also changes the form; keep edits in progress
// here unless this tab is the one that saved.
let isAwaitingOwnSave = false;
watch(
  () => props.form.updatedAt,
  () => {
    if (isDirty.value && !isAwaitingOwnSave) return;
    isAwaitingOwnSave = false;
    draft.value = toDraft(props.form);
    savedSnapshot.value = JSON.stringify(draft.value);
  }
);

const isDirty = computed(
  () => JSON.stringify(draft.value) !== savedSnapshot.value
);

const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';
// Same field style as the card edit form.
const inputUi = {
  base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};

function discard() {
  draft.value = toDraft(props.form);
}

function validationError() {
  if (!draft.value.title.trim()) return 'Give the form a title.';
  return questionDraftsError(draft.value.fields);
}

function save() {
  const error = validationError();
  if (error) {
    toast.add({
      title: 'Please check your form',
      description: error,
      color: 'warning',
    });
    return;
  }

  isAwaitingOwnSave = true;
  emit('save', {
    title: draft.value.title.trim(),
    description: draft.value.description,
    submitLabel: draft.value.submitLabel.trim() || null,
    fields: toFieldInputs(draft.value.fields),
  });
}

defineExpose({ isDirty });
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-8 xl:grid-cols-2 xl:gap-6">
    <aside class="flex flex-col gap-3 xl:sticky xl:top-6">
      <div class="flex flex-col gap-1 px-1">
        <h2
          class="text-base font-medium tracking-[0.125rem] uppercase text-ink"
        >
          Details
        </h2>
      </div>

      <section class="flex flex-col gap-5 rounded-lg bg-surface p-4">
        <UFormField label="Title" name="title" required :class="formFieldClass">
          <UInput
            v-model="draft.title"
            :maxlength="FORM_TITLE_MAX"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <UFormField
          label="Description"
          name="description"
          :class="formFieldClass"
        >
          <UiRichTextEditor
            v-model="draft.description"
            placeholder="Tell visitors what this form is for"
          />
        </UFormField>

        <UFormField
          label="Submit Button Label"
          name="submitLabel"
          help="Optional. Say what visitors get, like “Get the brochure” or “Book a&nbsp;demo”."
          :class="formFieldClass"
          :ui="{ help: 'mt-2 text-xs text-subtle' }"
        >
          <UInput
            v-model="draft.submitLabel"
            placeholder="Submit"
            :maxlength="FORM_SUBMIT_LABEL_MAX"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>
      </section>

      <!-- Columns stack below xl, so this group shows only beside the questions; the one under them covers mobile. -->
      <div
        class="hidden flex-row items-center justify-end gap-2.5 pt-3 xl:flex"
      >
        <UButton
          label="Discard"
          color="neutral"
          variant="ghost"
          class="h-10 cursor-pointer justify-center rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
          :disabled="!isDirty || saving"
          @click="discard"
        />
        <UButton
          label="Update Changes"
          leading-icon="i-lucide-check"
          color="neutral"
          :disabled="!isDirty"
          :loading="saving"
          class="h-10 cursor-pointer justify-center rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="save"
        />
      </div>
    </aside>

    <div class="flex min-w-0 flex-col gap-3">
      <FormQuestionsEditor
        v-model="draft.fields"
        :has-responses="hasResponses"
        :templates="templates"
        allow-confirmation
      />

      <div
        class="flex flex-col-reverse items-stretch justify-end gap-2.5 pt-3 sm:flex-row sm:items-center xl:hidden"
      >
        <UButton
          label="Discard"
          color="neutral"
          variant="ghost"
          class="h-10 cursor-pointer justify-center rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
          :disabled="!isDirty || saving"
          @click="discard"
        />
        <UButton
          label="Update Changes"
          leading-icon="i-lucide-check"
          color="neutral"
          :disabled="!isDirty"
          :loading="saving"
          class="h-10 cursor-pointer justify-center rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="save"
        />
      </div>
    </div>
  </div>
</template>
