<script setup lang="ts">
import { format, formatDistanceToNowStrict } from 'date-fns';
import {
  FORM_DETAIL_TABS,
  type FormDetailTab,
  type FormSource,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';
import { slugify } from '~~/shared/utils/slugify';
import { ROUTES } from '~~/shared/utils/routes';
import type { QrArtworkLayout } from '~/features/form/utils/qr-artwork';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();
const router = useRouter();
const { organizationSlug } = useOrganizationSlug();
const formId = computed(() => String(route.params.formId || ''));
const { data: userOrgs } = useUserOrganizations();
const canManage = computed(() =>
  canManageForms(
    (userOrgs.value || []).find((org) => org.slug === organizationSlug.value)
  )
);

const activeTab = computed<FormDetailTab>({
  get: () => {
    const tab = route.query.tab;
    return FORM_DETAIL_TABS.includes(tab as FormDetailTab)
      ? (tab as FormDetailTab)
      : 'dashboard';
  },
  set: (tab) => {
    router.replace({ query: { ...route.query, tab } });
  },
});

const fieldKinds = [
  {
    value: 'input:text' as const,
    label: 'Short answer',
    icon: 'i-lucide-type',
  },
  { value: 'input:email' as const, label: 'Email', icon: 'i-lucide-mail' },
  { value: 'input:phone' as const, label: 'Phone', icon: 'i-lucide-phone' },
  { value: 'input:number' as const, label: 'Number', icon: 'i-lucide-hash' },
  {
    value: 'textarea' as const,
    label: 'Paragraph',
    icon: 'i-lucide-align-left',
  },
  {
    value: 'radio' as const,
    label: 'Single choice',
    icon: 'i-lucide-circle-dot',
  },
  {
    value: 'checkboxes' as const,
    label: 'Multiple choice',
    icon: 'i-lucide-square-check',
  },
  { value: 'file' as const, label: 'File upload', icon: 'i-lucide-paperclip' },
];

const qrLayouts: {
  value: QrArtworkLayout;
  label: string;
  description: string;
}[] = [
  {
    value: 'full',
    label: 'QR + title + QR name',
    description: 'Best for booths. Staff can tell printouts apart.',
  },
  {
    value: 'title',
    label: 'QR + title',
    description: 'Visitors see the form title, not the QR name.',
  },
  {
    value: 'plain',
    label: 'QR only',
    description: 'For designers placing it in their own artwork.',
  },
];

const sourceFilter = ref('');
const responsesPage = ref(1);
watch(sourceFilter, () => {
  responsesPage.value = 1;
});

const { data: form, isLoading, refetch: refetchForm } = useFormQuery(formId);
const { data: sources } = useFormSourcesQuery(formId);
const { data: stats } = useFormStatsQuery(formId, sourceFilter);
const { data: submissions, isFetching: isFetchingSubmissions } =
  useFormSubmissionsQuery(formId, sourceFilter, responsesPage);

const sourceOptions = computed(() =>
  (sources.value ?? []).map((source) => ({
    label: source.archivedAt ? `${source.name} (archived)` : source.name,
    value: source.id,
  }))
);
function goBack() {
  navigateTo(ROUTES.FORMS.PLATFORM_LIST(organizationSlug.value));
}

async function copyLink(url: string, name?: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.add({
      title: 'Link copied',
      description: name ? `Link for “${name}” copied.` : undefined,
      color: 'success',
    });
  } catch {
    toast.add({
      title: 'Copy failed',
      description: 'Could not copy the link.',
      color: 'error',
    });
  }
}

function showError(title: string, error: unknown) {
  toast.add({
    title,
    description: apiErrorMessage(error),
    color: 'error',
    actions:
      apiErrorCode(error) === 'form_changed'
        ? [{ label: 'Reload', onClick: () => void refetchForm() }]
        : undefined,
  });
}

// ── Form updates ────────────────────────────────────────────────────────────

const { mutate: updateForm, isPending: isSaving } =
  useUpdateFormMutation(formId);

function saveForm(
  changes: Omit<UpdateFormRequest, 'expectedUpdatedAt'>,
  successTitle = 'Changes saved',
  onSuccess?: () => void
) {
  if (!form.value) return;
  updateForm(
    { ...changes, expectedUpdatedAt: form.value.updatedAt },
    {
      onSuccess: () => {
        onSuccess?.();
        toast.add({ title: successTitle, color: 'success' });
      },
      onError: (error) => showError('Could not save changes', error),
    }
  );
}

const isArchiveFormOpen = ref(false);

function archiveForm() {
  saveForm({ archived: true }, 'Form archived', () => {
    isArchiveFormOpen.value = false;
  });
}

const { mutate: duplicateForm } = useDuplicateFormMutation();

function onDuplicate() {
  duplicateForm(formId.value, {
    onSuccess: (copy) => {
      toast.add({ title: 'Form duplicated', color: 'success' });
      navigateTo({
        path: ROUTES.FORMS.PLATFORM(organizationSlug.value, copy.id),
        query: { tab: 'questions' },
      });
    },
    onError: (error) => showError('Could not duplicate form', error),
  });
}

// ── Responses ───────────────────────────────────────────────────────────────

async function exportResponses() {
  if (!submissions.value?.total) {
    toast.add({
      title: 'Nothing to export',
      description: 'This form has no responses yet.',
      color: 'warning',
    });
    return;
  }
  try {
    const blob = await downloadFormSubmissionsCsv(
      formId.value,
      sourceFilter.value
    );
    const title = slugify(form.value?.title ?? '').slice(0, 48);
    downloadFile({
      blob,
      fileName: `${title || 'form'}-responses-${format(new Date(), 'yyyy-MM-dd')}.csv`,
    });
  } catch (error) {
    showError('Export failed', error);
  }
}

async function openFile(submissionId: string, fieldId: string) {
  // Opened before the request so the browser treats it as a click, not a popup.
  const tab = window.open('', '_blank');
  try {
    const { url } = await fetchFormFileLink(
      formId.value,
      submissionId,
      fieldId
    );
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (error) {
    tab?.close();
    showError('Could not open file', error);
  }
}

// ── QR codes ────────────────────────────────────────────────────────────────

const isCreateSourceOpen = ref(false);
const renamingSource = ref<FormSource | null>(null);
const isRenameSourceOpen = ref(false);
const archivingSource = ref<FormSource | null>(null);
const isArchiveSourceOpen = ref(false);
const downloadingSource = ref<FormSource | null>(null);
const isDownloadOpen = ref(false);

const { mutate: createSource, isPending: isCreatingSource } =
  useCreateFormSourceMutation(formId);
const { mutate: updateSource, isPending: isUpdatingSource } =
  useUpdateFormSourceMutation();

function onCreateSource(name: string) {
  createSource(name, {
    onSuccess: (source) => {
      isCreateSourceOpen.value = false;
      toast.add({ title: 'QR code added', color: 'success' });
      downloadingSource.value = source;
      isDownloadOpen.value = true;
    },
    onError: (error) => showError('Could not add QR code', error),
  });
}

function onRenameSource(name: string) {
  if (!renamingSource.value) return;
  updateSource(
    { sourceId: renamingSource.value.id, name },
    {
      onSuccess: () => {
        isRenameSourceOpen.value = false;
        toast.add({ title: 'QR code renamed', color: 'success' });
      },
      onError: (error) => showError('Could not rename QR code', error),
    }
  );
}

function setSourceArchived(source: FormSource, archived: boolean) {
  updateSource(
    { sourceId: source.id, archived },
    {
      onSuccess: () => {
        isArchiveSourceOpen.value = false;
        toast.add({
          title: archived ? 'QR code archived' : 'QR code restored',
          color: 'success',
        });
      },
      onError: (error) =>
        showError(
          archived ? 'Could not archive QR code' : 'Could not restore QR code',
          error
        ),
    }
  );
}

function lastResponseText(source: FormSource) {
  return source.lastSubmittedAt
    ? formatDistanceToNowStrict(new Date(source.lastSubmittedAt), {
        addSuffix: true,
      })
    : null;
}
</script>

<template>
  <div
    v-if="userOrgs && !canManage"
    class="flex flex-col items-center justify-center gap-6 py-20"
  >
    <p class="text-sm text-subtle">Form not found.</p>
  </div>

  <div v-else-if="isLoading" class="flex flex-col gap-6 py-2">
    <USkeleton class="h-8 w-80 rounded-md" />
    <USkeleton class="h-10 w-96 max-w-full rounded-md" />
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
    </div>
  </div>

  <div
    v-else-if="!form"
    class="flex flex-col items-center justify-center gap-6 py-20"
  >
    <p class="text-sm text-subtle">Form not found.</p>
    <UButton
      label="Back to Forms"
      leading-icon="i-lucide-chevron-left"
      color="neutral"
      class="h-10 cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
      @click="goBack"
    />
  </div>

  <FormDetailShell
    v-else
    v-model:active-tab="activeTab"
    :title="form.title"
    :status-label="formStatusLabel(form.closedReason)"
    :is-archived="!!form.archivedAt"
    @back="goBack"
    @duplicate="onDuplicate"
    @archive="isArchiveFormOpen = true"
    @restore="saveForm({ archived: false }, 'Form restored')"
  >
    <template v-if="activeTab === 'dashboard'">
      <FormDashboard
        v-if="stats"
        v-model:source-id="sourceFilter"
        :stats="stats"
        :source-options="sourceOptions"
      />
      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
      </div>
    </template>

    <FormResponses
      v-else-if="activeTab === 'responses'"
      v-model:source-id="sourceFilter"
      v-model:page="responsesPage"
      :fields="form.fields"
      :rows="submissions?.items ?? []"
      :total="submissions?.total ?? 0"
      :page-size="FORM_SUBMISSIONS_PAGE_SIZE"
      :loading="isFetchingSubmissions"
      :source-options="sourceOptions"
      @export="exportResponses"
      @open-file="openFile"
    />

    <FormSources
      v-else-if="activeTab === 'qr-codes'"
      :sources="sources ?? []"
      @create="isCreateSourceOpen = true"
      @download="
        (source) => {
          downloadingSource = source;
          isDownloadOpen = true;
        }
      "
      @copy="(source) => copyLink(source.url, source.name)"
      @rename="
        (source) => {
          renamingSource = source;
          isRenameSourceOpen = true;
        }
      "
      @archive="
        (source) => {
          archivingSource = source;
          isArchiveSourceOpen = true;
        }
      "
      @restore="(source) => setSourceArchived(source, false)"
    />

    <!-- Kept mounted so switching tabs doesn't drop unsaved edits. -->
    <FormBuilder
      v-show="activeTab === 'questions'"
      :form="form"
      :kinds="fieldKinds"
      :saving="isSaving"
      @save="(changes) => saveForm(changes)"
    />
    <FormSettings
      v-show="activeTab === 'settings'"
      :form="form"
      :saving="isSaving"
      @save="(changes) => saveForm(changes)"
      @archive="isArchiveFormOpen = true"
      @restore="saveForm({ archived: false }, 'Form restored')"
    />
  </FormDetailShell>

  <FormNameModal
    v-model:open="isCreateSourceOpen"
    title="Add a QR code"
    label="QR code name"
    placeholder="e.g. Booth A, Junction City store"
    confirm-label="Add QR Code"
    :max-length="80"
    :pending="isCreatingSource"
    @confirm="onCreateSource"
  />

  <FormNameModal
    v-model:open="isRenameSourceOpen"
    title="Rename QR code"
    label="QR code name"
    :initial-value="renamingSource?.name"
    confirm-label="Save"
    :max-length="80"
    :pending="isUpdatingSource"
    @confirm="onRenameSource"
  />

  <FormQrDownloadSlideover
    v-model:open="isDownloadOpen"
    :source="downloadingSource"
    :form-title="form?.title ?? ''"
    :layouts="qrLayouts"
  />

  <UiConfirmDeleteModal
    v-model:open="isArchiveSourceOpen"
    title="Archive QR Code?"
    confirm-label="Archive"
    :pending="isUpdatingSource"
    @confirm="archivingSource && setSourceArchived(archivingSource, true)"
  >
    <span class="font-medium text-ink">"{{ archivingSource?.name }}"</span>
    has {{ archivingSource?.submissionCount ?? 0 }}
    {{ archivingSource?.submissionCount === 1 ? 'response' : 'responses' }}
    <template v-if="archivingSource && lastResponseText(archivingSource)">
      (last one {{ lastResponseText(archivingSource) }})</template
    >. They stay in Responses under this name. Anyone who scans a printed copy
    of this code will see that the form is closed, so take it down from
    the&nbsp;booth.
  </UiConfirmDeleteModal>

  <UiConfirmDeleteModal
    v-model:open="isArchiveFormOpen"
    title="Archive Form?"
    confirm-label="Archive"
    :pending="isSaving"
    @confirm="archiveForm"
  >
    <span class="font-medium text-ink">"{{ form?.title }}"</span>
    stops taking responses and every QR code shows it as closed. Its
    {{ form?.submissionCount ?? 0 }}
    {{ form?.submissionCount === 1 ? 'response is' : 'responses are' }} kept,
    and you can restore it any&nbsp;time.
  </UiConfirmDeleteModal>
</template>
