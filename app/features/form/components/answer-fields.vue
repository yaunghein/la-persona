<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
import { format } from 'date-fns';
import {
  isGridField,
  type FormField,
  type FormFieldOption,
  type FormGridAnswer,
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
// The box sits in a one-line container (1lh). Options with Burmese use the
// taller :lang(my) line height, so the card takes it too and the box stays
// level with the first line.
const choiceUi = {
  fieldset: 'gap-2',
  item: 'rounded-[4px] border-line bg-raised text-sm has-data-[state=checked]:border-line has-[[lang=my]]:leading-[1.75]',
  container: 'h-[1lh]',
  label: 'text-sm text-ink',
  base: 'ring-ink/40',
};
const formFieldUi = {
  label: 'text-sm font-medium text-ink',
  description: 'mt-1 text-xs text-subtle',
  container: 'mt-3',
  error: 'mt-2 text-sm',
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
function fieldError(field: FormField) {
  return (
    props.errors[field.id] ??
    (touchedIds.value.has(field.id) ? liveErrors.value[field.id] : undefined)
  );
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

const gridPicks = (field: FormField, row: FormFieldOption) =>
  [(answers.value[field.id] as FormGridAnswer)[row.id] ?? []].flat();

function pickGridColumn(
  field: FormField,
  row: FormFieldOption,
  column: FormFieldOption,
  checked: boolean
) {
  const picks = { ...(answers.value[field.id] as FormGridAnswer) };
  if (field.type === 'radio_grid') {
    picks[row.id] = column.id;
  } else {
    // Kept in column order, so the stored list doesn't depend on click order.
    const ids = (field.options ?? [])
      .filter((option) =>
        option.id === column.id
          ? checked
          : gridPicks(field, row).includes(option.id)
      )
      .map((option) => option.id);
    if (ids.length) picks[row.id] = ids;
    else delete picks[row.id];
  }
  answers.value[field.id] = picks;
}

function clearGridRow(field: FormField, row: FormFieldOption) {
  const picks = { ...(answers.value[field.id] as FormGridAnswer) };
  delete picks[row.id];
  answers.value[field.id] = picks;
}

function onFileChange(field: FormField, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) emit('upload', field, file);
}
</script>

<template>
  <div class="flex flex-col gap-6">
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
        class="mb-3 block h-auto max-h-96 w-auto max-w-full rounded-md"
      />
      <UiPhoneField
        v-if="field.type === 'input' && field.inputType === 'phone'"
        v-model="phoneAnswer(field).number"
        v-model:country-code="phoneAnswer(field).countryCode"
        :placeholder="field.placeholder || undefined"
        variant="subtle"
        size="xl"
      />
      <UPopover
        v-else-if="field.type === 'input' && field.inputType === 'date'"
        :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
        :ui="{ content: 'border border-line bg-surface' }"
      >
        <button
          type="button"
          class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm"
          :class="answers[field.id] ? 'text-ink' : 'text-ink/50'"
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
        :ui="choiceUi"
      >
        <template #label="{ item }">
          <span :lang="textLang(item.label)">{{ item.label }}</span>
        </template>
      </URadioGroup>
      <UCheckboxGroup
        v-else-if="field.type === 'checkboxes'"
        v-model="answers[field.id] as string[]"
        :items="field.options ?? []"
        value-key="id"
        label-key="label"
        color="neutral"
        variant="card"
        :ui="choiceUi"
      >
        <template #label="{ item }">
          <span :lang="textLang(item.label)">{{ item.label }}</span>
        </template>
      </UCheckboxGroup>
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
          base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink data-placeholder:text-ink/50',
          content: 'border border-line bg-surface',
          item: 'text-ink data-highlighted:bg-raised',
        }"
      >
        <template #item-label="{ item }">
          <span :lang="textLang(item.label)">{{ item.label }}</span>
        </template>
      </USelect>
      <div
        v-else-if="isGridField(field.type)"
        class="hide-scrollbar relative overflow-x-auto"
      >
        <!-- Same table on every screen; narrow ones scroll sideways with the row labels pinned.
             Burmese has long runs without spaces, so labels wrap anywhere and cells may shrink below them.
             Kept inside the branch: a comment between v-if branches breaks hydration in dev. -->
        <div
          class="w-full [--grid-template:minmax(8rem,12rem)_repeat(var(--grid-columns),minmax(5.5rem,1fr))]"
          :style="{
            '--grid-columns': field.options?.length ?? 1,
            minWidth: `calc(8rem + ${field.options?.length ?? 1} * 5.5rem)`,
          }"
        >
          <div
            class="grid grid-cols-(--grid-template) items-end pb-2"
            aria-hidden="true"
          >
            <span
              class="sticky left-0 z-1 self-stretch border-r border-line bg-surface"
            />
            <span
              v-for="column in field.options"
              :key="column.id"
              :lang="textLang(column.label)"
              class="min-w-0 px-1 text-center text-xs wrap-anywhere text-subtle"
            >
              {{ column.label }}
            </span>
          </div>
          <div
            v-for="row in field.rows"
            :key="row.id"
            :role="field.type === 'radio_grid' ? 'radiogroup' : 'group'"
            :aria-labelledby="`grid-row-${field.id}-${row.id}`"
            class="grid grid-cols-(--grid-template) items-stretch border-t border-line"
          >
            <div
              class="sticky left-0 z-1 flex min-w-0 items-center justify-between gap-1 border-r border-line bg-surface py-3 pr-2"
            >
              <span
                :id="`grid-row-${field.id}-${row.id}`"
                :lang="textLang(row.label)"
                class="min-w-0 text-sm wrap-anywhere text-ink"
              >
                {{ row.label }}
              </span>
              <!-- A picked radio can't be unpicked, so optional rows get a way back. Its space is always kept so picking doesn't shift the row. -->
              <button
                v-if="field.type === 'radio_grid' && !field.required"
                type="button"
                class="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-subtle hover:bg-raised hover:text-ink"
                :class="{ invisible: !gridPicks(field, row).length }"
                :aria-label="`Clear ${row.label}`"
                @click="clearGridRow(field, row)"
              >
                <UIcon name="i-lucide-x" class="size-3.5" />
              </button>
            </div>
            <label
              v-for="column in field.options"
              :key="column.id"
              class="flex cursor-pointer items-center justify-center py-3"
            >
              <span class="relative flex shrink-0">
                <input
                  :type="field.type === 'radio_grid' ? 'radio' : 'checkbox'"
                  :name="`grid-${field.id}-${row.id}`"
                  :value="column.id"
                  :checked="gridPicks(field, row).includes(column.id)"
                  class="peer size-5 cursor-pointer appearance-none border-2 border-ink/30 bg-raised transition-colors checked:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink/40"
                  :class="
                    field.type === 'radio_grid'
                      ? 'rounded-full checked:border-6'
                      : 'rounded-[4px] checked:bg-ink'
                  "
                  @change="
                    pickGridColumn(
                      field,
                      row,
                      column,
                      ($event.target as HTMLInputElement).checked
                    )
                  "
                />
                <UIcon
                  v-if="field.type === 'checkbox_grid'"
                  name="i-lucide-check"
                  class="pointer-events-none absolute inset-0.5 hidden size-4 text-ink-inverse peer-checked:block"
                />
              </span>
              <span class="sr-only">{{ column.label }}</span>
            </label>
          </div>
        </div>
      </div>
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
