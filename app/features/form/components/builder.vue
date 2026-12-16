<script setup lang="ts">
import {
  FORM_SUBMIT_LABEL_MAX,
  FORM_TITLE_MAX,
  type FormDetail,
  type FormTemplate,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';
import {
  EVENT_IMAGE_MAX_BYTES,
  EVENT_IMAGE_TYPES,
} from '~~/shared/utils/event-media';
import type { FormDraftField } from '~/features/form/utils/form-question-drafts';

type Draft = {
  title: string;
  description: string;
  submitLabel: string;
  successButtonLabel: string;
  successButtonUrl: string;
  fields: FormDraftField[];
};

const props = defineProps<{
  form: FormDetail;
  templates?: FormTemplate[];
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
    submitLabel: form.submitLabel ?? '',
    successButtonLabel: form.successButtonLabel ?? '',
    successButtonUrl: form.successButtonUrl ?? '',
    fields: toQuestionDrafts(form.fields),
  };
}

const draft = ref<Draft>(toDraft(props.form));
const savedSnapshot = ref(JSON.stringify(draft.value));

// The stored banner, or a picked file that uploads on save.
type Image = { key: string | null; previewUrl: string; file?: File };
function toImage(form: FormDetail): Image | null {
  return form.imageKey
    ? { key: form.imageKey, previewUrl: form.imageUrl ?? '' }
    : null;
}
const image = ref<Image | null>(toImage(props.form));
const imageInput = ref<HTMLInputElement | null>(null);
const isUploadingImage = ref(false);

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
    image.value = toImage(props.form);
  }
);

const isDirty = computed(
  () =>
    JSON.stringify(draft.value) !== savedSnapshot.value ||
    !!image.value?.file ||
    (image.value?.key ?? null) !== props.form.imageKey
);

const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';
// Same field style as the card edit form.
const inputUi = {
  base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
};

function discard() {
  draft.value = toDraft(props.form);
  image.value = toImage(props.form);
}

function pickImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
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
  image.value = { key: null, previewUrl: URL.createObjectURL(file), file };
}

function validationError() {
  if (!draft.value.title.trim()) return 'Give the form a title.';
  const buttonLabel = draft.value.successButtonLabel.trim();
  const buttonUrl = draft.value.successButtonUrl.trim();
  if (buttonUrl && !buttonLabel) return 'Add the button text.';
  if (buttonLabel && !buttonUrl) return 'Add the button link.';
  if (buttonUrl && !buttonUrl.startsWith('https://')) {
    return 'Enter a button link that starts with https://.';
  }
  return questionDraftsError(draft.value.fields);
}

function removeImage() {
  image.value = null;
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

  let imageKey = image.value?.key ?? null;
  if (image.value?.file) {
    isUploadingImage.value = true;
    try {
      imageKey = await uploadImage(
        image.value.file,
        { organizationSlug: organizationSlug.value },
        { maxSizeMB: 0.8, maxWidthOrHeight: 1600 }
      );
      image.value = { ...image.value, key: imageKey, file: undefined };
    } catch (uploadError) {
      toast.add({
        title: 'Could not upload the image',
        description: apiErrorMessage(uploadError),
        color: 'error',
      });
      return;
    } finally {
      isUploadingImage.value = false;
    }
  }

  isAwaitingOwnSave = true;
  emit('save', {
    imageUrl: imageKey,
    title: draft.value.title.trim(),
    description: draft.value.description,
    submitLabel: draft.value.submitLabel.trim() || null,
    successButtonLabel: draft.value.successButtonLabel.trim() || null,
    successButtonUrl: draft.value.successButtonUrl.trim() || null,
    fields: toFieldInputs(draft.value.fields),
  });
}

defineExpose({ isDirty, isUploadingImage, save, discard });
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
        <div class="flex flex-col gap-2">
          <p class="text-sm font-medium text-ink">Image</p>
          <!-- Same frame and centered controls as the community cover image. -->
          <div
            class="group relative w-full overflow-hidden rounded-lg border border-raised bg-canvas"
            :class="!image && 'aspect-[1/0.4]'"
          >
            <UiSkeletonImage
              v-if="image"
              :src="image.previewUrl"
              alt=""
              class="block h-auto max-h-96 min-h-32 w-full object-cover"
            />
            <!-- 4px in from an 8px corner, so a 4px corner of its own. Over an
                 image, controls show on hover with a mouse and always on touch. -->
            <UButton
              v-if="image"
              icon="i-material-symbols:close-small"
              color="neutral"
              aria-label="Remove image"
              :ui="{ leadingIcon: 'size-5' }"
              class="absolute top-1 right-1 z-1 size-7 cursor-pointer justify-center rounded-sm bg-raised/90 p-0 text-ink transition-opacity hover:bg-line pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100"
              @click="removeImage"
            />
            <div
              class="absolute inset-0 flex items-center justify-center transition-opacity"
              :class="
                image &&
                'pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100'
              "
            >
              <UButton
                :label="image ? 'Change Image' : 'Upload Image'"
                leading-icon="i-lucide-upload"
                color="neutral"
                size="sm"
                class="h-8 cursor-pointer rounded-full bg-raised/90 pr-4 pl-3 text-xs font-medium text-ink hover:bg-line"
                @click="imageInput?.click()"
              />
            </div>
          </div>
          <p v-if="!image" class="text-xs text-subtle">
            Optional. Shown above the title; a wide 4:1 image fits&nbsp;best.
          </p>
          <input
            ref="imageInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="hidden"
            @change="pickImage"
          />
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

      <h2
        class="mt-5 px-1 text-base font-medium tracking-[0.125rem] uppercase text-ink"
      >
        After Submission
      </h2>
      <section class="flex flex-col gap-5 rounded-lg bg-surface p-4">
        <p class="text-xs text-subtle">
          Optional. Add a button to the thank-you page, like a link to your chat
          group. Without one, community forms show
          <span class="text-ink">Join&nbsp;Community</span>.
        </p>
        <UFormField
          label="Button Label"
          name="successButtonLabel"
          :class="formFieldClass"
        >
          <UInput
            v-model="draft.successButtonLabel"
            placeholder="Join Our Telegram Group"
            :maxlength="FORM_SUBMIT_LABEL_MAX"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>
        <UFormField
          label="Button Link"
          name="successButtonUrl"
          :class="formFieldClass"
        >
          <UInput
            v-model="draft.successButtonUrl"
            type="url"
            placeholder="https://t.me/your-group"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>
      </section>
    </aside>

    <div class="flex min-w-0 flex-col gap-3">
      <FormQuestionsEditor
        v-model="draft.fields"
        :has-responses="hasResponses"
        :templates="templates"
        allow-confirmation
      />
    </div>
  </div>
</template>
