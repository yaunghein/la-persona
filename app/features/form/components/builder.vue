<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { useSortable } from '@vueuse/integrations/useSortable';
import {
  FORM_FIELDS_MAX,
  FORM_OPTIONS_MAX,
  FORM_SUBMIT_LABEL_MAX,
  FORM_TITLE_MAX,
  visibleFieldOptions,
  visibleFormFields,
  type FormDetail,
  type FormFieldType,
  type FormInputType,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';

type FieldKind = `input:${FormInputType}` | Exclude<FormFieldType, 'input'>;

type DraftOption = { id?: string; key: string; label: string };
type DraftField = {
  id?: string;
  key: string;
  kind: FieldKind;
  label: string;
  required: boolean;
  helpText: string;
  placeholder: string;
  options: DraftOption[];
  sendsConfirmation: boolean;
};
type Draft = {
  title: string;
  description: string;
  submitLabel: string;
  fields: DraftField[];
};

const props = defineProps<{
  form: FormDetail;
  kinds: { value: FieldKind; label: string; icon: string }[];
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
    fields: visibleFormFields(form.fields).map((field) => ({
      id: field.id,
      key: field.id,
      kind:
        field.type === 'input'
          ? (`input:${field.inputType ?? 'text'}` as FieldKind)
          : (field.type as FieldKind),
      label: field.label,
      required: field.required,
      helpText: field.helpText,
      placeholder: field.placeholder,
      options: visibleFieldOptions(field).map((option) => ({
        id: option.id,
        key: option.id,
        label: option.label,
      })),
      sendsConfirmation: !!field.sendsConfirmation,
    })),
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

const kindIcon = (kind: FieldKind) =>
  props.kinds.find((item) => item.value === kind)?.icon;

const hasOptions = (kind: FieldKind) =>
  kind === 'radio' || kind === 'checkboxes';
const hasPlaceholder = (kind: FieldKind) =>
  kind.startsWith('input:') || kind === 'textarea';

function newKey() {
  return crypto.randomUUID();
}

const addItems = computed<DropdownMenuItem[][]>(() => [
  props.kinds.map((kind) => ({
    label: kind.label,
    icon: kind.icon,
    onSelect: () => addField(kind.value),
  })),
]);

function addField(kind: FieldKind) {
  if (draft.value.fields.length >= FORM_FIELDS_MAX) {
    toast.add({
      title: `A form can have up to ${FORM_FIELDS_MAX} questions`,
      color: 'warning',
    });
    return;
  }
  draft.value.fields.push({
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
const sortableFields = computed({
  get: () => draft.value.fields,
  set: (fields) => {
    draft.value.fields = fields;
  },
});

watch(questionsEl, (el) => {
  if (!el) return;
  useSortable(questionsEl, sortableFields, {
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
  draft.value.fields.splice(index, 1);
}

function changeKind(field: DraftField, kind: FieldKind) {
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
function isKindLocked(field: DraftField) {
  return hasResponses.value && !!field.id;
}

function kindItems(field: DraftField) {
  return isKindLocked(field)
    ? props.kinds.filter((kind) => kind.value === field.kind)
    : props.kinds;
}

function addOption(field: DraftField) {
  if (field.options.length >= FORM_OPTIONS_MAX) return;
  field.options.push({
    key: newKey(),
    label: `Option ${field.options.length + 1}`,
  });
}

function removeOption(field: DraftField, index: number) {
  field.options.splice(index, 1);
}

function setConfirmation(field: DraftField, value: boolean) {
  for (const item of draft.value.fields) item.sendsConfirmation = false;
  field.sendsConfirmation = value;
}

function discard() {
  draft.value = toDraft(props.form);
}

function validationError() {
  if (!draft.value.title.trim()) return 'Give the form a title.';
  const blank = draft.value.fields.findIndex((field) => !field.label.trim());
  if (blank >= 0) return `Question ${blank + 1} needs a question.`;
  const noOptions = draft.value.fields.findIndex(
    (field) =>
      hasOptions(field.kind) &&
      !field.options.some((option) => option.label.trim())
  );
  if (noOptions >= 0)
    return `Question ${noOptions + 1} needs at least one option.`;
  return null;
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
    fields: draft.value.fields.map((field) => {
      const [type, inputType] = field.kind.split(':') as [
        FormFieldType,
        FormInputType | undefined,
      ];
      return {
        id: field.id,
        type,
        inputType,
        label: field.label.trim(),
        required: field.required,
        helpText: field.helpText.trim(),
        placeholder: hasPlaceholder(field.kind) ? field.placeholder.trim() : '',
        options: hasOptions(field.kind)
          ? field.options
              .filter((option) => option.label.trim())
              .map((option) => ({ id: option.id, label: option.label.trim() }))
          : undefined,
        sendsConfirmation:
          field.kind === 'input:email' ? field.sendsConfirmation : undefined,
      };
    }),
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
    </aside>

    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-col gap-1 px-1">
        <div class="flex items-baseline justify-between gap-4">
          <h2
            class="text-base font-medium tracking-[0.125rem] uppercase text-ink"
          >
            Questions
          </h2>
          <span class="text-sm tabular-nums text-subtle">
            {{ draft.fields.length }}/{{ FORM_FIELDS_MAX }}
          </span>
        </div>
      </div>

      <div ref="questionsEl" class="flex flex-col gap-4">
        <section
          v-for="(field, index) in draft.fields"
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
                    @update:model-value="changeKind(field, $event as FieldKind)"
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
        v-if="!draft.fields.length"
        class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-6 py-8 text-center"
      >
        <UIcon name="i-lucide-list-plus" class="size-6 text-subtle" />
        <p class="text-sm text-subtle">
          No questions yet. Add one to start building your&nbsp;form.
        </p>
      </div>

      <UDropdownMenu :items="addItems" :content="{ align: 'start' }">
        <UButton
          label="Add Question"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="h-10 w-full cursor-pointer justify-center rounded-lg border border-dashed border-line bg-transparent text-sm font-medium text-subtle hover:bg-ink/5 hover:text-ink"
          :disabled="draft.fields.length >= FORM_FIELDS_MAX"
        />
      </UDropdownMenu>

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

<style scoped>
:deep(.sortable-ghost) {
  opacity: 0.35;
}

:deep(.sortable-drag) {
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}
</style>
