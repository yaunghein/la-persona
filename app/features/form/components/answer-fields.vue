<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
import { format } from 'date-fns';
import {
  isGridField,
  type FormField,
  type FormGridAnswer,
  type FormSection,
} from '~~/shared/contracts/form';
import {
  formAnswerErrors,
  type FormAnswerValue,
  type FormFileAnswerValue,
  type FormPhoneAnswerValue,
  type FormTimeAnswerValue,
} from '~/features/form/utils/form-answers';

// The answer inputs for a list of questions, shared by public forms and
// opportunity applications. Uploading is the parent's job.
const props = defineProps<{
  fields: FormField[];
  /** Errors from a submit; they win over the live checks below. */
  errors: Record<string, string>;
  uploadingFieldIds: string[];
  /** Heading of the section these questions belong to, after the first. */
  section?: FormSection;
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
  base: 'h-12 rounded-[4px] border-line bg-raised text-sm font-medium text-ink placeholder:font-normal placeholder:text-subtle/50 sm:text-base',
};
// The marker sits in a one-line box (1lh). Options with Burmese use the
// taller :lang(my) line height, so the chip takes it too and the marker
// stays level with the first line. A picked chip's border grows by 1px, so
// its padding shrinks by 1px and nothing shifts.
const chipClass =
  'flex w-fit max-w-full cursor-pointer items-start gap-2.5 rounded-[4px] border border-line bg-raised p-2 text-sm leading-5 font-medium text-ink has-checked:border-2 has-checked:border-ink has-checked:p-1.75 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink/40 has-[[lang=my]]:leading-[1.75] sm:text-base sm:leading-6';
const formFieldUi = {
  label: 'text-base leading-normal font-semibold text-ink sm:text-lg',
  description: 'mt-1 text-sm text-subtle sm:text-base',
  container: 'mt-4',
  error: 'mt-2 text-sm',
};

const optionLetter = (index: number) =>
  index < 26 ? String.fromCharCode(65 + index) : String(index + 1);

const scaleValues = (field: FormField) => {
  const { min = 1, max = 5 } = field.scale ?? {};
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
};

const dateAnswer = (field: FormField) => {
  const value = answers.value[field.id] as string;
  return value ? parseDate(value) : undefined;
};
function setDateAnswer(field: FormField, value: unknown) {
  if (!value || Array.isArray(value) || !('year' in (value as object))) return;
  answers.value[field.id] = (value as DateValue).toString();
}
const dateLabel = (field: FormField) => {
  const value = answers.value[field.id] as string;
  return value
    ? format(new Date(`${value}T00:00`), 'd MMM yyyy')
    : 'Select a date';
};

const timeAnswer = (field: FormField) =>
  answers.value[field.id] as FormTimeAnswerValue;

// A question shows its problem once the visitor leaves it, so a disabled
// submit button always has a visible reason.
const touchedIds = ref(new Set<string>());
const liveErrors = computed(() =>
  formAnswerErrors(props.fields, answers.value)
);
// A submit's error stays until that answer changes; from then on the live
// check decides, so a fixed answer drops its message right away.
const answersAtError = ref<Record<string, string>>({});
watch(
  () => props.errors,
  (errors) => {
    answersAtError.value = Object.fromEntries(
      Object.keys(errors).map((id) => [id, JSON.stringify(answers.value[id])])
    );
    for (const id of Object.keys(errors)) touchedIds.value.add(id);
  },
  { deep: true, immediate: true }
);
function fieldError(field: FormField) {
  const submitted = props.errors[field.id];
  if (
    submitted &&
    JSON.stringify(answers.value[field.id]) === answersAtError.value[field.id]
  ) {
    return submitted;
  }
  return touchedIds.value.has(field.id)
    ? liveErrors.value[field.id]
    : undefined;
}
function touch(field: FormField, event: FocusEvent) {
  const wrapper = event.currentTarget as HTMLElement;
  if (wrapper.contains(event.relatedTarget as Node | null)) return;
  touchedIds.value.add(field.id);
}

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
    <div
      v-if="section && (section.title || section.description)"
      class="flex flex-col gap-2"
    >
      <h2
        v-if="section.title"
        :lang="textLang(section.title)"
        class="text-xl leading-tight font-medium text-ink sm:text-2xl"
      >
        {{ section.title }}
      </h2>
      <p
        v-if="section.description"
        :lang="textLang(section.description)"
        class="text-sm leading-normal whitespace-pre-line text-subtle sm:text-base"
      >
        {{ section.description }}
      </p>
    </div>
    <UFormField
      v-for="field in fields"
      :id="`field-${field.id}`"
      :key="field.id"
      :label="field.label"
      :description="field.helpText || undefined"
      :required="field.required"
      :error="fieldError(field)"
      :ui="formFieldUi"
      @focusout="touch(field, $event)"
    >
      <template #label>
        <span :lang="textLang(field.label)">{{ field.label }}</span>
      </template>
      <template v-if="field.helpText" #description>
        <span :lang="textLang(field.helpText)">{{ field.helpText }}</span>
      </template>
      <UiSkeletonImage
        v-if="field.imageKey"
        :src="resolveObjectStorageUrl(field.imageKey)"
        alt=""
        class="mb-3 block h-auto w-full rounded-md"
      />
      <UiPhoneField
        v-if="field.type === 'input' && field.inputType === 'phone'"
        v-model="phoneAnswer(field).number"
        v-model:country-code="phoneAnswer(field).countryCode"
        :placeholder="field.placeholder || undefined"
        :ui="{
          base: 'h-12 rounded-[4px] border-line bg-raised text-sm font-medium text-ink sm:text-base',
        }"
      />
      <UPopover
        v-else-if="field.type === 'input' && field.inputType === 'date'"
        :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
        :ui="{ content: 'border border-line bg-surface' }"
      >
        <button
          type="button"
          class="flex h-12 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm font-medium sm:text-base"
          :class="answers[field.id] ? 'text-ink' : 'font-normal text-subtle/50'"
        >
          <span>{{ dateLabel(field) }}</span>
          <UIcon name="i-lucide-calendar" class="size-5 text-subtle" />
        </button>
        <template #content="{ close }">
          <UCalendar
            :model-value="dateAnswer(field)"
            class="p-2"
            @update:model-value="
              (value) => {
                setDateAnswer(field, value);
                close();
              }
            "
          />
        </template>
      </UPopover>
      <FormTimeInput
        v-else-if="field.type === 'input' && field.inputType === 'time'"
        :model-value="timeAnswer(field)"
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
          base: 'rounded-[4px] border-line bg-raised px-3 py-2 text-sm font-medium text-ink placeholder:font-normal placeholder:text-subtle/50 sm:text-base',
        }"
      />
      <div
        v-else-if="field.type === 'radio'"
        role="radiogroup"
        :aria-label="field.label"
        class="flex flex-col gap-3"
      >
        <label
          v-for="(option, index) in field.options"
          :key="option.id"
          :class="['group', chipClass]"
        >
          <input
            v-model="answers[field.id]"
            type="radio"
            :name="`field-${field.id}`"
            :value="option.id"
            class="sr-only"
          />
          <span class="flex h-[1lh] shrink-0 items-center" aria-hidden="true">
            <span
              class="flex h-5 min-w-5 items-center justify-center rounded-[2px] bg-line-heavy px-1 text-xs leading-none font-bold text-ink group-has-checked:bg-ink group-has-checked:text-ink-inverse"
            >
              {{ optionLetter(index) }}
            </span>
          </span>
          <span :lang="textLang(option.label)" class="min-w-0 wrap-break-word">
            {{ option.label }}
          </span>
        </label>
      </div>
      <div
        v-else-if="field.type === 'checkboxes'"
        role="group"
        :aria-label="field.label"
        class="flex flex-col gap-3"
      >
        <label
          v-for="option in field.options"
          :key="option.id"
          :class="['group', chipClass]"
        >
          <input
            v-model="answers[field.id]"
            type="checkbox"
            :value="option.id"
            class="sr-only"
          />
          <span class="flex h-[1lh] shrink-0 items-center" aria-hidden="true">
            <span
              class="flex size-5 items-center justify-center rounded-[2px] border-2 border-line-heavy group-has-checked:border-ink group-has-checked:bg-ink"
            >
              <UIcon
                name="i-lucide-check"
                class="hidden size-3.5 text-ink-inverse group-has-checked:block"
              />
            </span>
          </span>
          <span :lang="textLang(option.label)" class="min-w-0 wrap-break-word">
            {{ option.label }}
          </span>
        </label>
      </div>
      <USelect
        v-else-if="field.type === 'dropdown'"
        v-model="answers[field.id] as string"
        :items="field.options ?? []"
        value-key="id"
        label-key="label"
        placeholder="Choose"
        color="neutral"
        class="w-full"
        :ui="{
          base: 'h-12 rounded-[4px] border-line bg-raised text-sm font-medium text-ink data-placeholder:font-normal data-placeholder:text-subtle/50 sm:text-base',
          content: 'border border-line bg-surface',
          item: 'text-ink data-highlighted:bg-raised',
        }"
      >
        <template #item-label="{ item }">
          <span :lang="textLang(item.label)">{{ item.label }}</span>
        </template>
      </USelect>
      <FormGridField
        v-else-if="isGridField(field.type)"
        v-model="answers[field.id] as FormGridAnswer"
        :field="field"
      />
      <div
        v-else-if="field.type === 'scale'"
        class="flex flex-col gap-4 sm:w-fit"
      >
        <div
          role="radiogroup"
          :aria-label="field.label"
          class="flex items-center justify-between gap-1 sm:gap-1.75"
        >
          <label
            v-for="value in scaleValues(field)"
            :key="value"
            class="flex size-7 cursor-pointer items-center justify-center rounded-[4px] border border-line bg-raised text-sm font-bold text-ink has-checked:border-2 has-checked:border-ink has-checked:bg-ink has-checked:text-ink-inverse has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink/40 sm:size-9 sm:text-base"
          >
            <input
              v-model="answers[field.id]"
              type="radio"
              :name="`field-${field.id}`"
              :value="value"
              class="sr-only"
            />
            {{ value }}
          </label>
        </div>
        <div
          v-if="field.scale?.minLabel || field.scale?.maxLabel"
          class="flex justify-between gap-4 text-sm text-ink/70 sm:text-base"
        >
          <span :lang="textLang(field.scale.minLabel)">
            {{ field.scale.minLabel }}
          </span>
          <span :lang="textLang(field.scale.maxLabel)" class="text-right">
            {{ field.scale.maxLabel }}
          </span>
        </div>
        <button
          v-if="!field.required && answers[field.id] !== undefined"
          type="button"
          class="w-fit cursor-pointer text-sm text-subtle underline underline-offset-4 hover:text-ink"
          @click="answers[field.id] = undefined"
        >
          Clear
        </button>
      </div>
      <div v-else-if="field.type === 'file'">
        <div
          v-if="fileAnswer(field)"
          class="flex items-center justify-between gap-3 rounded-[4px] border border-line bg-raised px-4 py-3"
        >
          <span
            class="flex min-w-0 items-center gap-2 text-sm font-medium text-ink sm:text-base"
          >
            <UIcon name="i-lucide-paperclip" class="size-4 shrink-0" />
            <span class="truncate" data-ph-mask>{{
              fileAnswer(field)!.name
            }}</span>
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
          <span class="text-sm font-medium text-ink sm:text-base">
            {{
              uploadingFieldIds.includes(field.id)
                ? 'Uploading…'
                : 'Choose a file'
            }}
          </span>
          <span class="text-xs text-subtle sm:text-sm">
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
