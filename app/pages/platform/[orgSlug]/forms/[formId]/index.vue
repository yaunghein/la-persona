<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { format, formatDistanceToNowStrict } from 'date-fns';
import {
  FORM_DETAIL_TABS,
  visibleFormFields,
  type FormDetailTab,
  type FormSource,
  type FormSubmissionRow,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';
import { slugify } from '~~/shared/utils/slugify';
import { ROUTES } from '~~/shared/utils/routes';
import { PLATFORM_TIME_ZONE } from '~~/shared/utils/time-zone';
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
const { data: session } = await authClient.useSession(useFetch);
const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === organizationSlug.value)
);
const canManage = computed(() => canManageForms(currentOrg.value));

const activeTab = computed<FormDetailTab>({
  get: () => {
    const tab = route.query.tab;
    return FORM_DETAIL_TABS.includes(tab as FormDetailTab)
      ? (tab as FormDetailTab)
      : form.value?.submissionCount
        ? 'responses'
        : 'questions';
  },
  set: (tab) => {
    router.push({ query: { ...route.query, tab } });
  },
});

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

const {
  data: form,
  isLoading,
  error: formError,
  refetch: refetchForm,
} = useFormQuery(formId);
const { data: templates } = useFormTemplatesQuery(organizationSlug);
const { data: organizers } = useOrganizersQuery(organizationSlug, {
  enabled: canManage,
});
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
const activeSourceCount = computed(
  () => (sources.value ?? []).filter((source) => !source.archivedAt).length
);
const listUrl = useState<string>('forms:list-url', () => '');
function goBack() {
  const list = ROUTES.FORMS.PLATFORM_LIST(organizationSlug.value);
  navigateTo(listUrl.value.split('?')[0] === list ? listUrl.value : list);
}
const goBackToPrevious = useBackNavigation(goBack);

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

type FormEditor = {
  isDirty: boolean;
  /** Questions uploads a new form image before it saves. */
  isUploadingImage?: boolean;
  save: () => void;
  discard: () => void;
};
const builder = useTemplateRef<FormEditor>('builder');
const settings = useTemplateRef<FormEditor>('settings');
// Questions and Settings each own their draft; the shell's Save button
// saves whichever one is on screen.
const activeEditor = computed<FormEditor | null>(() => {
  if (activeTab.value === 'questions') return builder.value;
  if (activeTab.value === 'settings') return settings.value;
  return null;
});

useLeaveGuard(() => !!(builder.value?.isDirty || settings.value?.isDirty));

const isDiscardOpen = ref(false);
function openDiscard() {
  isDiscardOpen.value = true;
}
function discardChanges() {
  activeEditor.value?.discard();
  isDiscardOpen.value = false;
  toast.add({ title: 'Changes discarded', color: 'neutral' });
}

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

// A form can't open without questions, so the first questions saved open it.
function saveQuestions(changes: Omit<UpdateFormRequest, 'expectedUpdatedAt'>) {
  const isFirstQuestions =
    form.value?.closedReason === 'closed' &&
    !visibleFormFields(form.value.fields).length &&
    !!changes.fields?.length;
  if (!isFirstQuestions) return saveForm(changes);
  saveForm({ ...changes, isOpen: true }, 'Form is open');
}

const isArchiveFormOpen = ref(false);

function archiveForm() {
  saveForm({ archived: true }, 'Form archived', () => {
    isArchiveFormOpen.value = false;
  });
}

const isDuplicateFormOpen = ref(false);
const { mutate: duplicateForm, isPending: isDuplicating } =
  useDuplicateFormMutation();

function onDuplicate() {
  duplicateForm(formId.value, {
    onSuccess: (copy) => {
      isDuplicateFormOpen.value = false;
      toast.add({ title: 'Form duplicated', color: 'success' });
      navigateTo({
        path: ROUTES.FORMS.PLATFORM(organizationSlug.value, copy.id),
        query: { tab: 'questions' },
      });
    },
    onError: (error) => showError('Could not duplicate form', error),
  });
}

const isDeleteFormOpen = ref(false);
const { mutate: deleteForm, isPending: isDeleting } = useDeleteFormMutation();

function onDelete() {
  deleteForm(formId.value, {
    onSuccess: () => {
      isDeleteFormOpen.value = false;
      toast.add({ title: 'Form deleted', color: 'success' });
      goBack();
    },
    onError: (error) => showError('Could not delete form', error),
  });
}

// ── Responses ───────────────────────────────────────────────────────────────

const showDeletedFields = ref(false);
const showArchivedSources = ref(false);
const tabActions = computed<DropdownMenuItem[]>(() => {
  if (activeTab.value === 'qr-codes') {
    const archivedCount =
      sources.value?.filter((source) => source.archivedAt).length ?? 0;
    if (!archivedCount) return [];
    return [
      {
        label: `Show archived QRs (${archivedCount})`,
        icon: 'i-lucide-archive',
        type: 'checkbox' as const,
        checked: showArchivedSources.value,
        onUpdateChecked: (checked: boolean) => {
          showArchivedSources.value = checked;
        },
        onSelect: (event: Event) => event.preventDefault(),
      },
    ];
  }
  if (activeTab.value === 'questions') {
    return visibleFormFields(form.value?.fields ?? []).length
      ? [
          {
            label: 'Save Questions as Template',
            icon: 'i-lucide-layout-template',
            onSelect: () => {
              isSaveTemplateOpen.value = true;
            },
          },
        ]
      : [];
  }
  if (activeTab.value !== 'responses') return [];
  const hasDeletedFields = form.value?.fields.some((field) => field.hiddenAt);
  return [
    ...(hasDeletedFields
      ? [
          {
            label: 'Show deleted questions',
            icon: 'i-lucide-eye',
            type: 'checkbox' as const,
            checked: showDeletedFields.value,
            onUpdateChecked: (checked: boolean) => {
              showDeletedFields.value = checked;
            },
            onSelect: (event: Event) => event.preventDefault(),
          },
        ]
      : []),
    {
      label: 'Export CSV',
      icon: 'i-lucide-download',
      onSelect: exportResponses,
    },
  ];
});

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
  try {
    await openSignedLink(() =>
      fetchFormFileLink(formId.value, submissionId, fieldId)
    );
  } catch (error) {
    showError('Could not open file', error);
  }
}

// ── Templates ───────────────────────────────────────────────────────────────

const isSaveTemplateOpen = ref(false);
const { mutate: createTemplate, isPending: isCreatingTemplate } =
  useCreateFormTemplateMutation(organizationSlug);

function onSaveTemplate(name: string) {
  if (!form.value) return;
  createTemplate(
    {
      name,
      fields: toFieldInputs(
        toQuestionDrafts(form.value.fields, { asCopy: true })
      ),
    },
    {
      onSuccess: () => {
        isSaveTemplateOpen.value = false;
        toast.add({
          title: 'Template saved',
          description: 'Find it under Templates on the Forms page.',
          color: 'success',
        });
      },
      onError: (error) => showError('Could not save template', error),
    }
  );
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
      toast.add({ title: 'QR added', color: 'success' });
      downloadingSource.value = source;
      isDownloadOpen.value = true;
    },
    onError: (error) => showError('Could not add QR', error),
  });
}

function onRenameSource(name: string) {
  if (!renamingSource.value) return;
  updateSource(
    { sourceId: renamingSource.value.id, name },
    {
      onSuccess: () => {
        isRenameSourceOpen.value = false;
        toast.add({ title: 'QR renamed', color: 'success' });
      },
      onError: (error) => showError('Could not rename QR', error),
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
          title: archived ? 'QR archived' : 'QR restored',
          color: 'success',
        });
      },
      onError: (error) =>
        showError(
          archived ? 'Could not archive QR' : 'Could not restore QR',
          error
        ),
    }
  );
}

const viewingSubmission = ref<FormSubmissionRow | null>(null);
const isViewSubmissionOpen = ref(false);

const deletingSubmission = ref<FormSubmissionRow | null>(null);
const isDeleteSubmissionOpen = ref(false);
const { mutate: deleteSubmission, isPending: isDeletingSubmission } =
  useDeleteFormSubmissionMutation(formId);

function onDeleteSubmission() {
  const submission = deletingSubmission.value;
  if (!submission) return;
  const wasLastOnPage = submissions.value?.items.length === 1;
  deleteSubmission(submission.id, {
    onSuccess: () => {
      isDeleteSubmissionOpen.value = false;
      if (wasLastOnPage && responsesPage.value > 1) responsesPage.value -= 1;
      toast.add({ title: 'Response deleted', color: 'success' });
    },
    onError: (error) => showError('Could not delete response', error),
  });
}

const deletingSource = ref<FormSource | null>(null);
const isDeleteSourceOpen = ref(false);
const { mutate: deleteSource, isPending: isDeletingSource } =
  useDeleteFormSourceMutation();

function onDeleteSource() {
  const source = deletingSource.value;
  if (!source) return;
  deleteSource(source.id, {
    onSuccess: () => {
      isDeleteSourceOpen.value = false;
      if (sourceFilter.value === source.id) sourceFilter.value = '';
      toast.add({ title: 'QR deleted', color: 'success' });
    },
    onError: (error) => showError('Could not delete QR', error),
  });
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
  <UiNotFoundState
    v-if="userOrgs && !canManage"
    icon="i-lucide-file-search"
    title="We couldn’t find this&nbsp;form"
    description="It may have been deleted, or the link is out of date. Ask the organizer for a fresh&nbsp;link."
    back-label="Visit Your Community"
    back-icon="i-lucide-house-heart"
    @back="navigateTo(`${ROUTES.PLATFORM.ROOT}/${organizationSlug}/about`)"
  />

  <div v-else-if="isLoading" class="flex flex-col gap-6 py-2">
    <USkeleton class="h-8 w-80 rounded-md" />
    <USkeleton class="h-10 w-96 max-w-full rounded-md" />
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
    </div>
  </div>

  <UiNotFoundState
    v-else-if="!form"
    icon="i-lucide-file-search"
    title="We couldn’t find this&nbsp;form"
    description="It may have been deleted, or the link is out of date. Everything else you’ve built is right where you left&nbsp;it."
    back-label="See All Your Forms"
    back-icon="i-lucide-layout-list"
    :error="formError"
    @back="goBack"
    @retry="refetchForm()"
  />

  <FormDetailShell
    v-else
    v-model:active-tab="activeTab"
    :title="form.title"
    :status-label="formStatusLabel(form.closedReason)"
    :is-accepting="!form.closedReason"
    :status-hint="
      form.closedReason === 'closed' && !visibleFormFields(form.fields).length
        ? 'Closed because this form has no questions yet. It opens when you save your first question.'
        : undefined
    "
    :tab-actions="tabActions"
    @back="goBackToPrevious"
    @duplicate="isDuplicateFormOpen = true"
  >
    <template
      v-if="activeTab === 'insights' || activeTab === 'responses'"
      #toolbar
    >
      <div class="min-w-0 flex-1 sm:w-60 sm:flex-none">
        <FormSourceFilter
          v-model="sourceFilter"
          :options="sourceOptions"
          :active-source-count="activeSourceCount"
          @manage="activeTab = 'qr-codes'"
        />
      </div>
      <UTooltip v-if="activeTab === 'responses'" text="Export CSV">
        <UButton
          icon="i-material-symbols-download-sharp"
          color="neutral"
          aria-label="Export responses as CSV"
          :ui="{ leadingIcon: 'size-5' }"
          class="flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
          @click="exportResponses"
        />
      </UTooltip>
    </template>

    <template v-if="activeEditor" #actions>
      <div
        class="fixed bottom-6 left-1/2 z-40 flex shrink-0 -translate-x-1/2 items-center gap-1 rounded-full bg-surface p-1 shadow-lg sm:static sm:translate-x-0 sm:gap-2 sm:bg-transparent sm:p-0 sm:shadow-none"
      >
        <UButton
          label="Discard"
          color="neutral"
          variant="ghost"
          :disabled="!activeEditor.isDirty || isSaving"
          class="h-11 cursor-pointer justify-center rounded-full px-5 text-sm font-medium text-subtle hover:bg-raised hover:text-ink"
          @click="openDiscard"
        />
        <UButton
          label="Save Changes"
          leading-icon="i-lucide-check"
          color="neutral"
          :disabled="!activeEditor.isDirty"
          :loading="isSaving || !!activeEditor.isUploadingImage"
          class="h-11 cursor-pointer justify-center rounded-full bg-ink pr-6 pl-5 text-sm font-medium whitespace-nowrap text-ink-inverse hover:bg-ink/90"
          @click="activeEditor.save()"
        />
      </div>
    </template>

    <template v-if="activeTab === 'insights'">
      <FormDashboard v-if="stats" :stats="stats" />
      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
      </div>
    </template>

    <FormResponses
      v-else-if="activeTab === 'responses'"
      v-model:page="responsesPage"
      :fields="form.fields"
      :rows="submissions?.items ?? []"
      :total="submissions?.total ?? 0"
      :page-size="FORM_SUBMISSIONS_PAGE_SIZE"
      :loading="isFetchingSubmissions"
      :show-deleted-fields="showDeletedFields"
      @open-file="openFile"
      @open="
        (row) => {
          viewingSubmission = row;
          isViewSubmissionOpen = true;
        }
      "
      @delete="
        (row) => {
          deletingSubmission = row;
          isDeleteSubmissionOpen = true;
        }
      "
    />

    <FormSources
      v-else-if="activeTab === 'qr-codes'"
      :sources="sources ?? []"
      :show-archived="showArchivedSources"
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
      @delete="
        (source) => {
          deletingSource = source;
          isDeleteSourceOpen = true;
        }
      "
    />

    <!-- Kept mounted so switching tabs doesn't drop unsaved edits. -->
    <FormBuilder
      ref="builder"
      v-show="activeTab === 'questions'"
      :form="form"
      :templates="templates ?? []"
      @save="saveQuestions"
    />
    <FormSettings
      ref="settings"
      v-show="activeTab === 'settings'"
      :form="form"
      :organizers="organizers ?? []"
      :current-user-id="session?.user.id ?? ''"
      :time-zone="currentOrg?.timeZone ?? PLATFORM_TIME_ZONE"
      @save="(changes) => saveForm(changes)"
      @archive="isArchiveFormOpen = true"
      @restore="saveForm({ archived: false }, 'Form restored')"
      @delete="isDeleteFormOpen = true"
    />
  </FormDetailShell>

  <FormNameModal
    v-model:open="isCreateSourceOpen"
    title="Add a QR"
    label="QR name"
    placeholder="e.g. Booth A, Junction City store"
    confirm-label="Add QR"
    :max-length="80"
    :pending="isCreatingSource"
    @confirm="onCreateSource"
  />

  <FormNameModal
    v-model:open="isRenameSourceOpen"
    title="Rename QR"
    label="QR name"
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

  <FormNameModal
    v-model:open="isSaveTemplateOpen"
    title="Save as template"
    label="Template name"
    :initial-value="form?.title"
    confirm-label="Save Template"
    :max-length="80"
    :pending="isCreatingTemplate"
    @confirm="onSaveTemplate"
  />

  <UiConfirmDeleteModal
    v-model:open="isDiscardOpen"
    title="Discard changes?"
    confirm-label="Discard"
    @confirm="discardChanges"
  >
    Your unsaved edits on this tab are lost, and the form goes back to its last
    saved&nbsp;version.
  </UiConfirmDeleteModal>

  <UiConfirmDeleteModal
    v-model:open="isArchiveSourceOpen"
    title="Archive QR?"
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

  <FormResponseSlideover
    v-model:open="isViewSubmissionOpen"
    :submission="viewingSubmission"
    :fields="form?.fields ?? []"
    @open-file="openFile"
  />

  <UiConfirmDeleteModal
    v-model:open="isDeleteSubmissionOpen"
    title="Delete response?"
    :pending="isDeletingSubmission"
    @confirm="onDeleteSubmission"
  >
    The response from
    <span class="font-medium text-ink"
      >"{{ deletingSubmission?.sourceName }}"</span
    >
    on
    {{
      deletingSubmission
        ? format(new Date(deletingSubmission.submittedAt), 'd MMM yyyy, h:mm a')
        : ''
    }}
    is deleted for good, along with any files the visitor uploaded. This can't
    be&nbsp;undone.
  </UiConfirmDeleteModal>

  <UiConfirmDeleteModal
    v-model:open="isDeleteSourceOpen"
    title="Delete QR?"
    :pending="isDeletingSource"
    @confirm="onDeleteSource"
  >
    <span class="font-medium text-ink">"{{ deletingSource?.name }}"</span>
    and its {{ deletingSource?.submissionCount ?? 0 }}
    {{ deletingSource?.submissionCount === 1 ? 'response' : 'responses' }}
    are deleted for good, along with any files visitors uploaded through it.
    Printed copies stop working. This can't be undone. To keep the responses,
    archive the QR&nbsp;instead.
  </UiConfirmDeleteModal>

  <UiConfirmDeleteModal
    v-model:open="isArchiveFormOpen"
    title="Archive Form?"
    confirm-label="Archive"
    :pending="isSaving"
    @confirm="archiveForm"
  >
    <span class="font-medium text-ink">"{{ form?.title }}"</span>
    stops taking responses and every QR shows it as closed. Its
    {{ form?.submissionCount ?? 0 }}
    {{ form?.submissionCount === 1 ? 'response is' : 'responses are' }} kept,
    and you can restore it any&nbsp;time.
  </UiConfirmDeleteModal>

  <UiConfirmDeleteModal
    v-model:open="isDuplicateFormOpen"
    title="Duplicate Form?"
    confirm-label="Duplicate"
    confirm-color="neutral"
    :pending="isDuplicating"
    @confirm="onDuplicate"
  >
    A copy of <span class="font-medium text-ink">"{{ form?.title }}"</span>
    opens with the same questions, settings and cover, plus a new Default QR.
    Responses and other QRs stay with the&nbsp;original.
  </UiConfirmDeleteModal>

  <UiConfirmDeleteModal
    v-model:open="isDeleteFormOpen"
    title="Delete Form?"
    :pending="isDeleting"
    @confirm="onDelete"
  >
    <span class="font-medium text-ink">"{{ form?.title }}"</span>
    and its {{ form?.submissionCount ?? 0 }}
    {{ form?.submissionCount === 1 ? 'response' : 'responses' }}, QRs and
    uploaded files are deleted for good. Printed QRs stop working. This can't be
    undone. To keep the responses, archive the form&nbsp;instead.
  </UiConfirmDeleteModal>
</template>
