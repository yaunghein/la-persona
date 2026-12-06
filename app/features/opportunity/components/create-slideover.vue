<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
import { format, parseISO } from 'date-fns';
import type { FormTemplate } from '~~/shared/contracts/form';
import {
  EXPERIENCE_LEVEL_LABELS,
  EXPERIENCE_LEVELS,
  OPPORTUNITY_DESCRIPTION_OUTLINE,
  OPPORTUNITY_TITLE_MAX,
  OPPORTUNITY_TYPE_LABELS,
  OPPORTUNITY_TYPES,
  WORK_MODE_LABELS,
  WORK_MODES,
  type CreateOpportunityRequest,
  type ExperienceLevel,
  type OpportunityDetail,
  type OpportunityOrganizer,
  type OpportunityType,
  type WorkMode,
  yangonToday,
} from '~~/shared/contracts/opportunity';
import {
  EVENT_IMAGE_MAX_BYTES,
  EVENT_IMAGE_TYPES,
} from '~~/shared/utils/event-media';

type DetailsChanges = Omit<CreateOpportunityRequest, 'fields'> & {
  templateId?: string;
};

// Creates an opportunity, or edits an existing one's details.
const props = defineProps<{
  opportunity?: OpportunityDetail | null;
  organizers: OpportunityOrganizer[];
  /** New opportunities can start from one; questions are edited later. */
  templates: FormTemplate[];
  currentUserId: string;
  saving?: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  save: [changes: DetailsChanges];
}>();

const { organizationSlug } = useOrganizationSlug();
const toast = useToast();
const isEdit = computed(() => !!props.opportunity);
const isDatePickerOpen = ref(false);
const logoInputRef = ref<HTMLInputElement | null>(null);
// A new local file, or the stored logo's key and URL.
const logo = ref<{
  file: File | null;
  key: string | null;
  previewUrl: string;
} | null>(null);
const isUploading = ref(false);

type State = {
  title: string;
  description: string;
  postedByUserId: string;
  companyName: string;
  companyAbout: string;
  type: OpportunityType;
  experienceLevel: ExperienceLevel;
  workMode: WorkMode;
  location: string;
  compensation: string;
  openings: string;
  deadline: string;
  maxApplications: string;
  templateId: string;
};

const BLANK_TEMPLATE = 'blank';

const {
  state,
  isDirty,
  hydrate,
  clear: clearDraft,
  reset: resetDraft,
} = useFormDraft<State>(
  () =>
    props.opportunity
      ? `opportunity:${props.opportunity.id}:edit`
      : `opportunity:${organizationSlug.value}:create`,
  () => ({
    title: '',
    description: OPPORTUNITY_DESCRIPTION_OUTLINE,
    postedByUserId: props.currentUserId,
    companyName: '',
    companyAbout: '',
    type: 'full_time',
    experienceLevel: 'any',
    workMode: 'on_site',
    location: '',
    compensation: '',
    openings: '',
    deadline: '',
    maxApplications: '',
    templateId: BLANK_TEMPLATE,
  })
);

watch(open, (isOpen) => {
  if (!isOpen) return;
  isDatePickerOpen.value = false;
  const opportunity = props.opportunity;
  if (!opportunity) {
    logo.value = null;
    return;
  }
  logo.value = opportunity.companyLogoKey
    ? {
        file: null,
        key: opportunity.companyLogoKey,
        previewUrl: opportunity.companyLogoUrl ?? '',
      }
    : null;
  hydrate({
    title: opportunity.title,
    description: opportunity.description,
    postedByUserId: opportunity.postedBy?.userId ?? props.currentUserId,
    companyName: opportunity.companyName ?? '',
    companyAbout: opportunity.companyAbout ?? '',
    type: opportunity.type,
    experienceLevel: opportunity.experienceLevel,
    workMode: opportunity.workMode,
    location: opportunity.location ?? '',
    compensation: opportunity.compensation ?? '',
    openings: opportunity.openings ? String(opportunity.openings) : '',
    deadline: opportunity.deadline ?? '',
    maxApplications: opportunity.maxApplications
      ? String(opportunity.maxApplications)
      : '',
    templateId: BLANK_TEMPLATE,
  });
});

const hasUnsavedChanges = computed(() => isDirty.value || !!logo.value?.file);

const organizerItems = computed(() =>
  props.organizers.map((organizer) => ({
    label:
      organizer.userId === props.currentUserId
        ? `${organizer.name} (you)`
        : organizer.name,
    value: organizer.userId,
  }))
);
const typeItems = OPPORTUNITY_TYPES.map((value) => ({
  label: OPPORTUNITY_TYPE_LABELS[value],
  value,
}));
const levelItems = EXPERIENCE_LEVELS.map((value) => ({
  label: EXPERIENCE_LEVEL_LABELS[value],
  value,
}));
const workModeItems = WORK_MODES.map((value) => ({
  label: WORK_MODE_LABELS[value],
  value,
}));
const templateItems = computed(() => [
  { label: 'Build from scratch', value: BLANK_TEMPLATE },
  ...props.templates.map((template) => ({
    label: template.name,
    value: template.id,
  })),
]);

// Past days can't be picked; the server rejects them too.
const minDate = parseDate(yangonToday());
const selectedDate = computed<DateValue | null>({
  get: () => (state.deadline ? parseDate(state.deadline) : null),
  set(value) {
    if (!value || Array.isArray(value) || !('year' in value)) return;
    state.deadline = value.toString();
  },
});
const deadlineText = computed(() =>
  state.deadline
    ? format(parseISO(state.deadline), 'd MMM yyyy')
    : 'No deadline'
);

const formFieldClass =
  '[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink';
const formFieldUi = { help: 'mt-2 text-xs text-subtle' };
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

function triggerLogoUpload() {
  logoInputRef.value?.click();
}

function onLogoChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (
    !EVENT_IMAGE_TYPES.includes(file.type) ||
    file.size > EVENT_IMAGE_MAX_BYTES
  ) {
    toast.add({
      title: 'Invalid logo',
      description: 'Use a JPEG, PNG or WebP up to 5 MB.',
      color: 'warning',
    });
    return;
  }
  logo.value = { file, key: null, previewUrl: URL.createObjectURL(file) };
}

function removeLogo() {
  logo.value = null;
}

function wholeNumber(value: string) {
  const number = Number(value);
  return value.trim() && Number.isInteger(number) && number > 0 ? number : null;
}

function discardChanges() {
  resetDraft();
  if (props.opportunity) {
    open.value = false;
  } else {
    logo.value = null;
  }
}

async function submit() {
  if (!state.title.trim()) {
    toast.add({ title: 'Add a title', color: 'warning' });
    return;
  }
  if (state.openings && !wholeNumber(state.openings)) {
    toast.add({ title: 'Openings must be a whole number', color: 'warning' });
    return;
  }
  if (state.maxApplications && !wholeNumber(state.maxApplications)) {
    toast.add({
      title: 'The application limit must be a whole number',
      color: 'warning',
    });
    return;
  }

  let companyLogoUrl = logo.value?.key ?? null;
  if (logo.value?.file) {
    isUploading.value = true;
    try {
      companyLogoUrl = await uploadImage(
        logo.value.file,
        { organizationSlug: organizationSlug.value },
        { maxSizeMB: 0.5, maxWidthOrHeight: 512 }
      );
    } catch (error) {
      toast.add({
        title: 'Could not upload the logo',
        description: apiErrorMessage(error),
        color: 'error',
      });
      return;
    } finally {
      isUploading.value = false;
    }
  }

  emit('save', {
    title: state.title.trim(),
    description: state.description,
    postedByUserId: state.postedByUserId,
    companyName: state.companyName,
    companyLogoUrl,
    companyAbout: state.companyAbout,
    type: state.type,
    experienceLevel: state.experienceLevel,
    workMode: state.workMode,
    location: state.location,
    compensation: state.compensation,
    openings: wholeNumber(state.openings),
    deadline: state.deadline || null,
    maxApplications: wholeNumber(state.maxApplications),
    templateId:
      state.templateId === BLANK_TEMPLATE ? undefined : state.templateId,
  });
}

defineExpose({ clearDraft });
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    :title="isEdit ? 'Edit opportunity' : 'New opportunity'"
    close-icon="i-material-symbols:close-small"
    :ui="{
      content: 'bg-surface',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-8 py-2 pb-4">
        <UFormField label="Title" name="title" required :class="formFieldClass">
          <UInput
            v-model="state.title"
            placeholder="e.g. Junior Brand Designer"
            :maxlength="OPPORTUNITY_TITLE_MAX"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <UFormField
          label="Posted by"
          name="postedByUserId"
          help="Members see this organizer's card as the&nbsp;contact."
          :class="formFieldClass"
          :ui="formFieldUi"
        >
          <USelect
            v-model="state.postedByUserId"
            :items="organizerItems"
            value-key="value"
            color="neutral"
            class="w-full"
            :ui="selectUi"
          />
        </UFormField>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UFormField label="Type" name="type" :class="formFieldClass">
            <USelect
              v-model="state.type"
              :items="typeItems"
              value-key="value"
              color="neutral"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>
          <UFormField
            label="Experience level"
            name="experienceLevel"
            :class="formFieldClass"
          >
            <USelect
              v-model="state.experienceLevel"
              :items="levelItems"
              value-key="value"
              color="neutral"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>
          <UFormField label="Work mode" name="workMode" :class="formFieldClass">
            <USelect
              v-model="state.workMode"
              :items="workModeItems"
              value-key="value"
              color="neutral"
              class="w-full"
              :ui="selectUi"
            />
          </UFormField>
          <UFormField label="Location" name="location" :class="formFieldClass">
            <UInput
              v-model="state.location"
              placeholder="e.g. Yangon, Bahan"
              :maxlength="120"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>
        </div>

        <UFormField
          label="Compensation"
          name="compensation"
          help="Optional. Free text, e.g. “MMK 900,000–1,200,000 / month” or&nbsp;“Unpaid”."
          :class="formFieldClass"
          :ui="formFieldUi"
        >
          <UInput
            v-model="state.compensation"
            :maxlength="120"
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
            v-model="state.description"
            placeholder="Describe the opportunity"
          />
        </UFormField>

        <section class="flex flex-col gap-6">
          <div class="space-y-2">
            <p class="text-sm font-medium text-ink">Company</p>
            <p class="text-sm text-subtle">
              Optional. Leave it empty when your community itself
              is&nbsp;hiring.
            </p>
          </div>

          <div class="flex items-center gap-4">
            <UAvatar
              :src="logo?.previewUrl || undefined"
              icon="i-lucide-building-2"
              alt="Company logo"
              :ui="{
                root: 'size-16 shrink-0 rounded-md bg-raised',
                icon: 'size-6 text-subtle',
              }"
            />
            <div class="flex flex-wrap gap-2">
              <UButton
                :label="logo ? 'Change Logo' : 'Upload Logo'"
                leading-icon="i-lucide-upload"
                color="neutral"
                class="h-10 cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
                @click="triggerLogoUpload"
              />
              <UButton
                v-if="logo"
                label="Remove"
                color="neutral"
                variant="ghost"
                class="h-10 cursor-pointer rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
                @click="removeLogo"
              />
            </div>
            <input
              ref="logoInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              @change="onLogoChange"
            />
          </div>

          <UFormField
            label="Company name"
            name="companyName"
            :class="formFieldClass"
          >
            <UInput
              v-model="state.companyName"
              placeholder="e.g. Rangoon Tea House"
              :maxlength="120"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>

          <UFormField
            label="About the company"
            name="companyAbout"
            :class="formFieldClass"
          >
            <UTextarea
              v-model="state.companyAbout"
              :rows="3"
              :maxlength="2000"
              autoresize
              class="w-full"
              :ui="{
                base: 'rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
              }"
            />
          </UFormField>
        </section>

        <section class="flex flex-col gap-6">
          <div class="space-y-2">
            <p class="text-sm font-medium text-ink">Applications</p>
            <p class="text-sm text-subtle">
              Applications close on their own at the deadline or the&nbsp;limit.
            </p>
          </div>

          <UFormField label="Deadline" name="deadline" :class="formFieldClass">
            <UPopover
              v-model:open="isDatePickerOpen"
              :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
              :ui="{ content: 'border border-line bg-surface' }"
            >
              <button
                type="button"
                class="flex h-11.75 w-full cursor-pointer items-center justify-between rounded-[4px] border border-line bg-raised px-4 text-left text-sm"
                :class="state.deadline ? 'text-ink' : 'text-ink/50'"
              >
                <span>{{ deadlineText }}</span>
                <UIcon name="i-lucide-calendar" class="size-5 text-subtle" />
              </button>

              <template #content="{ close }">
                <div class="flex flex-col gap-2 p-2">
                  <UCalendar
                    v-model="selectedDate"
                    :min-value="minDate"
                    @update:model-value="() => close()"
                  />
                  <UButton
                    v-if="state.deadline"
                    label="Remove deadline"
                    color="neutral"
                    variant="ghost"
                    class="h-9 justify-center rounded-full text-sm text-subtle hover:bg-raised hover:text-ink"
                    @click="
                      () => {
                        state.deadline = '';
                        close();
                      }
                    "
                  />
                </div>
              </template>
            </UPopover>
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField
              label="Openings"
              name="openings"
              :class="formFieldClass"
            >
              <UInput
                v-model="state.openings"
                type="number"
                min="1"
                placeholder="e.g. 2"
                class="w-full"
                :ui="inputUi"
              />
            </UFormField>
            <UFormField
              label="Application limit"
              name="maxApplications"
              :class="formFieldClass"
            >
              <UInput
                v-model="state.maxApplications"
                type="number"
                min="1"
                placeholder="No limit"
                class="w-full"
                :ui="inputUi"
              />
            </UFormField>
          </div>
        </section>

        <UFormField
          v-if="!isEdit"
          label="Questions"
          name="templateId"
          help="Members answer these when they apply. You can change them on the Questions&nbsp;tab."
          :class="formFieldClass"
          :ui="formFieldUi"
        >
          <USelect
            v-model="state.templateId"
            :items="templateItems"
            value-key="value"
            color="neutral"
            class="w-full"
            :ui="selectUi"
          />
        </UFormField>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton
          v-if="hasUnsavedChanges"
          label="Discard changes"
          color="neutral"
          variant="ghost"
          :disabled="saving || isUploading"
          class="h-10 cursor-pointer rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
          @click="discardChanges"
        />
        <UButton
          :label="isEdit ? 'Update Changes' : 'Post Opportunity'"
          leading-icon="i-lucide-check"
          color="neutral"
          :loading="saving || isUploading"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="submit"
        />
      </div>
    </template>
  </USlideover>
</template>
