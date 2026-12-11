<script setup lang="ts">
import type { FormTemplate } from '~~/shared/contracts/form';
import type { FormDraftField } from '~/features/form/utils/form-question-drafts';

// New template, an organization's own template, or a built-in one (saved as a copy).
const props = defineProps<{
  template: FormTemplate | null;
  saving?: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  save: [
    changes: {
      templateId: string | null;
      name: string;
      fields: ReturnType<typeof toFieldInputs>;
    },
  ];
}>();

const toast = useToast();
const name = ref('');
const fields = ref<FormDraftField[]>([]);
const isBuiltIn = computed(() => !!props.template?.isBuiltIn);

watch(open, (isOpen) => {
  if (!isOpen) return;
  name.value = props.template
    ? isBuiltIn.value
      ? `${props.template.name} (copy)`
      : props.template.name
    : '';
  fields.value = props.template
    ? toQuestionDrafts(props.template.fields, { asCopy: isBuiltIn.value })
    : [];
});

const inputUi = {
  base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};

function close() {
  open.value = false;
}

function save() {
  const error = !name.value.trim()
    ? 'Give the template a name.'
    : !fields.value.length
      ? 'Add at least one question.'
      : questionDraftsError(fields.value);
  if (error) {
    toast.add({
      title: 'Please check your template',
      description: error,
      color: 'warning',
    });
    return;
  }
  emit('save', {
    templateId: props.template && !isBuiltIn.value ? props.template.id : null,
    name: name.value.trim(),
    fields: toFieldInputs(fields.value),
  });
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    :title="
      !template
        ? 'New template'
        : isBuiltIn
          ? 'Built-in template'
          : 'Edit template'
    "
    close-icon="i-material-symbols:close-small"
    :ui="{
      content: 'bg-surface sm:max-w-2xl',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-8 py-2 pb-4">
        <p v-if="isBuiltIn" class="text-sm text-subtle">
          Built-in templates can't change. Save it under a new name to make your
          own&nbsp;version.
        </p>
        <UFormField
          label="Template Name"
          name="name"
          required
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="name"
            placeholder="e.g. Volunteer sign-up"
            :maxlength="80"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>
        <FormQuestionsEditor v-model="fields" nested />
        <p class="text-xs leading-relaxed text-subtle">
          Forms and opportunities copy a template's questions. Changing it later
          doesn't change what they already&nbsp;use.
        </p>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          :disabled="saving"
          class="h-10 cursor-pointer rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
          @click="close"
        />
        <UButton
          :label="template && !isBuiltIn ? 'Update Changes' : 'Save Template'"
          leading-icon="i-lucide-check"
          color="neutral"
          :loading="saving"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="save"
        />
      </div>
    </template>
  </USlideover>
</template>
