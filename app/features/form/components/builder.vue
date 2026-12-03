<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { useSortable } from '@vueuse/integrations/useSortable';
import {
  FORM_FIELDS_MAX,
  FORM_OPTIONS_MAX,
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
  imageKey: string | null;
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
const { organizationSlug } = useOrganizationSlug();

const hasResponses = computed(() => props.form.submissionCount > 0);

function toDraft(form: FormDetail): Draft {
  return {
    title: form.title,
    description: form.description,
    imageKey: form.imageKey,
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
const imagePreview = ref<string | null>(props.form.imageUrl);
const imageFile = ref<File | null>(null);
const imageInputRef = ref<HTMLInputElement | null>(null);
const isUploading = ref(false);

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
    imagePreview.value = props.form.imageUrl;
    imageFile.value = null;
  }
);

const isDirty = computed(
  () => !!imageFile.value || JSON.stringify(draft.value) !== savedSnapshot.value
);

const formFieldClass =
  '[&_label]:mb-3 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';
const inputUi = {
  base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};
const selectUi = {
  base: 'h-[47px] w-full rounded-[4px] border border-line bg-raised px-4 text-sm text-ink',
  content: 'border border-line bg-surface',
  item: 'text-ink data-[highlighted]:bg-raised',
  value: 'text-ink',
  trailingIcon: 'text-subtle',
};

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

function onImageChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  ) {
    toast.add({
      title: 'Image not supported',
      description: 'Use a JPG, PNG or WebP image up to 5 MB.',
      color: 'warning',
    });
    return;
  }
  imageFile.value = file;
  imagePreview.value = URL.createObjectURL(file);
}

function removeImage() {
  imageFile.value = null;
  imagePreview.value = null;
  draft.value.imageKey = null;
}

function discard() {
  draft.value = toDraft(props.form);
  imagePreview.value = props.form.imageUrl;
  imageFile.value = null;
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

async function save() {
  const error = validationError();
  if (error) {
    toast.add({
      title: 'Please check your form',
      description: error,
      color: 'warning',
    });
    return;
  }

  let imageKey = draft.value.imageKey;
  if (imageFile.value) {
    isUploading.value = true;
    try {
      imageKey = await uploadImage(
        imageFile.value,
        { organizationSlug: organizationSlug.value },
        { maxSizeMB: 1.5, maxWidthOrHeight: 2400 }
      );
    } catch (uploadError) {
      toast.add({
        title: 'Image upload failed',
        description: apiErrorMessage(uploadError),
        color: 'error',
      });
      return;
    } finally {
      isUploading.value = false;
    }
  }

  isAwaitingOwnSave = true;
  emit('save', {
    title: draft.value.title.trim(),
    description: draft.value.description,
    imageKey,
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
  <div class="flex max-w-3xl flex-col gap-6 pb-24">
    <section class="flex flex-col gap-8 rounded-lg bg-surface p-6">
      <div class="flex flex-col gap-6">
        <div class="space-y-2">
          <p class="text-sm text-ink">Cover Image</p>
          <p class="text-sm text-subtle">
            Optional. Suggested ratio 4:3. Max Size 5 MB. JPEG, PNG
            or&nbsp;WebP.
          </p>
        </div>
        <div
          class="relative aspect-4/3 w-full max-w-md overflow-hidden rounded-lg border border-raised"
          :class="imagePreview ? '' : 'bg-canvas/50'"
        >
          <img
            v-if="imagePreview"
            :src="imagePreview"
            alt="Form cover preview"
            class="size-full object-cover"
          />
          <div class="absolute inset-0 flex items-center justify-center gap-2">
            <UButton
              :label="imagePreview ? 'Replace' : 'Upload Image'"
              leading-icon="i-lucide-upload"
              color="neutral"
              class="h-10 cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
              @click="imageInputRef?.click()"
            />
            <UButton
              v-if="imagePreview"
              label="Remove"
              color="neutral"
              class="h-10 cursor-pointer rounded-full bg-raised px-5 text-sm font-medium text-ink hover:bg-line"
              @click="removeImage"
            />
          </div>
          <input
            ref="imageInputRef"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="hidden"
            @change="onImageChange"
          />
        </div>
      </div>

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
    </section>

    <div class="flex flex-col gap-1 px-1">
      <h2 class="text-xl font-medium tracking-[0.125rem] uppercase text-ink">
        Questions
      </h2>
      <p class="text-sm text-subtle">
        <template v-if="hasResponses">
          This form has responses. Removing a question hides it, and the answers
          already collected stay in&nbsp;Responses.
        </template>
        <template v-else>
          Add the details you want to collect from&nbsp;visitors.
        </template>
      </p>
    </div>

    <div ref="questionsEl" class="flex flex-col gap-6">
      <section
        v-for="(field, index) in draft.fields"
        :key="field.key"
        class="sortable-question flex flex-col gap-6 rounded-lg bg-surface p-6"
      >
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-1">
            <UTooltip text="Drag to reorder">
              <button
                type="button"
                class="drag-handle -ml-2 inline-flex h-9 w-8 shrink-0 cursor-grab items-center justify-center rounded-[4px] text-muted hover:bg-ink/5 active:cursor-grabbing"
                aria-label="Drag to reorder question"
              >
                <UIcon name="i-lucide-grip-vertical" class="size-4" />
              </button>
            </UTooltip>
            <p
              class="text-xs font-medium uppercase tracking-[1.2px] text-subtle"
            >
              Question {{ index + 1 }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <UTooltip text="Remove question">
              <UButton
                icon="i-lucide-trash-2"
                color="neutral"
                variant="ghost"
                class="size-8 cursor-pointer justify-center rounded-full text-ink hover:bg-ink/10"
                aria-label="Remove question"
                @click="removeField(index)"
              />
            </UTooltip>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_14rem]">
          <UFormField label="Question" :class="formFieldClass">
            <UInput
              v-model="field.label"
              placeholder="e.g. Your name"
              maxlength="200"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>
          <UFormField label="Answer type" :class="formFieldClass">
            <USelect
              :model-value="field.kind"
              :items="kindItems(field)"
              value-key="value"
              :disabled="isKindLocked(field)"
              color="neutral"
              class="w-full"
              :ui="selectUi"
              @update:model-value="changeKind(field, $event as FieldKind)"
            />
          </UFormField>
        </div>
        <p v-if="isKindLocked(field)" class="-mt-3 text-xs text-subtle">
          The answer type is locked because this question already
          has&nbsp;answers.
        </p>

        <UFormField label="Help text" :class="formFieldClass">
          <UInput
            v-model="field.helpText"
            placeholder="Optional hint shown under the question"
            maxlength="500"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <UFormField
          v-if="hasPlaceholder(field.kind)"
          label="Placeholder"
          :class="formFieldClass"
        >
          <UInput
            v-model="field.placeholder"
            placeholder="Optional example answer"
            maxlength="200"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <div v-if="hasOptions(field.kind)" class="flex flex-col gap-3">
          <p class="text-sm font-medium text-ink">Options</p>
          <div
            v-for="(option, optionIndex) in field.options"
            :key="option.key"
            class="flex items-center gap-2"
          >
            <UIcon
              :name="
                field.kind === 'radio' ? 'i-lucide-circle' : 'i-lucide-square'
              "
              class="size-4 shrink-0 text-subtle"
            />
            <UInput
              v-model="option.label"
              maxlength="200"
              :aria-label="`Option ${optionIndex + 1}`"
              class="w-full"
              :ui="inputUi"
            />
            <UTooltip text="Remove option">
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                class="size-8 shrink-0 cursor-pointer justify-center rounded-full text-ink hover:bg-ink/10"
                aria-label="Remove option"
                :disabled="field.options.length <= 1"
                @click="removeOption(field, optionIndex)"
              />
            </UTooltip>
          </div>
          <UButton
            label="Add Option"
            leading-icon="i-lucide-plus"
            color="neutral"
            class="h-9 w-fit cursor-pointer rounded-full bg-ink/5 pr-5 pl-4 text-sm font-medium text-ink hover:bg-ink/15"
            :disabled="field.options.length >= FORM_OPTIONS_MAX"
            @click="addOption(field)"
          />
        </div>

        <div class="flex flex-col gap-4 border-t border-line pt-5">
          <div class="flex items-start justify-between gap-4">
            <div class="space-y-1">
              <p class="text-sm font-medium text-ink">Required</p>
              <p class="text-sm text-subtle">
                Visitors must answer this before&nbsp;submitting.
              </p>
            </div>
            <USwitch
              v-model="field.required"
              color="neutral"
              aria-label="Required"
            />
          </div>
          <div
            v-if="field.kind === 'input:email'"
            class="flex items-start justify-between gap-4"
          >
            <div class="space-y-1">
              <p class="text-sm font-medium text-ink">
                Send a copy to this email
              </p>
              <p class="text-sm text-subtle">
                Visitors get their answers by email. One email question per
                form, at most one copy per address a&nbsp;day.
              </p>
            </div>
            <USwitch
              :model-value="field.sendsConfirmation"
              color="neutral"
              aria-label="Send a copy to this email"
              @update:model-value="setConfirmation(field, $event)"
            />
          </div>
        </div>
      </section>
    </div>

    <div
      v-if="!draft.fields.length"
      class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-6 py-12 text-center"
    >
      <UIcon name="i-lucide-list-plus" class="size-8 text-subtle" />
      <p class="text-sm text-subtle">
        No questions yet. Add one to start building your&nbsp;form.
      </p>
    </div>

    <UDropdownMenu :items="addItems" :content="{ align: 'start' }">
      <UButton
        label="Add Question"
        leading-icon="i-lucide-plus"
        color="neutral"
        class="h-10 w-fit cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
      />
    </UDropdownMenu>

    <div
      v-if="isDirty"
      class="fixed inset-x-4 bottom-6 z-20 mx-auto flex max-w-xl items-center justify-between gap-4 rounded-full bg-surface py-2 pr-2 pl-6 shadow-lg ring-1 ring-line"
    >
      <p class="text-sm text-ink">Unsaved changes</p>
      <div class="flex items-center gap-2">
        <UButton
          label="Discard"
          color="neutral"
          variant="ghost"
          class="h-10 rounded-full px-5 text-sm"
          :disabled="saving || isUploading"
          @click="discard"
        />
        <UButton
          label="Save"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          :loading="saving || isUploading"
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
