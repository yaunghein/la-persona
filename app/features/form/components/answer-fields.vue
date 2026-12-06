<script setup lang="ts">
import type { FormField } from '~~/shared/contracts/form';
import type {
  FormAnswerValue,
  FormFileAnswerValue,
  FormPhoneAnswerValue,
} from '~/features/form/utils/form-answers';

// The answer inputs for a list of questions, shared by public forms and
// opportunity applications. Uploading is the parent's job.
defineProps<{
  fields: FormField[];
  errors: Record<string, string>;
  uploadingFieldIds: string[];
}>();

const answers = defineModel<Record<string, FormAnswerValue>>({
  required: true,
});

const emit = defineEmits<{
  upload: [field: FormField, file: File];
  'remove-file': [field: FormField];
}>();

const phoneAnswer = (field: FormField) =>
  answers.value[field.id] as FormPhoneAnswerValue;
const fileAnswer = (field: FormField) =>
  answers.value[field.id] as FormFileAnswerValue | undefined;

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

function onFileChange(field: FormField, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) emit('upload', field, file);
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <UFormField
      v-for="field in fields"
      :id="`field-${field.id}`"
      :key="field.id"
      :label="field.label"
      :description="field.helpText || undefined"
      :required="field.required"
      :error="errors[field.id]"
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
        :inputmode="field.inputType === 'number' ? 'decimal' : undefined"
        :min="field.inputType === 'number' ? 0 : undefined"
        :autocomplete="field.inputType === 'email' ? 'email' : undefined"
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
          <span class="flex min-w-0 items-center gap-2 text-sm text-ink">
            <UIcon name="i-lucide-paperclip" class="size-4 shrink-0" />
            <span class="truncate">{{ fileAnswer(field)!.name }}</span>
          </span>
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            class="size-8 shrink-0 cursor-pointer justify-center rounded-full text-ink hover:bg-ink/10"
            aria-label="Remove file"
            @click="emit('remove-file', field)"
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
            :class="uploadingFieldIds.includes(field.id) && 'animate-spin'"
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
            @change="onFileChange(field, $event)"
          />
        </label>
      </div>
    </UFormField>
  </div>
</template>
