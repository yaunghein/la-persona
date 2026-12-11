<script setup lang="ts">
import type { FormTemplate } from '~~/shared/contracts/form';
import type { OpportunityDetail } from '~~/shared/contracts/opportunity';
import type {
  FormDraftField,
  FormFieldInputs,
} from '~/features/form/utils/form-question-drafts';

// What members answer when they apply. Same builder as forms.
const props = defineProps<{
  opportunity: OpportunityDetail;
  templates: FormTemplate[];
  saving?: boolean;
}>();

const emit = defineEmits<{
  save: [fields: FormFieldInputs];
  'save-template': [fields: FormFieldInputs];
}>();

const toast = useToast();
const fields = ref<FormDraftField[]>(
  toQuestionDrafts(props.opportunity.fields)
);
const savedSnapshot = ref(JSON.stringify(fields.value));

let isAwaitingOwnSave = false;
watch(
  () => props.opportunity.updatedAt,
  () => {
    if (isDirty.value && !isAwaitingOwnSave) return;
    isAwaitingOwnSave = false;
    fields.value = toQuestionDrafts(props.opportunity.fields);
    savedSnapshot.value = JSON.stringify(fields.value);
  }
);

const isDirty = computed(
  () => JSON.stringify(fields.value) !== savedSnapshot.value
);
useLeaveGuard(isDirty);

/** Applicants get their own emails, so no question sends a copy. */
function toInputs() {
  return toFieldInputs(fields.value).map((field) => ({
    ...field,
    sendsConfirmation: undefined,
  }));
}

function discard() {
  fields.value = toQuestionDrafts(props.opportunity.fields);
}

function save() {
  const error = questionDraftsError(fields.value);
  if (error) {
    toast.add({
      title: 'Please check your questions',
      description: error,
      color: 'warning',
    });
    return;
  }
  isAwaitingOwnSave = true;
  emit('save', toInputs());
}
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-8 xl:grid-cols-2 xl:gap-6">
    <aside class="flex flex-col gap-3 xl:sticky xl:top-6">
      <div class="px-1">
        <h2
          class="text-base font-medium tracking-[0.125rem] text-ink uppercase"
        >
          How Applying Works
        </h2>
      </div>
      <section class="flex flex-col gap-4 rounded-lg bg-surface p-4">
        <p class="text-sm leading-relaxed text-subtle">
          Members apply with their community card, so you already have their
          name, role, email and phone. Ask only what the card doesn't tell you,
          like a CV, portfolio or why they're a&nbsp;fit.
        </p>
        <p class="text-sm leading-relaxed text-subtle">
          Once someone applies, a question's answer type is locked. Removed
          questions stay with the answers already&nbsp;given.
        </p>
        <UButton
          v-if="fields.length"
          label="Save as Template"
          leading-icon="i-lucide-layout-template"
          color="neutral"
          class="h-10 w-fit cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
          @click="emit('save-template', toInputs())"
        />
      </section>
    </aside>

    <div class="flex min-w-0 flex-col gap-3">
      <FormQuestionsEditor
        v-model="fields"
        :has-responses="!!opportunity.applicationCount"
        :templates="templates"
      />
      <div
        class="flex flex-col-reverse items-stretch justify-end gap-2.5 pt-3 sm:flex-row sm:items-center"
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
