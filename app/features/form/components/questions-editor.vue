<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { onClickOutside } from '@vueuse/core';
import { useSortable } from '@vueuse/integrations/useSortable';
import {
  FORM_FIELDS_MAX,
  FORM_GRID_COLUMNS_MAX,
  FORM_GRID_ROWS_MAX,
  FORM_OPTIONS_MAX,
  FORM_SCALE_LABEL_MAX,
  FORM_SCALE_MAX,
  FORM_SECTION_DESCRIPTION_MAX,
  FORM_SECTION_TITLE_MAX,
  type FormTemplate,
} from '~~/shared/contracts/form';
import {
  EVENT_IMAGE_MAX_BYTES,
  EVENT_IMAGE_TYPES,
} from '~~/shared/utils/event-media';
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
  /** Inside a slideover, which is already surface-colored: tint the cards so they stand apart. */
  nested?: boolean;
  /** Event forms are filled before signing in, where files can't be uploaded. */
  noFiles?: boolean;
}>();

const fields = defineModel<FormDraftField[]>({ required: true });

const toast = useToast();
const { organizationSlug } = useOrganizationSlug();
const kinds = props.noFiles
  ? FORM_FIELD_KINDS.filter((kind) => kind.value !== 'file')
  : FORM_FIELD_KINDS;

const inputUi = {
  base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};
// Secondary inputs are a single underline, so an open question isn't a stack of boxes.
const lineInputUi = {
  base: 'h-10 rounded-none border-b border-line bg-transparent px-0 text-sm text-ink transition-colors placeholder:text-ink/40 focus:border-ink/50',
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

const scaleStartItems = [0, 1];
const scaleEndItems = Array.from(
  { length: FORM_SCALE_MAX - 1 },
  (_, index) => index + 2
);
const scaleSelectUi = {
  base: 'h-10 w-20 rounded-[4px] border border-line bg-raised text-sm text-ink',
  content: 'border border-line bg-surface',
  item: 'text-ink data-[highlighted]:bg-raised',
};

const kindIcon = (kind: FormFieldKind) =>
  kinds.find((item) => item.value === kind)?.icon;
const kindLabel = (kind: FormFieldKind) =>
  kinds.find((item) => item.value === kind)?.label;

// Only one question shows its controls; the rest read like the form itself.
const activeKey = ref<string | null>(null);

async function openQuestion(key: string) {
  activeKey.value = key;
  await nextTick();
  document.getElementById(`question-${key}`)?.focus();
}
const hasOptions = hasFieldOptions;
const hasRows = hasFieldRows;
const hasPlaceholder = hasFieldPlaceholder;

type OptionList = {
  title?: string;
  singular: 'Option' | 'Row' | 'Column';
  items: FormDraftField['options'];
  max: number;
};
/** The lists a question edits: its options, or a grid's rows and columns. */
function optionLists(field: FormDraftField): OptionList[] {
  if (!hasRows(field.kind)) {
    return [
      { singular: 'Option', items: field.options, max: FORM_OPTIONS_MAX },
    ];
  }
  return [
    {
      title: 'Rows',
      singular: 'Row',
      items: field.rows,
      max: FORM_GRID_ROWS_MAX,
    },
    {
      title: 'Columns',
      singular: 'Column',
      items: field.options,
      max: FORM_GRID_COLUMNS_MAX,
    },
  ];
}
// Dropdown options and grid rows are numbered; the rest show the control.
function optionMarker(field: FormDraftField, list: OptionList) {
  if (field.kind === 'dropdown' || list.singular === 'Row') return null;
  return field.kind === 'radio' || field.kind === 'radio_grid'
    ? 'i-lucide-circle'
    : 'i-lucide-square';
}
const starterItems = (singular: OptionList['singular']) => [
  { key: newKey(), label: `${singular} 1` },
  { key: newKey(), label: `${singular} 2` },
];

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
      fields.value = toQuestionDrafts(
        props.noFiles
          ? template.fields.filter((field) => field.type !== 'file')
          : template.fields,
        { asCopy: true }
      );
      activeKey.value = null;
    },
  })),
]);

const questionCount = computed(
  () => fields.value.filter((field) => !isSectionDraft(field)).length
);
// Questions and sections are numbered on their own; section 1 is the form's header.
const numbers = computed(() => {
  const byKey = new Map<string, number>();
  let question = 0;
  let section = 1;
  for (const field of fields.value) {
    byKey.set(field.key, isSectionDraft(field) ? ++section : ++question);
  }
  return { byKey, sections: section };
});
const numberOf = (field: FormDraftField) => numbers.value.byKey.get(field.key);

function hasRoomForQuestion() {
  if (questionCount.value < FORM_FIELDS_MAX) return true;
  toast.add({
    title: `Add up to ${FORM_FIELDS_MAX} questions`,
    color: 'warning',
  });
  return false;
}

function addField(kind: FormFieldKind) {
  if (!hasRoomForQuestion()) return;
  const key = newKey();
  fields.value.push({
    key,
    kind,
    label: '',
    required: false,
    helpText: '',
    placeholder: '',
    imageKey: null,
    options: hasRows(kind)
      ? starterItems('Column')
      : hasOptions(kind)
        ? starterItems('Option')
        : [],
    rows: hasRows(kind) ? starterItems('Row') : [],
    scale: defaultFormScale(),
  });
  openQuestion(key);
}

const questionsEl = ref<HTMLElement | null>(null);

// Clicking away closes the open question. Menus and selects render in a
// portal outside the list, so picking from them must not count as away.
onClickOutside(
  questionsEl,
  () => {
    activeKey.value = null;
  },
  { ignore: ['[data-reka-popper-content-wrapper]'] }
);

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

/** The copy is a new question. */
function duplicateField(index: number) {
  if (!hasRoomForQuestion()) return;
  const source = fields.value[index]!;
  const key = newKey();
  fields.value.splice(index + 1, 0, {
    ...source,
    id: undefined,
    key,
    options: source.options.map((option) => ({
      label: option.label,
      key: newKey(),
    })),
    rows: source.rows.map((row) => ({ label: row.label, key: newKey() })),
    scale: { ...source.scale },
  });
  openQuestion(key);
}

function removeField(index: number) {
  fields.value.splice(index, 1);
}

function addSection() {
  const section = newSectionDraft();
  const openIndex = fields.value.findIndex(
    (field) => field.key === activeKey.value
  );
  if (openIndex >= 0) fields.value.splice(openIndex + 1, 0, section);
  else fields.value.push(section);
  activeKey.value = null;
}

function changeKind(field: FormDraftField, kind: FormFieldKind) {
  field.kind = kind;
  if (hasOptions(kind) && !field.options.length) {
    field.options = starterItems(hasRows(kind) ? 'Column' : 'Option');
  }
  if (hasRows(kind) && !field.rows.length) field.rows = starterItems('Row');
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

function addOption(list: OptionList) {
  if (list.items.length >= list.max) return;
  list.items.push({
    key: newKey(),
    label: `${list.singular} ${list.items.length + 1}`,
  });
}

function removeOption(list: OptionList, index: number) {
  list.items.splice(index, 1);
}

// Like Google Forms, a picked image uploads right away and shows in place.
const imageInput = ref<HTMLInputElement | null>(null);
const imageTargetKey = ref<string | null>(null);
const uploadingImageKeys = ref(new Set<string>());

function chooseImage(field: FormDraftField) {
  imageTargetKey.value = field.key;
  imageInput.value?.click();
}

async function uploadQuestionImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const key = imageTargetKey.value;
  input.value = '';
  if (!file || !key) return;
  if (
    !EVENT_IMAGE_TYPES.includes(file.type) ||
    file.size > EVENT_IMAGE_MAX_BYTES
  ) {
    toast.add({
      title: 'Invalid image',
      description: 'Use a JPEG, PNG or WebP up to 5 MB.',
      color: 'warning',
    });
    return;
  }
  uploadingImageKeys.value.add(key);
  try {
    const imageKey = await uploadImage(
      file,
      { organizationSlug: organizationSlug.value },
      { maxSizeMB: 0.8, maxWidthOrHeight: 1600 }
    );
    // The question may have been removed while the image uploaded.
    const field = fields.value.find((item) => item.key === key);
    if (field) field.imageKey = imageKey;
  } catch (error) {
    toast.add({
      title: 'Could not upload the image',
      description: apiErrorMessage(error),
      color: 'error',
    });
  } finally {
    uploadingImageKeys.value.delete(key);
  }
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
          {{ questionCount }}/{{ FORM_FIELDS_MAX }}
        </span>
      </div>
    </div>

    <!-- Questions every form of this kind has, shown above the editable ones. -->
    <div v-if="numbers.sections > 1" class="flex flex-col" aria-hidden="true">
      <span
        class="w-fit rounded-t-lg bg-ink px-4 py-2 text-sm font-medium text-ink-inverse"
      >
        Section 1 of {{ numbers.sections }}
      </span>
      <span class="h-1.5 rounded-tr-lg bg-ink" />
    </div>

    <slot name="fixed" />

    <div ref="questionsEl" class="flex flex-col gap-3">
      <section
        v-for="(field, index) in fields"
        :key="field.key"
        class="sortable-question group relative rounded-lg"
        :class="
          isSectionDraft(field)
            ? 'mt-5'
            : [
                nested ? 'bg-ink/3' : 'bg-surface',
                activeKey === field.key && 'ring-1 ring-ink/15',
              ]
        "
      >
        <span
          v-if="activeKey === field.key"
          class="absolute inset-y-4 left-0 w-0.5 rounded-full bg-ink"
          aria-hidden="true"
        />
        <button
          type="button"
          class="drag-handle absolute left-1/2 z-1 flex h-6 w-10 -translate-x-1/2 cursor-grab items-center justify-center rounded text-subtle hover:text-ink focus-visible:opacity-100 active:cursor-grabbing"
          :class="[
            isSectionDraft(field) ? 'top-11' : 'top-0.5',
            activeKey !== field.key &&
              'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100',
          ]"
          :aria-label="`Drag to reorder ${isSectionDraft(field) ? 'section' : 'question'} ${numberOf(field)}`"
        >
          <UIcon name="i-lucide-grip-horizontal" class="size-4" />
        </button>

        <div v-if="isSectionDraft(field)" class="flex flex-col">
          <span
            class="w-fit rounded-t-lg bg-ink px-4 py-2 text-sm font-medium text-ink-inverse"
          >
            Section {{ numberOf(field) }} of {{ numbers.sections }}
          </span>
          <div
            class="flex flex-col gap-3 rounded-lg rounded-tl-none border-t-6 border-ink px-5 pt-6 pb-4"
            :class="nested ? 'bg-ink/3' : 'bg-surface'"
          >
            <div class="flex items-start gap-3">
              <UInput
                v-model="field.label"
                variant="none"
                placeholder="Untitled section"
                :maxlength="FORM_SECTION_TITLE_MAX"
                :aria-label="`Section ${numberOf(field)} title`"
                class="min-w-0 flex-1"
                :ui="{
                  base: 'h-11 rounded-none border-b border-line bg-transparent px-0 text-lg font-medium text-ink placeholder:text-ink/40 focus:border-ink/50',
                }"
              />
              <UTooltip text="Remove section">
                <UButton
                  icon="i-lucide-trash-2"
                  color="neutral"
                  variant="ghost"
                  :ui="{ leadingIcon: 'size-4.5' }"
                  class="mt-1 size-9 shrink-0 cursor-pointer justify-center rounded-full p-0 text-subtle hover:bg-error/10 hover:text-error"
                  :aria-label="`Remove section ${numberOf(field)}`"
                  @click="removeField(index)"
                />
              </UTooltip>
            </div>
            <UTextarea
              v-model="field.helpText"
              variant="none"
              placeholder="Description (optional)"
              :maxlength="FORM_SECTION_DESCRIPTION_MAX"
              :rows="1"
              autoresize
              :aria-label="`Section ${numberOf(field)} description`"
              class="w-full"
              :ui="{
                base: 'rounded-none border-b border-line bg-transparent px-0 text-sm text-ink placeholder:text-ink/40 focus:border-ink/50',
              }"
            />
          </div>
        </div>

        <!-- Closed: reads like the question visitors will see. -->
        <div
          v-else-if="activeKey !== field.key"
          tabindex="0"
          :aria-label="`Edit question ${numberOf(field)}`"
          class="cursor-pointer rounded-lg px-5 pt-6 pb-5 outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
          @click="openQuestion(field.key)"
          @keydown.enter.prevent="openQuestion(field.key)"
          @keydown.space.prevent="openQuestion(field.key)"
        >
          <div class="flex items-start justify-between gap-4">
            <p
              class="min-w-0 text-base break-words"
              :class="field.label.trim() ? 'text-ink' : 'text-error/80'"
            >
              {{ field.label.trim() || 'Untitled question'
              }}<span v-if="field.required">*</span>
            </p>
            <span
              class="mt-1 flex shrink-0 items-center gap-1.5 text-xs text-subtle"
            >
              <UIcon :name="kindIcon(field.kind)!" class="size-3.5" />
              {{ kindLabel(field.kind) }}
            </span>
          </div>
          <p v-if="field.helpText.trim()" class="mt-1 text-sm text-subtle">
            {{ field.helpText }}
          </p>
          <UiSkeletonImage
            v-if="field.imageKey"
            :src="resolveObjectStorageUrl(field.imageKey)"
            alt=""
            class="mt-4 block h-auto w-full rounded-md"
          />
          <div v-if="hasRows(field.kind)" class="mt-4 flex flex-col gap-2.5">
            <p class="text-xs text-subtle">
              {{ field.options.map((option) => option.label).join(' · ') }}
            </p>
            <ul class="flex flex-col gap-2.5">
              <li
                v-for="(row, rowIndex) in field.rows"
                :key="row.key"
                class="flex items-center gap-3 text-sm text-ink/80"
              >
                <span class="w-4 text-subtle tabular-nums">
                  {{ rowIndex + 1 }}.
                </span>
                <span class="min-w-0 truncate">{{ row.label }}</span>
              </li>
            </ul>
          </div>
          <ul
            v-else-if="hasOptions(field.kind)"
            class="mt-4 flex flex-col gap-2.5"
          >
            <li
              v-for="(option, optionIndex) in field.options"
              :key="option.key"
              class="flex items-center gap-3 text-sm text-ink/80"
            >
              <span
                v-if="field.kind === 'dropdown'"
                class="w-4 text-subtle tabular-nums"
              >
                {{ optionIndex + 1 }}.
              </span>
              <UIcon
                v-else
                :name="
                  field.kind === 'radio' ? 'i-lucide-circle' : 'i-lucide-square'
                "
                class="size-4 shrink-0 text-subtle"
              />
              <span class="min-w-0 truncate">{{ option.label }}</span>
            </li>
          </ul>
          <p
            v-else-if="field.kind === 'scale'"
            class="mt-4 text-sm text-ink/80"
          >
            {{ field.scale.min }} – {{ field.scale.max
            }}<template
              v-if="field.scale.minLabel.trim() || field.scale.maxLabel.trim()"
            >
              · {{ field.scale.minLabel.trim() || '…' }} to
              {{ field.scale.maxLabel.trim() || '…' }}</template
            >
          </p>
          <p
            v-else
            class="mt-4 w-full border-b border-dashed border-line pb-2 text-sm text-ink/40 sm:w-1/2"
          >
            {{
              (hasPlaceholder(field.kind) && field.placeholder.trim()) ||
              kindLabel(field.kind)
            }}
          </p>
        </div>

        <!-- Open: the only question with controls. -->
        <div v-else class="flex flex-col gap-4 px-5 pt-7 pb-3">
          <div
            class="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]"
          >
            <div class="flex min-w-0 items-center gap-2">
              <UInput
                :id="`question-${field.key}`"
                v-model="field.label"
                placeholder="Question"
                maxlength="200"
                :aria-label="`Question ${numberOf(field)}`"
                class="min-w-0 flex-1"
                :ui="inputUi"
              />
              <UTooltip :text="field.imageKey ? 'Change image' : 'Add image'">
                <UButton
                  icon="i-lucide-image"
                  color="neutral"
                  variant="ghost"
                  :ui="{ leadingIcon: 'size-5' }"
                  class="size-11.75 shrink-0 cursor-pointer justify-center rounded-full p-0 text-subtle hover:bg-ink/5 hover:text-ink"
                  :aria-label="`${field.imageKey ? 'Change' : 'Add'} image for question ${numberOf(field)}`"
                  :loading="uploadingImageKeys.has(field.key)"
                  @click="chooseImage(field)"
                />
              </UTooltip>
            </div>
            <UTooltip
              text="Locked because this question already has answers."
              :disabled="!isKindLocked(field)"
            >
              <!-- Wrapper: the tooltip's data-state would override the select's. -->
              <div class="min-w-0">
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
          </div>

          <div
            v-if="field.imageKey"
            class="group/image relative w-full overflow-hidden rounded-md"
          >
            <UiSkeletonImage
              :src="resolveObjectStorageUrl(field.imageKey)"
              alt=""
              class="block h-auto w-full"
            />
            <!-- 4px in from a 6px corner, so a 2px corner of its own. -->
            <UButton
              icon="i-material-symbols:close-small"
              color="neutral"
              :aria-label="`Remove image from question ${numberOf(field)}`"
              :ui="{ leadingIcon: 'size-5' }"
              class="absolute top-1 right-1 size-7 cursor-pointer justify-center rounded-xs bg-raised/90 p-0 text-ink transition-opacity hover:bg-line pointer-fine:opacity-0 pointer-fine:group-focus-within/image:opacity-100 pointer-fine:group-hover/image:opacity-100"
              @click="
                () => {
                  field.imageKey = null;
                }
              "
            />
          </div>

          <div
            class="grid grid-cols-1 gap-x-6"
            :class="hasPlaceholder(field.kind) && 'sm:grid-cols-2'"
          >
            <UInput
              v-model="field.helpText"
              variant="none"
              placeholder="Help text (optional)"
              maxlength="500"
              aria-label="Help text, shown under the question"
              class="w-full"
              :ui="lineInputUi"
            />
            <UInput
              v-if="hasPlaceholder(field.kind)"
              v-model="field.placeholder"
              variant="none"
              placeholder="Placeholder (optional)"
              maxlength="200"
              aria-label="Placeholder, shown inside the empty answer"
              class="w-full"
              :ui="lineInputUi"
            />
          </div>

          <div
            v-if="hasOptions(field.kind)"
            class="grid grid-cols-1 gap-x-8 gap-y-4"
            :class="hasRows(field.kind) && 'sm:grid-cols-2'"
          >
            <div
              v-for="list in optionLists(field)"
              :key="list.singular"
              class="flex min-w-0 flex-col gap-1"
            >
              <p v-if="list.title" class="text-sm font-medium text-ink">
                {{ list.title }}
              </p>
              <div
                v-for="(option, optionIndex) in list.items"
                :key="option.key"
                class="group/option flex items-center gap-3"
              >
                <UIcon
                  v-if="optionMarker(field, list)"
                  :name="optionMarker(field, list)!"
                  class="size-4 shrink-0 text-subtle"
                />
                <span
                  v-else
                  class="w-4 shrink-0 text-sm text-subtle tabular-nums"
                >
                  {{ optionIndex + 1 }}.
                </span>
                <UInput
                  v-model="option.label"
                  variant="none"
                  maxlength="200"
                  :aria-label="`${list.singular} ${optionIndex + 1}`"
                  class="min-w-0 flex-1"
                  :ui="lineInputUi"
                />
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  :ui="{ leadingIcon: 'size-4' }"
                  class="size-8 shrink-0 cursor-pointer justify-center rounded-full p-0 text-subtle hover:bg-ink/5 hover:text-ink focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/option:opacity-100"
                  :aria-label="`Remove ${list.singular.toLowerCase()}`"
                  :disabled="list.items.length <= 1"
                  @click="removeOption(list, optionIndex)"
                />
              </div>
              <button
                v-if="list.items.length < list.max"
                type="button"
                class="flex h-10 w-fit cursor-pointer items-center gap-3 text-sm text-subtle hover:text-ink"
                @click="addOption(list)"
              >
                <UIcon name="i-lucide-plus" class="size-4" />
                Add {{ list.singular.toLowerCase() }}
              </button>
            </div>
          </div>

          <div v-if="field.kind === 'scale'" class="flex flex-col gap-3">
            <div class="flex items-center gap-3 text-sm text-subtle">
              <USelect
                v-model="field.scale.min"
                :items="scaleStartItems"
                aria-label="Scale starts at"
                color="neutral"
                :ui="scaleSelectUi"
              />
              to
              <USelect
                v-model="field.scale.max"
                :items="scaleEndItems"
                aria-label="Scale ends at"
                color="neutral"
                :ui="scaleSelectUi"
              />
            </div>
            <div class="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              <UInput
                v-model="field.scale.minLabel"
                variant="none"
                :placeholder="`Label for ${field.scale.min} (optional)`"
                :maxlength="FORM_SCALE_LABEL_MAX"
                aria-label="Label for the lowest number"
                class="w-full"
                :ui="lineInputUi"
              />
              <UInput
                v-model="field.scale.maxLabel"
                variant="none"
                :placeholder="`Label for ${field.scale.max} (optional)`"
                :maxlength="FORM_SCALE_LABEL_MAX"
                aria-label="Label for the highest number"
                class="w-full"
                :ui="lineInputUi"
              />
            </div>
          </div>

          <div
            class="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 pt-1"
          >
            <div class="ml-auto flex items-center gap-4">
              <UTooltip text="Duplicate question">
                <UButton
                  icon="i-lucide-copy"
                  color="neutral"
                  variant="ghost"
                  :ui="{ leadingIcon: 'size-4.5' }"
                  class="size-9 cursor-pointer justify-center rounded-full p-0 text-subtle hover:bg-ink/5 hover:text-ink"
                  :aria-label="`Duplicate question ${numberOf(field)}`"
                  :disabled="questionCount >= FORM_FIELDS_MAX"
                  @click="duplicateField(index)"
                />
              </UTooltip>
              <UTooltip text="Remove question">
                <UButton
                  icon="i-lucide-trash-2"
                  color="neutral"
                  variant="ghost"
                  :ui="{ leadingIcon: 'size-4.5' }"
                  class="size-9 cursor-pointer justify-center rounded-full p-0 text-subtle hover:bg-error/10 hover:text-error"
                  :aria-label="`Remove question ${numberOf(field)}`"
                  @click="removeField(index)"
                />
              </UTooltip>
              <span class="h-6 w-px bg-line" aria-hidden="true" />
              <USwitch
                v-model="field.required"
                color="neutral"
                label="Required"
                :ui="switchUi"
              />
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

    <input
      ref="imageInput"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      class="hidden"
      @change="uploadQuestionImage"
    />

    <div class="grid grid-cols-2 gap-3">
      <UDropdownMenu :items="addItems" :content="{ align: 'start' }">
        <UButton
          label="Add Question"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="h-10 w-full cursor-pointer justify-center rounded-lg border border-dashed border-line bg-transparent text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
          :disabled="questionCount >= FORM_FIELDS_MAX"
        />
      </UDropdownMenu>
      <UButton
        label="Add Section"
        leading-icon="i-lucide-rows-2"
        color="neutral"
        class="h-10 w-full cursor-pointer justify-center rounded-lg border border-dashed border-line bg-transparent text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
        :disabled="!questionCount"
        @click="addSection"
      />
    </div>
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
