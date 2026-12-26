<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query';
import { LOGO_CONTENT_TYPES } from '~~/shared/contracts/media';
import { UpdateCommunitySettingsRequest } from '~~/shared/contracts/organization';
import type { CommunitySettingsFormValues } from '~~/shared/contracts/organization';
import { organizationQueryKeys } from '~/features/organization/composables/use-user-organizations';
import { PLATFORM_TIME_ZONE } from '~~/shared/utils/time-zone';
import type { BackgroundTheme } from '~~/shared/utils/constants';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const { normalizeUrlWithHttps } = useUrlNormalization();
const { organizationSlug } = useOrganizationSlug();
const { data: userOrgs } = useUserOrganizations();
const isCompany = computed(
  () =>
    userOrgs.value?.find((org) => org.slug === organizationSlug.value)?.type ===
    'company'
);
const queryClient = useQueryClient();
const companyForm = reactive({
  name: '',
  website: '',
  logoUrl: '',
  coverImageUrl: '',
  brandColor: '',
  pageThemeColor: null as string | null,
  pageThemeMode: null as BackgroundTheme | null,
  timeZone: PLATFORM_TIME_ZONE,
  hideCardsFromSearch: false,
});
const isSavingCompany = ref(false);
const selectedLogoFile = ref<File | null>(null);
const localLogoPreviewUrl = ref<string | null>(null);
const selectedCoverFile = ref<File | null>(null);
const localCoverPreviewUrl = ref<string | null>(null);
const companyOrg = computed(() =>
  userOrgs.value?.find((org) => org.slug === organizationSlug.value)
);
watch(
  companyOrg,
  (org) => {
    if (org?.type === 'company') companyForm.name = org.name;
  },
  { immediate: true }
);
const isAdmin = computed(() => companyOrg.value?.role === 'admin');
const { mutate: deleteOrganization, isPending: isDeletingOrganization } =
  useDeleteOrganizationMutation(organizationSlug);

function deleteThisOrganization(confirmName: string) {
  deleteOrganization(confirmName, {
    onSuccess: () => {
      clearFormDrafts();
      // A full reload drops every cached query of the deleted organization.
      reloadNuxtApp({ path: ROUTES.PLATFORM.ROOT });
    },
    onError: (error) => {
      const isStale = apiErrorCode(error) === 'session_not_fresh';
      toast.add({
        title: 'Could not delete',
        description: isStale
          ? 'For your safety, sign in again, then delete it within a\u00a0day.'
          : apiErrorMessage(error),
        color: 'error',
        ...(isStale && {
          actions: [{ label: 'Sign in again', onClick: () => signOut() }],
        }),
      });
    },
  });
}
const isDepartmentsOpen = ref(false);
const { data: companySettings } = useCompanySettingsQuery(organizationSlug, {
  enabled: isCompany,
});
// Immediate: a cached response is already here on a return visit.
watch(
  companySettings,
  (settings) => {
    if (!settings) return;
    companyForm.name = settings.name;
    companyForm.website = settings.website ?? '';
    companyForm.logoUrl = settings.logoUrl ?? '';
    companyForm.coverImageUrl = settings.coverImageUrl ?? '';
    companyForm.brandColor = settings.brandColor ?? '';
    companyForm.pageThemeColor = settings.pageThemeColor;
    companyForm.pageThemeMode = settings.pageThemeMode;
    companyForm.timeZone = settings.timeZone;
    companyForm.hideCardsFromSearch = settings.hideCardsFromSearch;
  },
  { immediate: true }
);

const displayLogo = computed(
  () => localLogoPreviewUrl.value || communityLogoSrc(companyForm.logoUrl)
);
const displayCover = computed(() =>
  localCoverPreviewUrl.value
    ? localCoverPreviewUrl.value
    : communityCoverSrc(companyForm.coverImageUrl)
);

function triggerFilePicker(inputId: string) {
  const input = document.getElementById(inputId) as HTMLInputElement | null;
  input?.click();
}

function takeImageFile(event: Event, label: string) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return null;
  if (!file.type.startsWith('image/')) {
    toast.add({
      title: 'Choose an image',
      description: `${label} uploads accept JPG, PNG, or WebP.`,
      color: 'warning',
    });
    input.value = '';
    return null;
  }
  return file;
}

function onCoverFileChange(event: Event) {
  const file = takeImageFile(event, 'Cover');
  if (!file) return;
  if (localCoverPreviewUrl.value)
    URL.revokeObjectURL(localCoverPreviewUrl.value);
  selectedCoverFile.value = file;
  localCoverPreviewUrl.value = URL.createObjectURL(file);
}

/** Logos show in email headers, where some apps (Outlook) can't show WebP. */
function takeLogoFile(event: Event) {
  const file = takeImageFile(event, 'Logo');
  if (!file) return null;
  if (!(LOGO_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    toast.add({
      title: 'Choose a JPG or PNG',
      description: 'Logos must be JPG or PNG.',
      color: 'warning',
    });
    (event.target as HTMLInputElement).value = '';
    return null;
  }
  return file;
}

function onLogoFileChange(event: Event) {
  const file = takeLogoFile(event);
  if (!file) return;
  if (localLogoPreviewUrl.value) URL.revokeObjectURL(localLogoPreviewUrl.value);
  selectedLogoFile.value = file;
  localLogoPreviewUrl.value = URL.createObjectURL(file);
}

function clearFileSelection(
  previewUrl: Ref<string | null>,
  selectedFile: Ref<File | null>,
  inputId: string
) {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  selectedFile.value = null;
  previewUrl.value = null;
  const input = document.getElementById(inputId) as HTMLInputElement | null;
  if (input) input.value = '';
}

onUnmounted(() => {
  if (localLogoPreviewUrl.value) URL.revokeObjectURL(localLogoPreviewUrl.value);
  if (localCoverPreviewUrl.value)
    URL.revokeObjectURL(localCoverPreviewUrl.value);
});

function openDepartments() {
  isDepartmentsOpen.value = true;
}

function reloadDepartments() {
  queryClient.invalidateQueries({
    queryKey: organizationQueryKeys.companySettings(organizationSlug.value),
  });
  queryClient.invalidateQueries({
    queryKey: organizationQueryKeys.departments(organizationSlug.value),
  });
}

const departmentSummary = computed(() => {
  const count = companySettings.value?.departments.length ?? 0;
  if (!count) return 'None yet';
  return count === 1 ? '1 department' : `${count} departments`;
});

async function saveCompany() {
  const loaded = companySettings.value;
  isSavingCompany.value = true;
  try {
    if (selectedLogoFile.value) {
      companyForm.logoUrl = await uploadImage(
        selectedLogoFile.value,
        { organizationSlug: organizationSlug.value },
        { maxSizeMB: 0.8, maxWidthOrHeight: 1200 },
        'logo'
      );
      clearFileSelection(
        localLogoPreviewUrl,
        selectedLogoFile,
        'company-logo-input'
      );
    }
    if (selectedCoverFile.value) {
      companyForm.coverImageUrl = await uploadImage(
        selectedCoverFile.value,
        { organizationSlug: organizationSlug.value },
        { maxSizeMB: 1.5, maxWidthOrHeight: 2400 }
      );
      clearFileSelection(
        localCoverPreviewUrl,
        selectedCoverFile,
        'company-cover-input'
      );
    }
    await $fetch(
      `/api/organizations/${organizationSlug.value}/company-settings` as string,
      {
        method: 'PATCH',
        body: {
          name: companyForm.name,
          website: normalizeUrlWithHttps(companyForm.website),
          ...(companyForm.logoUrl !== (loaded?.logoUrl ?? '') && {
            logoUrl: companyForm.logoUrl,
          }),
          ...(companyForm.coverImageUrl !== (loaded?.coverImageUrl ?? '') && {
            coverImageUrl: companyForm.coverImageUrl,
          }),
          ...(companyForm.brandColor !== (loaded?.brandColor ?? '') && {
            brandColor: companyForm.brandColor || null,
          }),
          pageThemeColor: companyForm.pageThemeColor,
          pageThemeMode: companyForm.pageThemeMode,
          timeZone: companyForm.timeZone,
          hideCardsFromSearch: companyForm.hideCardsFromSearch,
        },
      }
    );
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: organizationQueryKeys.companySettings(organizationSlug.value),
      }),
      queryClient.invalidateQueries({ queryKey: organizationQueryKeys.mine() }),
    ]);
    toast.add({ title: 'Company saved', color: 'success' });
  } catch (error) {
    toast.add({
      title: 'Could not save',
      description: apiErrorMessage(error),
      color: 'error',
    });
  } finally {
    isSavingCompany.value = false;
  }
}

const emptyForm = (): CommunitySettingsFormValues => ({
  name: '',
  description: '',
  guidelines: '',
  whyJoin: '',
  coverImageUrl: '',
  logoUrl: '',
  brandColor: '',
  pageThemeColor: '',
  pageThemeMode: null,
  splineUrl: '',
  wallpaperUrl: '',
  cardBackUrl: '',
  organizerMemberId: '',
  foundedYear: new Date().getFullYear(),
  timeZone: PLATFORM_TIME_ZONE,
  hideCardsFromSearch: false,
});

const {
  state: form,
  hydrate,
  clear: clearDraft,
} = useFormDraft<CommunitySettingsFormValues>(
  () => `org:${organizationSlug.value}:settings`,
  emptyForm
);

function updateForm(value: CommunitySettingsFormValues) {
  Object.assign(form, value);
}

const { data, isLoading, isError, error, refetch } = useCommunityQuery(
  organizationSlug,
  { enabled: computed(() => !isCompany.value) }
);

watch(
  data,
  (value) => {
    if (!value) return;
    hydrate({ ...value });
  },
  { immediate: true }
);

const { data: members } = useCommunityMembersQuery(organizationSlug, {
  enabled: computed(() => !isCompany.value),
});
const organizers = computed(() =>
  (members.value ?? [])
    .filter(
      (member) =>
        member.kind === 'member' &&
        member.memberRole === 'admin' &&
        member.cardSlug
    )
    .map((member) => ({
      id: member.id,
      name: member.name,
      title: member.role,
      avatarUrl: member.avatarUrl ?? null,
    }))
);

const { mutate: updateSettings, isPending: isSaving } =
  useUpdateCommunitySettingsMutation(organizationSlug);

/** Unchanged images are left out, so a legacy stored value never blocks a save. */
function saveSettings(values: CommunitySettingsFormValues) {
  const loaded = data.value;
  updateSettings(
    UpdateCommunitySettingsRequest.parse({
      name: values.name,
      description: values.description,
      guidelines: values.guidelines,
      whyJoin: values.whyJoin,
      organizerMemberId: values.organizerMemberId || null,
      foundedYear: values.foundedYear,
      timeZone: values.timeZone,
      hideCardsFromSearch: values.hideCardsFromSearch,
      ...(values.logoUrl !== loaded?.logoUrl && { logoUrl: values.logoUrl }),
      ...(values.coverImageUrl !== loaded?.coverImageUrl && {
        coverImageUrl: values.coverImageUrl,
      }),
      ...(values.brandColor !== loaded?.brandColor && {
        brandColor: values.brandColor || null,
      }),
      pageThemeColor: values.pageThemeColor || null,
      pageThemeMode: values.pageThemeMode,
    }),
    {
      onSuccess: (saved) => {
        clearDraft();
        hydrate({ ...saved });
        toast.add({
          title: 'Settings updated',
          description: 'Community settings were saved.',
          color: 'success',
        });
      },
      onError: (error) => {
        toast.add({
          title: 'Could not save',
          description: apiErrorMessage(
            error,
            'Community settings could not be saved.'
          ),
          color: 'error',
        });
      },
    }
  );
}

function onSubmit() {
  if (!form.name.trim()) {
    toast.add({
      title: 'Name required',
      description: 'Organization name cannot be empty.',
      color: 'warning',
    });
    return;
  }

  saveSettings({ ...form });
}

function retry() {
  refetch();
}
</script>

<template>
  <div v-if="isCompany" class="flex flex-col gap-8">
    <h1
      class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
    >
      Company settings
    </h1>
    <form
      class="flex w-full flex-col gap-8 rounded-lg bg-surface p-6 pb-8 sm:p-8"
      @submit.prevent="saveCompany"
    >
      <div class="flex flex-col gap-3">
        <p class="text-sm font-medium text-ink">Cover Image</p>
        <div
          class="relative aspect-[1/0.25] w-full overflow-hidden rounded-lg border border-raised bg-canvas"
        >
          <img
            v-if="localCoverPreviewUrl"
            :src="localCoverPreviewUrl"
            alt=""
            class="size-full object-cover"
          />
          <UiSkeletonImage
            v-else-if="displayCover"
            :src="displayCover"
            alt=""
            width="1024"
            class="size-full object-cover"
          />
          <div class="absolute inset-0 flex items-center justify-center">
            <input
              id="company-cover-input"
              type="file"
              class="hidden"
              accept="image/*"
              @change="onCoverFileChange"
            />
            <UButton
              type="button"
              label="Upload Photo"
              leading-icon="i-lucide-upload"
              color="neutral"
              size="sm"
              class="h-8 cursor-pointer rounded-full bg-raised/90 pr-4 pl-3 text-xs font-medium text-ink hover:bg-line"
              @click="triggerFilePicker('company-cover-input')"
            />
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-3">
        <p class="text-sm font-medium text-ink">Company Logo</p>
        <div class="flex flex-wrap items-center gap-4">
          <UiAvatar
            :name="companyForm.name"
            :src="displayLogo"
            :size="64"
            shape="team"
          />
          <input
            id="company-logo-input"
            type="file"
            class="hidden"
            :accept="LOGO_CONTENT_TYPES.join(',')"
            @change="onLogoFileChange"
          />
          <div class="flex flex-col items-start gap-1.5">
            <UButton
              type="button"
              label="Upload Photo"
              leading-icon="i-lucide-upload"
              color="neutral"
              size="sm"
              class="h-8 cursor-pointer rounded-full bg-raised pr-4 pl-3 text-xs font-medium text-ink hover:bg-line"
              @click="triggerFilePicker('company-logo-input')"
            />
            <p class="text-xs text-subtle">JPG or PNG, up to 5&nbsp;MB</p>
          </div>
        </div>
      </div>

      <div class="grid gap-6 sm:grid-cols-2">
        <UFormField
          label="Company Name"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
          required
        >
          <UInput
            v-model="companyForm.name"
            class="w-full"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
        <UFormField
          label="Website"
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="companyForm.website"
            class="w-full"
            placeholder="https://"
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
      </div>

      <UFormField
        label="Brand Color"
        description="Colors the buttons in emails your company&nbsp;sends."
        class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        :ui="{ description: 'mb-2 max-w-lg text-sm text-subtle' }"
      >
        <UiBrandColorField v-model="companyForm.brandColor" />
      </UFormField>

      <UFormField
        label="Page Theme"
        description="Tints your public form pages. Each form can pick its&nbsp;own."
        class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        :ui="{ description: 'mb-2 max-w-lg text-sm text-subtle' }"
      >
        <UiPageThemeField
          v-model:color="companyForm.pageThemeColor"
          v-model:mode="companyForm.pageThemeMode"
          default-hint="Default is La Persona's neutral&nbsp;gray."
        />
      </UFormField>

      <UFormField
        label="Time Zone"
        description="Form close times are set and shown in this&nbsp;zone."
        class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        :ui="{ description: 'mb-2 max-w-lg text-sm text-subtle' }"
      >
        <UiTimeZoneField v-model="companyForm.timeZone" />
      </UFormField>

      <div class="flex items-start justify-between gap-4">
        <div class="space-y-1">
          <p class="text-sm font-medium text-ink">
            Hide cards from search engines
          </p>
          <p class="max-w-lg text-sm text-subtle">
            Cards still open from a QR code or link, but Google and other search
            engines won't list&nbsp;them.
          </p>
        </div>
        <USwitch
          v-model="companyForm.hideCardsFromSearch"
          color="neutral"
          aria-label="Hide cards from search engines"
        />
      </div>

      <div
        class="flex items-center justify-between gap-4 border-t border-raised pt-6"
      >
        <div class="min-w-0">
          <p class="text-sm font-medium text-ink">Departments</p>
          <p class="text-sm text-subtle">{{ departmentSummary }}</p>
        </div>
        <UButton
          type="button"
          label="Manage"
          color="neutral"
          class="h-10 shrink-0 cursor-pointer rounded-full bg-raised px-5 text-sm font-medium text-ink hover:bg-line"
          @click="openDepartments"
        />
      </div>

      <div class="flex justify-end">
        <UButton
          type="submit"
          label="Update Changes"
          leading-icon="i-lucide-check"
          color="neutral"
          :loading="isSavingCompany"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        />
      </div>
    </form>

    <OrganizationDepartmentsSlideover
      v-model:open="isDepartmentsOpen"
      :organization-slug="organizationSlug"
      :departments="companySettings?.departments ?? []"
      @changed="reloadDepartments"
    />
    <AuditLinkCard
      v-if="isAdmin"
      :to="`/platform/${organizationSlug}/settings/audit-log`"
    />
    <OrganizationDeleteSection
      v-if="isAdmin && companySettings"
      :name="companySettings.name"
      is-company
      :pending="isDeletingOrganization"
      @delete="deleteThisOrganization"
    />
  </div>
  <div v-else-if="isLoading" class="flex flex-col gap-8">
    <USkeleton class="h-8 w-64 rounded-md" />
    <USkeleton class="min-h-96 w-full rounded-lg" />
  </div>
  <div v-else-if="isError" class="flex flex-col items-start gap-4">
    <p class="text-sm text-subtle">
      {{ apiErrorMessage(error, 'Could not load community settings.') }}
    </p>
    <UButton
      label="Try again"
      color="neutral"
      class="h-10 rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
      @click="retry"
    />
  </div>
  <div v-else class="flex flex-col gap-8">
    <OrganizationSettingsForm
      :model-value="form"
      :organizers="organizers"
      @update:model-value="updateForm"
      :saving="isSaving"
      @submit="onSubmit"
    />
    <AuditLinkCard
      v-if="isAdmin"
      :to="`/platform/${organizationSlug}/settings/audit-log`"
    />
    <OrganizationDeleteSection
      v-if="isAdmin && data"
      :name="data.name"
      :is-company="false"
      :pending="isDeletingOrganization"
      @delete="deleteThisOrganization"
    />
  </div>
</template>
