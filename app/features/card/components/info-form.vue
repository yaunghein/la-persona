<script setup lang="ts">
import type { FormError } from '@nuxt/ui';
import { useSortable } from '@vueuse/integrations/useSortable';
import {
  CARD_LINK_LABELS,
  CARD_LINK_SELECT_ITEMS,
  createEmptyCardLink,
  defaultNewLinkLabel,
  toCardLinkMenuItems,
} from '~~/shared/constants/card-link-options';
import {
  CUSTOM_SOCIAL_LABEL,
  createLinkTypeItemsWithCustom,
  getCustomSocialLabelMissingIndexes,
  normalizeSocialLinksForForm,
  resolveSocialLinksForSubmission,
  type SocialFormLink,
} from '~~/shared/utils/social-links';
import { communityCardPath } from '~~/shared/utils/routes';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import { resolvedPhoneFields } from '~~/shared/utils/phone';
import {
  cardBadgeLabel,
  cardHolderName,
} from '~/features/card/utils/card-badge';

const props = defineProps<{
  /** A company admin editing a member's card: company fields unlock. */
  isCompanyManager?: boolean;
}>();

const route = useRoute();
const slug = computed(() => String(route.params.slug || ''));
const toast = useToast();
const {
  normalizeUrlWithHttps,
  normalizeLinkValuesWithHttps,
  isValidPublicWebUrl,
  isValidCardLinkValue,
} = useUrlNormalization();

const selectedFile = ref<File | null>(null);
const localPreviewUrl = ref<string | null>(null);

const { data: card, isLoading } = useCardQuery(slug);
const companyFieldsLocked = computed(
  () =>
    card.value?.organization.type === ORGANIZATION_TYPES.COMPANY &&
    !props.isCompanyManager
);
const { data: departments, refresh: loadDepartments } = useFetch<{
  items: { id: string; name: string }[];
}>(() => `/api/organizations/${String(route.params.orgSlug)}/departments`, {
  immediate: false,
  watch: false,
});
watch(
  () => props.isCompanyManager,
  (isManager) => {
    if (isManager) loadDepartments();
  },
  { immediate: true }
);
const departmentItems = computed(() => [
  { label: 'No department', value: null as string | null },
  ...(departments.value?.items ?? []).map((item) => ({
    label: item.name,
    value: item.id,
  })),
]);

const {
  state,
  hydrate,
  clear: clearDraft,
} = useFormDraft(`card:${slug.value}:info`, () => ({
  firstName: '',
  lastName: '',
  position: '',
  company: '',
  phone: '',
  phoneCountryCode: 'MM',
  email: '',
  website: '',
  avatarUrl: '',
  departmentId: null as string | null,
  socials: [] as SocialFormLink[],
}));
const socialsListEl = ref<HTMLElement | null>(null);
const isSocialSlideoverOpen = ref(false);
const socialEditorMode = ref<'create' | 'edit'>('create');
const editingSocialIndex = ref<number | null>(null);
const pendingDeleteSocialIndex = ref<number | null>(null);
const isDeleteSocialConfirmOpen = ref(false);
const socialDraft = reactive<SocialFormLink>({
  ...createEmptyCardLink(),
  customLabel: '',
});
const socialsSortable = computed({
  get: () => state.socials,
  set: (value) => {
    state.socials = value;
  },
});
// Each built-in link type appears once per card; Custom can repeat.
const linkTypeItems = computed(() => {
  const usedLabels = new Set(
    state.socials
      .filter((_, index) => index !== editingSocialIndex.value)
      .map((link) => link.label)
  );
  usedLabels.delete(CUSTOM_SOCIAL_LABEL);
  return toCardLinkMenuItems(
    createLinkTypeItemsWithCustom(CARD_LINK_SELECT_ITEMS).map((group) =>
      group.filter((label) => !usedLabels.has(label))
    )
  );
});

const FIELD_LABELS: Record<string, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  position: 'Professional title / role',
  company: 'Company / brand name',
  phone: 'Phone number',
  email: 'Email address',
  website: 'Personal website / portfolio',
  'socialDraft.label': 'Link type',
  'socialDraft.customLabel': 'Custom label',
  'socialDraft.value': 'Link URL',
};

function getErrorFieldLabel(name?: string) {
  if (!name) return 'This field';
  if (name.startsWith('socials.')) return 'Social link';
  return FIELD_LABELS[name] || 'This field';
}

function buildHelpfulFormErrorMessage(
  errors: Array<Pick<FormError, 'name' | 'message'>> = []
) {
  const messages = errors
    .map((error) => {
      const label = getErrorFieldLabel(error.name);
      return error.message ? `${label}: ${error.message}` : '';
    })
    .filter(Boolean);

  return (
    [...new Set(messages)].join(' ') ||
    'Please review the highlighted fields and try again.'
  );
}

function buildHelpfulApiErrorMessage(error: unknown) {
  const messages = apiErrorDetails(error).map(
    (detail) => `${getErrorFieldLabel(detail.field)}: ${detail.message}`
  );
  return messages.length
    ? [...new Set(messages)].join(' ')
    : apiErrorMessage(error, 'Unable to update card. Please try again.');
}

watch(
  card,
  (val) => {
    if (!val) return;
    const incomingSocials = JSON.parse(JSON.stringify(val.socials || [])) as
      | SocialFormLink[]
      | [];
    hydrate({
      firstName: val.firstName ?? '',
      lastName: val.lastName ?? '',
      position: val.position ?? '',
      company: val.company ?? '',
      phone: val.phone ?? '',
      phoneCountryCode: val.phoneCountryCode || 'MM',
      email: val.email ?? '',
      website: val.website ?? '',
      avatarUrl: val.avatarUrl ?? '',
      departmentId: val.departmentId,
      socials: normalizeSocialLinksForForm(incomingSocials),
    });
  },
  { immediate: true }
);

const displayAvatar = computed(() => {
  if (localPreviewUrl.value) return localPreviewUrl.value;
  if (!state.avatarUrl) return null;
  if (state.avatarUrl.startsWith('http')) return state.avatarUrl;

  return resolveObjectStorageUrl(state.avatarUrl);
});

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  if (localPreviewUrl.value) URL.revokeObjectURL(localPreviewUrl.value);
  selectedFile.value = file;
  localPreviewUrl.value = URL.createObjectURL(file);
}

function clearSelection() {
  if (localPreviewUrl.value) URL.revokeObjectURL(localPreviewUrl.value);
  selectedFile.value = null;
  localPreviewUrl.value = null;
  const input = document.getElementById('avatar-input') as HTMLInputElement;
  if (input) input.value = '';
}

function removeCurrentPhoto() {
  clearSelection();
  state.avatarUrl = '';
}

const isRemovePhotoConfirmOpen = ref(false);

function openRemovePhotoConfirm() {
  isRemovePhotoConfirmOpen.value = true;
}

function confirmRemovePhoto() {
  if (selectedFile.value) clearSelection();
  else removeCurrentPhoto();
  isRemovePhotoConfirmOpen.value = false;
}

function triggerFilePicker() {
  const input = document.getElementById(
    'avatar-input'
  ) as HTMLInputElement | null;
  input?.click();
}

const { mutateAsync: updateCard } = useUpdateCardMutation(slug);
const isSaving = ref(false);

type CardInfoForm = typeof state;

async function saveCardInfo(form: CardInfoForm) {
  if (!card.value) return;
  isSaving.value = true;
  try {
    const avatarUrl = selectedFile.value
      ? await uploadImage(
          selectedFile.value,
          { organizationSlug: card.value.organization.slug },
          { maxSizeMB: 0.8, maxWidthOrHeight: 1200 }
        )
      : form.avatarUrl;
    // Unchanged photos are left out: one copied from a Google sign-in is not
    // an uploaded image, so sending it back would fail validation.
    const isAvatarChanged = avatarUrl !== (card.value.avatarUrl ?? '');

    await updateCard({
      firstName: form.firstName,
      lastName: form.lastName,
      position: form.position,
      company: form.company,
      email: form.email,
      ...resolvedPhoneFields(form.phone, form.phoneCountryCode),
      website: normalizeUrlWithHttps(form.website),
      ...(isAvatarChanged && { avatarUrl }),
      ...(props.isCompanyManager && { departmentId: form.departmentId }),
      socials: normalizeLinkValuesWithHttps(
        resolveSocialLinksForSubmission(form.socials)
      ),
    });

    clearSelection();
    clearDraft();
    toast.add({
      title: 'Success',
      description: 'Your card details were updated successfully.',
      color: 'success',
    });
  } catch (err: any) {
    toast.add({
      title: 'Unable to update card',
      description: buildHelpfulApiErrorMessage(err),
      color: 'error',
    });
  } finally {
    isSaving.value = false;
  }
}

function onSubmit() {
  saveCardInfo(state);
}

function validate(formData: Partial<CardInfoForm>): FormError[] {
  const errors: FormError[] = [];

  const missingIndexes = getCustomSocialLabelMissingIndexes(state.socials);
  missingIndexes.forEach((index) => {
    errors.push({
      name: `socials.${index}.customLabel`,
      message: 'Custom label is required.',
    });
  });

  const website = String(formData.website || '').trim();
  if (website && !isValidPublicWebUrl(website)) {
    errors.push({
      name: 'website',
      message: 'Please enter a valid URL.',
    });
  }

  return errors;
}

function onFormError(event: any) {
  toast.add({
    title: 'Please review the form',
    description: buildHelpfulFormErrorMessage(event.errors),
    color: 'error',
  });
}

function resetSocialDraft() {
  socialDraft.label = createEmptyCardLink().label;
  socialDraft.value = '';
  socialDraft.customLabel = '';
}

function openCreateLinkSlideover() {
  socialEditorMode.value = 'create';
  editingSocialIndex.value = null;
  resetSocialDraft();
  socialDraft.label = defaultNewLinkLabel(
    linkTypeItems.value.flat().map((item) => item.label)
  );
  isSocialSlideoverOpen.value = true;
}

function openEditLinkSlideover(index: number) {
  const link = state.socials[index];
  if (!link) return;

  socialEditorMode.value = 'edit';
  editingSocialIndex.value = index;
  socialDraft.label = link.label || createEmptyCardLink().label;
  socialDraft.value = link.value || '';
  socialDraft.customLabel = link.customLabel || '';
  isSocialSlideoverOpen.value = true;
}

function closeSocialSlideover() {
  isSocialSlideoverOpen.value = false;
  editingSocialIndex.value = null;
  resetSocialDraft();
}

function resolveSocialLabel(link: SocialFormLink) {
  return link.label === 'Custom' ? link.customLabel || 'Custom' : link.label;
}

function validateSocialDraft(): FormError[] {
  const errors: FormError[] = [];

  if (!String(socialDraft.label || '').trim()) {
    errors.push({
      name: 'socialDraft.label',
      message: 'Please choose a link type.',
    });
  }

  if (
    socialDraft.label === 'Custom' &&
    !String(socialDraft.customLabel || '').trim()
  ) {
    errors.push({
      name: 'socialDraft.customLabel',
      message: 'Custom label is required.',
    });
  }

  if (!String(socialDraft.value || '').trim()) {
    errors.push({
      name: 'socialDraft.value',
      message: 'Please enter a link.',
    });
  } else if (!isValidCardLinkValue(socialDraft.value, socialDraft.label)) {
    errors.push({
      name: 'socialDraft.value',
      message: 'Please enter a valid link.',
    });
  }

  return errors;
}

function saveSocialDraft() {
  const errors = validateSocialDraft();

  if (errors.length > 0) {
    toast.add({
      title: 'Please fix the link details',
      description: buildHelpfulFormErrorMessage(errors),
      color: 'error',
    });
    return;
  }

  const nextLink: SocialFormLink = {
    label: socialDraft.label,
    value: String(socialDraft.value || '').trim(),
    customLabel: String(socialDraft.customLabel || '').trim(),
  };

  if (
    socialEditorMode.value === 'edit' &&
    editingSocialIndex.value !== null &&
    state.socials[editingSocialIndex.value]
  ) {
    state.socials.splice(editingSocialIndex.value, 1, nextLink);
  } else {
    state.socials.push(nextLink);
  }

  closeSocialSlideover();
}

const { data: workspaceCards } = useWorkspaceCardsQuery();
const importableCards = computed(() =>
  (workspaceCards.value || []).filter((item) => item.id !== card.value?.id)
);
const importCardItems = computed(() =>
  importableCards.value.map((item) => ({
    value: item.id,
    label: cardHolderName(item),
    badge: cardBadgeLabel(item),
  }))
);
const isImportModalOpen = ref(false);
const importSourceCardId = ref<string>();
const isImporting = ref(false);

function openImportModal() {
  importSourceCardId.value = importableCards.value[0]?.id;
  isImportModalOpen.value = true;
}

function closeImportModal() {
  isImportModalOpen.value = false;
}

/** Appends the source card's links (skipping ones already here) and saves. */
async function importSocialLinks() {
  const source = importableCards.value.find(
    (item) => item.id === importSourceCardId.value
  );
  if (!source) return;

  // Built-in types are keyed by label alone so each appears once; custom
  // links only skip exact copies.
  const builtInLabels = new Set<string>(CARD_LINK_LABELS);
  const linkKey = (link: { label: string; value: string }) =>
    builtInLabels.has(link.label) ? link.label : `${link.label}|${link.value}`;
  const existingKeys = new Set(
    resolveSocialLinksForSubmission(state.socials).map(linkKey)
  );
  const imported = normalizeSocialLinksForForm(
    source.socials.filter((link) => {
      const key = linkKey(link);
      if (existingKeys.has(key)) return false;
      existingKeys.add(key);
      return true;
    })
  );
  const socials = [...state.socials, ...imported];

  isImporting.value = true;
  try {
    await updateCard({
      socials: normalizeLinkValuesWithHttps(
        resolveSocialLinksForSubmission(socials)
      ),
    });
    state.socials = socials;
    isImportModalOpen.value = false;
    toast.add({
      title: 'Links imported',
      description: imported.length
        ? `${imported.length} link(s) added from ${cardHolderName(source)}.`
        : 'This card already has all of those links.',
      color: 'success',
    });
  } catch (err) {
    toast.add({
      title: 'Unable to import links',
      description: buildHelpfulApiErrorMessage(err),
      color: 'error',
    });
  } finally {
    isImporting.value = false;
  }
}

function requestRemoveLink(index: number) {
  pendingDeleteSocialIndex.value = index;
  isDeleteSocialConfirmOpen.value = true;
}

function closeDeleteSocialConfirm() {
  pendingDeleteSocialIndex.value = null;
  isDeleteSocialConfirmOpen.value = false;
}

function confirmRemoveLink() {
  if (pendingDeleteSocialIndex.value === null) return;
  state.socials.splice(pendingDeleteSocialIndex.value, 1);
  closeDeleteSocialConfirm();
}

watch(
  () => socialDraft.label,
  (label) => {
    if (label !== 'Custom') {
      socialDraft.customLabel = '';
    }
  }
);

watch(socialsListEl, (el) => {
  if (!el) return;
  useSortable(socialsListEl, socialsSortable, {
    animation: 200,
    forceFallback: true,
    handle: '.drag-handle',
    draggable: '.sortable-link-row',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    fallbackOnBody: true,
    swapThreshold: 0.65,
    invertSwap: true,
  });
});

watch(isSocialSlideoverOpen, (open) => {
  if (!open) {
    editingSocialIndex.value = null;
    resetSocialDraft();
  }
});
</script>

<template>
  <div class="rounded-[8px] bg-surface p-4 sm:p-8">
    <div v-if="isLoading" class="space-y-8">
      <div class="flex items-center gap-4">
        <USkeleton class="h-24 w-24 rounded-full" />
        <USkeleton class="h-10 w-40 sm:w-56" />
      </div>
      <div class="grid grid-cols-2 gap-6">
        <USkeleton v-for="i in 6" :key="i" class="h-12 w-full" />
      </div>
    </div>
    <UForm
      v-else
      :state="state"
      :validate="validate"
      @submit="onSubmit"
      @error="onFormError"
      class="space-y-8"
    >
      <div class="space-y-2">
        <h2
          class="text-md sm:text-xl font-medium uppercase tracking-widest text-ink"
        >
          Contact Information
        </h2>
        <p class="max-w-160 text-sm leading-5.25 text-subtle">
          This information will be visible on your persona card and exchange
          contact profile. Please share only what you are comfortable.
        </p>
      </div>

      <div class="flex items-center gap-6 pt-1">
        <div class="relative">
          <UAvatar
            :src="displayAvatar || undefined"
            icon="i-lucide-user"
            class="size-16 sm:size-20 rounded-full object-cover"
            :ui="{
              icon: 'size-10',
            }"
          />
          <UTooltip v-if="displayAvatar" text="Remove photo">
            <UButton
              color="error"
              variant="solid"
              size="sm"
              icon="i-lucide-trash-2"
              class="scale-80 sm:scale-100 absolute -bottom-1 sm:bottom-0 -right-1 sm:right-0 rounded-full border-2 border-surface dark:border-gray-900"
              aria-label="Remove photo"
              @click="openRemovePhotoConfirm"
            />
          </UTooltip>
        </div>

        <div class="flex flex-col gap-3">
          <div class="flex items-center gap-2">
            <input
              type="file"
              id="avatar-input"
              class="hidden"
              accept="image/*"
              @change="onFileChange"
            />
            <UButton
              label="Upload Photo"
              icon="i-lucide-upload"
              color="neutral"
              variant="soft"
              class="h-10 text-sm rounded-full bg-raised px-4 text-ink hover:bg-line"
              @click="triggerFilePicker"
            />
          </div>
          <p class="text-xs text-subtle">
            JPG, PNG or WebP. Prefer under 800KB.
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 sm:gap-y-6">
        <UFormField
          label="First Name"
          name="firstName"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.firstName"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Last Name"
          name="lastName"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.lastName"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Professional Title / Role"
          name="position"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.position"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Company / Brand Name"
          name="company"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.company"
            :disabled="companyFieldsLocked"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
          <p v-if="companyFieldsLocked" class="mt-1 text-xs text-muted">
            Set by the company.
          </p>
        </UFormField>
        <UFormField
          v-if="isCompanyManager"
          label="Department"
          name="departmentId"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <USelect
            v-model="state.departmentId"
            :items="departmentItems"
            value-key="value"
            class="w-full"
            :ui="{
              base: 'h-[47px] w-full rounded-[4px] border border-line bg-raised px-4 text-sm text-ink',
              content: 'border border-line bg-surface',
              item: 'text-ink data-[highlighted]:bg-raised',
              value: 'text-ink',
            }"
          />
        </UFormField>
        <UFormField
          label="Phone Number"
          name="phone"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UiPhoneField
            v-model="state.phone"
            v-model:country-code="state.phoneCountryCode"
            name="phone"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Email Address"
          name="email"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.email"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Personal Website / Portfolio"
          name="website"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.website"
            :disabled="companyFieldsLocked"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
          <p v-if="companyFieldsLocked" class="mt-1 text-xs text-muted">
            Set by the company.
          </p>
        </UFormField>
      </div>

      <div class="space-y-4 pt-3 sm:pt-6">
        <div class="flex items-center justify-between gap-2">
          <h3 class="min-w-0 truncate text-sm font-medium text-ink">
            Social / Professional Links
          </h3>
          <div class="flex shrink-0 items-center gap-1.5">
            <UButton
              v-if="importableCards.length"
              type="button"
              label="Import"
              icon="i-lucide-download"
              color="primary"
              size="sm"
              class="h-7 rounded-full bg-ink/5 px-2.5 text-ink hover:bg-ink/15"
              :ui="{ leadingIcon: 'size-3.5' }"
              @click="openImportModal"
            />
            <UButton
              type="button"
              label="Add"
              icon="i-lucide-plus"
              color="primary"
              size="sm"
              class="h-7 rounded-full bg-ink/5 px-2.5 text-ink hover:bg-ink/15"
              :ui="{ leadingIcon: 'size-3.5' }"
              @click="openCreateLinkSlideover"
            />
          </div>
        </div>
        <div ref="socialsListEl" class="relative flex flex-col gap-3">
          <div
            v-for="(link, index) in state.socials"
            :key="`${index}-${link.label}-${link.value}`"
            class="sortable-link-row relative flex items-center gap-3 rounded-[6px] border border-line bg-raised p-3"
          >
            <UTooltip text="Drag to reorder">
              <button
                type="button"
                class="drag-handle inline-flex h-10 w-9 items-center justify-center rounded-[4px] text-subtle hover:bg-surface"
                aria-label="Drag to reorder link"
              >
                <UIcon name="i-lucide-grip-vertical" class="size-5" />
              </button>
            </UTooltip>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-ink">
                {{ resolveSocialLabel(link) || 'Untitled Link' }}
              </p>
              <p class="truncate text-sm text-subtle">
                {{ link.value || 'No URL added yet' }}
              </p>
            </div>
            <div class="flex items-center gap-1">
              <UTooltip :text="`Edit ${resolveSocialLabel(link) || 'link'}`">
                <UButton
                  type="button"
                  size="sm"
                  icon="i-lucide-pen-square"
                  color="neutral"
                  variant="ghost"
                  class="text-subtle hover:bg-surface hover:text-ink"
                  :aria-label="`Edit ${resolveSocialLabel(link) || 'link'}`"
                  @click="openEditLinkSlideover(index)"
                />
              </UTooltip>
              <UTooltip :text="`Remove ${resolveSocialLabel(link) || 'link'}`">
                <UButton
                  type="button"
                  size="sm"
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  class="hover:bg-error/10"
                  :aria-label="`Remove ${resolveSocialLabel(link) || 'link'}`"
                  @click="requestRemoveLink(index)"
                />
              </UTooltip>
            </div>
          </div>
        </div>
      </div>

      <div class="flex justify-end pt-2 sm:pt-3">
        <UButton
          :to="communityCardPath(slug)"
          color="neutral"
          variant="ghost"
          icon="i-lucide-eye"
          class="mr-3 h-10 text-sm rounded-full px-4 text-subtle hover:bg-raised hover:text-ink"
        >
          Preview Your Card
        </UButton>
        <UButton
          type="submit"
          class="h-10 text-sm rounded-full bg-raised px-6 text-ink hover:bg-line disabled:bg-ink/20 cursor-pointer"
          icon="i-lucide-save"
          :loading="isSaving"
        >
          Save
        </UButton>
      </div>
    </UForm>
  </div>

  <USlideover
    v-model:open="isSocialSlideoverOpen"
    side="right"
    inset
    :title="
      socialEditorMode === 'create' ? 'ADD SOCIAL LINK' : 'EDIT SOCIAL LINK'
    "
    :ui="{
      content: 'bg-surface overflow-hidden',
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'bg-surface px-6 py-6',
    }"
  >
    <template #body>
      <form
        id="social-link-form"
        class="space-y-6"
        @submit.prevent="saveSocialDraft"
      >
        <UFormField
          label="Link Type"
          name="socialDraft.label"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <CardLinkTypeSelect
            v-model="socialDraft.label"
            :items="linkTypeItems"
          />
        </UFormField>

        <UFormField
          v-if="socialDraft.label === 'Custom'"
          label="Custom Label"
          name="socialDraft.customLabel"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="socialDraft.customLabel"
            placeholder="Custom Label"
            class="w-full"
            :ui="{
              base: 'h-12 border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>

        <UFormField
          label="Link"
          name="socialDraft.value"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="socialDraft.value"
            class="w-full"
            :ui="{
              base: 'h-12 border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
      </form>
    </template>

    <template #footer>
      <UButton
        type="button"
        label="Cancel"
        color="neutral"
        variant="ghost"
        class="h-10 cursor-pointer rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
        @click="closeSocialSlideover"
      />
      <UButton
        type="submit"
        form="social-link-form"
        :label="socialEditorMode === 'create' ? 'Add Link' : 'Save Link'"
        leading-icon="i-lucide-check"
        color="neutral"
        class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
      />
    </template>
  </USlideover>

  <UModal
    v-model:open="isDeleteSocialConfirmOpen"
    title="Delete Link?"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <p class="text-sm leading-relaxed text-soft">
        This action cannot be undone. The selected social link will be removed.
      </p>
    </template>
    <template #footer>
      <UButton
        type="button"
        label="Cancel"
        color="neutral"
        variant="ghost"
        class="h-10 text-sm rounded-full px-5"
        @click="closeDeleteSocialConfirm"
      />
      <UButton
        type="button"
        label="Delete"
        color="error"
        class="h-10 text-sm rounded-full px-6 font-medium"
        @click="confirmRemoveLink"
      />
    </template>
  </UModal>

  <UModal
    v-model:open="isImportModalOpen"
    title="Import Links"
    description="Copy the social links from another of your&nbsp;cards."
    :ui="{
      content: 'w-[calc(100%-2rem)] max-w-md overflow-hidden bg-surface',
      title: 'text-ink',
      description: 'text-subtle',
      body: 'overflow-x-hidden pt-2',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <URadioGroup
        v-model="importSourceCardId"
        :items="importCardItems"
        value-key="value"
        color="neutral"
        variant="table"
        class="w-full min-w-0"
        :ui="{
          root: 'min-w-0',
          fieldset: 'min-w-0 space-y-2',
          item: 'min-w-0 overflow-hidden rounded-lg border border-line bg-surface px-3 py-3 has-data-[state=checked]:border-ink/25 has-data-[state=checked]:bg-raised',
          container: 'items-center',
          wrapper: 'min-w-0 flex-1',
          label: 'block min-w-0 text-sm text-ink',
        }"
      >
        <template #label="{ item }">
          <span class="flex w-full min-w-0 items-center gap-3">
            <span class="min-w-0 flex-1 truncate font-medium">{{
              item.label
            }}</span>
            <UBadge
              :label="item.badge"
              color="neutral"
              variant="soft"
              size="sm"
              class="max-w-[46%] min-w-0 overflow-hidden"
              :ui="{ label: 'block truncate' }"
            />
          </span>
        </template>
      </URadioGroup>
    </template>
    <template #footer>
      <UButton
        type="button"
        label="Cancel"
        color="neutral"
        variant="ghost"
        class="h-10 text-sm rounded-full px-5"
        @click="closeImportModal"
      />
      <UButton
        type="button"
        label="Import"
        color="neutral"
        class="h-10 text-sm rounded-full bg-ink px-6 font-medium text-ink-inverse hover:bg-ink/90"
        :disabled="!importSourceCardId"
        :loading="isImporting"
        @click="importSocialLinks"
      />
    </template>
  </UModal>

  <UiConfirmDeleteModal
    v-model:open="isRemovePhotoConfirmOpen"
    title="Remove Photo?"
    confirm-label="Remove"
    @confirm="confirmRemovePhoto"
  >
    Your profile photo will be removed from this card when you&nbsp;save.
  </UiConfirmDeleteModal>
</template>

<style scoped>
:deep(.sortable-ghost) {
  opacity: 0.35;
}

:deep(.sortable-chosen) {
  background: transparent;
}

:deep(.sortable-drag) {
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}
</style>
