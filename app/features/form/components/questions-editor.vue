<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { useSortable } from '@vueuse/integrations/useSortable';
import {
  FORM_FIELDS_MAX,
  FORM_OPTIONS_MAX,
  type FormTemplate,
} from '~~/shared/contracts/form';
import type {
  FormDraftField,
  FormFieldKind,
} from '~/features/form/utils/form-question-drafts';

// The question list of the form builder; opportunities and templates use it too.
const props = defineProps<{
  /** Saved questions with answers keep their kind. */
  hasResponses?: boolean;
  /** Forms can email visitors a copy; opportunities and templates can't. */
  allowConfirmation?: boolean;
  /** Offered while there are no questions yet. */
  templates?: FormTemplate[];
}>();

const fields = defineModel<FormDraftField[]>({ required: true });

const toast = useToast();
const kinds = FORM_FIELD_KINDS;

const inputUi = {
  base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};
const selectUi = {
  base: 'h-11.75 w-full rounded-[4px] border border-line bg-raised ps-10 pe-9 text-sm text-ink',
  leading: 'ps-4',
  leadingIcon: 'size-4 text-subtle',
  trailing: 'pe-3',
  trailingIcon: 'size-4 text-subtle',
  value: 'truncate text-ink',
  content: 'border border-line bg-surface',
  item: 'text-ink data-[highlighted]:bg-raised',
  itemLeadingIcon: 'size-4',
};
// The default unchecked track matches the card; give it some contrast.
const switchUi = {
  base: 'data-[state=unchecked]:bg-ink/20',
  label: 'text-sm font-normal text-subtle',
};

const kindIcon = (kind: FormFieldKind) =>
  kinds.find((item) => item.value === kind)?.icon;
const hasOptions = hasFieldOptions;
const hasPlaceholder = hasFieldPlaceholder;

function newKey() {
  return crypto.randomUUID();
}

const addItems = computed<DropdownMenuItem[][]>(() => [
  kinds.map((kind) => ({
    label: kind.label,
    icon: kind.icon,
    onSelect: () => addField(kind.value),
  })),
]);

const templateItems = computed<DropdownMenuItem[][]>(() => [
  (props.templates ?? []).map((template) => ({
    label: template.name,
    icon: template.isBuiltIn ? 'i-lucide-sparkles' : 'i-lucide-layout-template',
    onSelect: () => {
      fields.value = toQuestionDrafts(template.fields, { asCopy: true });
    },
  })),
]);

function addField(kind: FormFieldKind) {
  if (fields.value.length >= FORM_FIELDS_MAX) {
    toast.add({
      title: `Add up to ${FORM_FIELDS_MAX} questions`,
      color: 'warning',
    });
    return;
  }
  fields.value.push({
    key: newKey(),
    kind,
    label: '',
    required: false,
    helpText: '',
    placeholder: '',
    options: hasOptions(kind)
      ? [
          { key: newKey(), label: 'Option 1' },
          { key: newKey(), label: 'Option 2' },
        ]
      : [],
    sendsConfirmation: false,
  });
}

const questionsEl = ref<HTMLElement | null>(null);

watch(questionsEl, (el) => {
  if (!el) return;
  useSortable(questionsEl, fields, {
    animation: 200,
    forceFallback: true,
    handle: '.drag-handle',
    draggable: '.sortable-question',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
  });
});

function removeField(index: number) {
  fields.value.splice(index, 1);
}

function changeKind(field: FormDraftField, kind: FormFieldKind) {
  field.kind = kind;
  if (hasOptions(kind) && !field.options.length) {
    field.options = [
      { key: newKey(), label: 'Option 1' },
      { key: newKey(), label: 'Option 2' },
    ];
  }
  if (kind !== 'input:email') field.sendsConfirmation = false;
}

/** A saved field with answers keeps its kind; text ↔ email would break old rows. */
function isKindLocked(field: FormDraftField) {
  return !!props.hasResponses && !!field.id;
}

function kindItems(field: FormDraftField) {
  return isKindLocked(field)
    ? kinds.filter((kind) => kind.value === field.kind)
    : kinds;
}

function addOption(field: FormDraftField) {
  if (field.options.length >= FORM_OPTIONS_MAX) return;
  field.options.push({
    key: newKey(),
    label: `Option ${field.options.length + 1}`,
  });
}

function removeOption(field: FormDraftField, index: number) {
  field.options.splice(index, 1);
}

function setConfirmation(field: FormDraftField, value: boolean) {
  for (const item of fields.value) item.sendsConfirmation = false;
  field.sendsConfirmation = value;
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-3">
    <div class="flex flex-col gap-1 px-1">
      <div class="flex items-baseline justify-between gap-4">
        <h2
          class="text-base font-medium tracking-[0.125rem] uppercase text-ink"
        >
          Questions
        </h2>
        <span class="text-sm tabular-nums text-subtle">
          {{ fields.length }}/{{ FORM_FIELDS_MAX }}
        </span>
      </div>
    </div>

    <div ref="questionsEl" class="flex flex-col gap-4">
      <section
        v-for="(field, index) in fields"
        :key="field.key"
        class="sortable-question flex items-start gap-1 rounded-lg bg-surface py-3 pr-3 pl-1"
      >
        <UTooltip text="Drag to reorder">
          <button
            type="button"
            class="drag-handle inline-flex h-11.75 w-8 shrink-0 items-center justify-center rounded-[4px] text-subtle hover:text-ink"
            :aria-label="`Drag to reorder question ${index + 1}`"
          >
            <UIcon name="i-lucide-grip-vertical" class="size-4.5" />
          </button>
        </UTooltip>

        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <!-- Phones: type and delete share a row, the question goes below. -->
          <div
            class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_auto]"
          >
            <UTooltip
              text="Locked because this question already has answers."
              :disabled="!isKindLocked(field)"
            >
              <!-- Wrapper: the tooltip's data-state would override the select's. -->
              <div class="order-1 min-w-0">
                <USelect
                  :model-value="field.kind"
                  :items="kindItems(field)"
                  value-key="value"
                  :leading-icon="kindIcon(field.kind)"
                  :trailing-icon="
                    isKindLocked(field) ? 'i-lucide-lock' : undefined
                  "
                  :disabled="isKindLocked(field)"
                  aria-label="Answer type"
                  color="neutral"
                  class="w-full"
                  :ui="selectUi"
                  @update:model-value="
                    changeKind(field, $event as FormFieldKind)
                  "
                />
              </div>
            </UTooltip>
            <UInput
              v-model="field.label"
              placeholder="Question, e.g. Your name"
              maxlength="200"
              :aria-label="`Question ${index + 1}`"
              class="order-3 col-span-2 min-w-0 sm:order-2 sm:col-span-1"
              :ui="inputUi"
            />
            <UTooltip text="Remove question">
              <UButton
                icon="i-lucide-trash-2"
                color="neutral"
                :ui="{ leadingIcon: 'size-4.5' }"
                class="order-2 size-11.75 shrink-0 cursor-pointer justify-center rounded-[4px] bg-ink/5 p-0 text-ink/60 hover:bg-error/10 hover:text-error sm:order-3"
                :aria-label="`Remove question ${index + 1}`"
                @click="removeField(index)"
              />
            </UTooltip>
          </div>

          <div
            class="grid grid-cols-1 gap-2"
            :class="hasPlaceholder(field.kind) && 'sm:grid-cols-2'"
          >
            <label class="flex min-w-0 flex-col gap-1">
              <span class="text-sm text-subtle">Help text</span>
              <UInput
                v-model="field.helpText"
                placeholder="Shown under the question"
                maxlength="500"
                class="w-full"
                :ui="inputUi"
              />
            </label>
            <label
              v-if="hasPlaceholder(field.kind)"
              class="flex min-w-0 flex-col gap-1"
            >
              <span class="text-sm text-subtle">Placeholder</span>
              <UInput
                v-model="field.placeholder"
                placeholder="Example inside the empty box"
                maxlength="200"
                class="w-full"
                :ui="inputUi"
              />
            </label>
          </div>

          <div v-if="hasOptions(field.kind)" class="flex flex-col gap-1.5">
            <div
              v-for="(option, optionIndex) in field.options"
              :key="option.key"
              class="flex items-center gap-2"
            >
              <UInput
                v-model="option.label"
                maxlength="200"
                :aria-label="`Option ${optionIndex + 1}`"
                class="min-w-0 flex-1"
                :ui="inputUi"
              />
              <UTooltip text="Remove option">
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  :ui="{ leadingIcon: 'size-4.5' }"
                  class="size-11.75 shrink-0 cursor-pointer justify-center rounded-[4px] bg-ink/5 p-0 text-ink/60 hover:bg-error/10 hover:text-error"
                  aria-label="Remove option"
                  :disabled="field.options.length <= 1"
                  @click="removeOption(field, optionIndex)"
                />
              </UTooltip>
            </div>
            <UButton
              label="Add option"
              leading-icon="i-lucide-plus"
              color="neutral"
              variant="ghost"
              class="h-8 w-fit cursor-pointer rounded-full px-3 text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
              :ui="{ leadingIcon: 'size-4' }"
              :disabled="field.options.length >= FORM_OPTIONS_MAX"
              @click="addOption(field)"
            />
          </div>

          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
            <USwitch
              v-model="field.required"
              color="neutral"
              label="Required"
              :ui="switchUi"
            />
            <div
              v-if="field.kind === 'input:email'"
              class="flex items-center gap-1.5"
            >
              <USwitch
                :model-value="field.sendsConfirmation"
                color="neutral"
                label="Email visitors a copy"
                :ui="switchUi"
                @update:model-value="setConfirmation(field, $event)"
              />
              <UTooltip
                text="Visitors get their answers by email. One email question per form, at most one copy per address a day."
              >
                <UIcon
                  name="i-material-symbols:info-outline"
                  class="size-4 text-subtle"
                  tabindex="0"
                />
              </UTooltip>
            </div>
          </div>
        </div>
      </section>
    </div>

    <div
      v-if="!fields.length"
      class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-6 py-8 text-center"
    >
      <UIcon name="i-lucide-list-plus" class="size-6 text-subtle" />
      <p class="text-sm text-subtle">
        No questions yet. Add one to start building your&nbsp;form.
      </p>
      <UDropdownMenu
        v-if="templates?.length"
        :items="templateItems"
        :content="{ align: 'center' }"
      >
        <UButton
          label="Start from a template"
          leading-icon="i-lucide-layout-template"
          trailing-icon="i-lucide-chevron-down"
          color="neutral"
          variant="ghost"
          class="mt-1 h-9 cursor-pointer rounded-full px-4 bg-ink/5 text-sm font-medium text-ink hover:bg-ink/10"
          :ui="{ leadingIcon: 'size-4', trailingIcon: 'size-4' }"
        />
      </UDropdownMenu>
    </div>

    <UDropdownMenu :items="addItems" :content="{ align: 'start' }">
      <UButton
        label="Add Question"
        leading-icon="i-lucide-plus"
        color="neutral"
        class="h-10 w-full cursor-pointer justify-center rounded-lg border border-dashed border-line bg-transparent text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
        :disabled="fields.length >= FORM_FIELDS_MAX"
      />
    </UDropdownMenu>
  </div>
</template>

<style scoped>
:deep(.sortable-ghost) {
  opacity: 0.35;
}

:deep(.sortable-drag) {
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}
</style>
