<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { format, parseISO } from 'date-fns';
import { slugify } from '~~/shared/utils/slugify';
import { ROUTES } from '~~/shared/utils/routes';
import { PLATFORM_TIME_ZONE } from '~~/shared/utils/time-zone';
import {
  ANNOUNCEMENT_COOLDOWN_DAYS,
  APPLICATION_STATUS_LABELS,
  nextAnnouncementAt,
  OPPORTUNITY_DETAIL_TABS,
  type ApplicationStatus,
  type CreateOpportunityRequest,
  type InterviewDetailsInput,
  type OpportunityApplicationRow,
  type OpportunityDetailTab,
  type UpdateOpportunityRequest,
} from '~~/shared/contracts/opportunity';
import type { FormFieldInputs } from '~/features/form/utils/form-question-drafts';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();
const router = useRouter();
const { organizationSlug } = useOrganizationSlug();
const opportunityId = computed(() => String(route.params.opportunityId || ''));
const { data: userOrgs } = useUserOrganizations();
const { data: session } = await authClient.useSession(useFetch);
const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === organizationSlug.value)
);
const canManage = computed(() => isCommunityManager(currentOrg.value));
const timeZone = computed(
  () => currentOrg.value?.timeZone ?? PLATFORM_TIME_ZONE
);
const currentUserId = computed(() => session.value?.user.id ?? '');

const {
  data: opportunity,
  isLoading,
  error: opportunityError,
  refetch: refetchOpportunity,
} = useOpportunityQuery(opportunityId);

const listUrl = useState<string>('opportunities:list-url', () => '');
function goBack() {
  const list = ROUTES.OPPORTUNITIES.PLATFORM_LIST(organizationSlug.value);
  navigateTo(listUrl.value.split('?')[0] === list ? listUrl.value : list);
}
const goBackToPrevious = useBackNavigation(goBack);

function showError(title: string, error: unknown) {
  toast.add({
    title,
    description: apiErrorMessage(error),
    color: 'error',
    actions:
      apiErrorCode(error) === 'opportunity_changed'
        ? [{ label: 'Reload', onClick: () => void refetchOpportunity() }]
        : undefined,
  });
}

// ── Organizer ───────────────────────────────────────────────────────────────

const activeTab = computed<OpportunityDetailTab>({
  get: () => {
    const tab = route.query.tab;
    return OPPORTUNITY_DETAIL_TABS.includes(tab as OpportunityDetailTab)
      ? (tab as OpportunityDetailTab)
      : opportunity.value?.applicationCount
        ? 'applications'
        : 'details';
  },
  set: (tab) => {
    router.push({ query: { ...route.query, tab } });
  },
});

const statusFilter = useQueryState<ApplicationStatus | ''>('status', '', {
  push: true,
});
const applicationsPage = useQueryPage();
const { data: organizers } = useOrganizersQuery(organizationSlug, {
  enabled: canManage,
});
const { data: templates } = useFormTemplatesQuery(() =>
  canManage.value ? organizationSlug.value : ''
);
const {
  data: applications,
  isFetching: isFetchingApplications,
  refetch: refetchApplications,
} = useOpportunityApplicationsQuery(
  opportunityId,
  statusFilter,
  applicationsPage,
  {
    enabled: canManage,
  }
);
const { data: stats } = useOpportunityStatsQuery(opportunityId, {
  enabled: () => canManage.value && activeTab.value === 'insights',
});

const { mutate: updateOpportunity, isPending: isSaving } =
  useUpdateOpportunityMutation(opportunityId);

function saveOpportunity(
  changes: Omit<UpdateOpportunityRequest, 'expectedUpdatedAt'>,
  successTitle = 'Changes saved',
  onSuccess?: () => void
) {
  if (!opportunity.value) return;
  updateOpportunity(
    { ...changes, expectedUpdatedAt: opportunity.value.updatedAt },
    {
      onSuccess: () => {
        onSuccess?.();
        toast.add({ title: successTitle, color: 'success' });
      },
      onError: (error) => showError('Could not save changes', error),
    }
  );
}

const isEditOpen = ref(false);
const editSlideover = ref<{ clearDraft: () => void }>();

function onEditDetails(changes: Omit<CreateOpportunityRequest, 'fields'>) {
  saveOpportunity(changes, 'Opportunity updated', () => {
    editSlideover.value?.clearDraft();
    isEditOpen.value = false;
  });
}

function saveQuestions(fields: FormFieldInputs) {
  saveOpportunity({ fields }, 'Questions saved');
}

const isCloseOpen = ref(false);

function openClose() {
  isCloseOpen.value = true;
}

function onClose(reason: string) {
  saveOpportunity(
    { isOpen: false, closeNote: reason },
    'Opportunity closed',
    () => {
      isCloseOpen.value = false;
    }
  );
}

function onReopen() {
  saveOpportunity({ isOpen: true }, 'Opportunity reopened');
}

const isAnnounceOpen = ref(false);
const isReminder = computed(() => !!opportunity.value?.announcedAt);
const nextReminderAt = computed(() =>
  nextAnnouncementAt(opportunity.value?.announcedAt ?? null)
);

/** First send, then a reminder every 14 days while it's open; says why when it can't. */
const announceItem = computed(() => ({
  label: isReminder.value ? 'Remind Members' : 'Email Members About It',
  reason: opportunity.value?.closedReason
    ? 'Reopen it to email members'
    : nextReminderAt.value
      ? `Members emailed ${format(new Date(opportunity.value!.announcedAt!), 'd MMM')}. Next reminder from ${format(nextReminderAt.value, 'd MMM')}`
      : null,
}));
const { mutate: announce, isPending: isAnnouncing } =
  useAnnounceOpportunityMutation(opportunityId);

function onAnnounce() {
  announce(undefined, {
    onSuccess: ({ recipients }) => {
      isAnnounceOpen.value = false;
      toast.add({
        title: isReminder.value
          ? 'Reminder on its way'
          : 'On its way to your members',
        description: `${recipients} ${recipients === 1 ? 'member' : 'members'} will hear about this opportunity.`,
        color: 'success',
      });
    },
    onError: (error) => showError('Could not email members', error),
  });
}

const isDeleteOpen = ref(false);
const { mutate: deleteOpportunity, isPending: isDeleting } =
  useDeleteOpportunityMutation();

function onDelete() {
  deleteOpportunity(opportunityId.value, {
    onSuccess: () => {
      isDeleteOpen.value = false;
      toast.add({ title: 'Opportunity deleted', color: 'success' });
      goBack();
    },
    onError: (error) => showError('Could not delete opportunity', error),
  });
}

/** With applications it can only be closed, so the same button closes it. */
function onDeleteConfirm() {
  if (!opportunity.value?.applicationCount) return onDelete();
  isDeleteOpen.value = false;
  isCloseOpen.value = true;
}

const isSaveTemplateOpen = ref(false);
const templateFields = ref<FormFieldInputs>([]);
const { mutate: createTemplate, isPending: isCreatingTemplate } =
  useCreateFormTemplateMutation(organizationSlug);

function openSaveTemplate(fields: FormFieldInputs) {
  templateFields.value = fields.map(({ id: _id, options, ...field }) => ({
    ...field,
    options: options?.map(({ label }) => ({ label })),
  }));
  isSaveTemplateOpen.value = true;
}

function onSaveTemplate(name: string) {
  createTemplate(
    { name, fields: templateFields.value },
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

const tabActions = computed<DropdownMenuItem[]>(() =>
  activeTab.value === 'applications'
    ? [
        {
          label: 'Export CSV',
          icon: 'i-lucide-download',
          onSelect: exportApplications,
        },
        {
          label: 'Decline Remaining Applicants',
          icon: 'i-lucide-circle-x',
          description: undecidedTotal.value
            ? undefined
            : 'Nobody left to decline',
          disabled: !undecidedTotal.value,
          onSelect: () => {
            isDeclineOpen.value = true;
          },
        },
      ]
    : []
);

async function exportApplications() {
  if (!opportunity.value?.applicationCount) {
    toast.add({
      title: 'Nothing to export',
      description: 'Applications will show up here as they come in.',
      color: 'warning',
    });
    return;
  }
  try {
    const blob = await downloadOpportunityApplicationsCsv(opportunityId.value);
    const title = slugify(opportunity.value.title).slice(0, 48);
    downloadFile({
      blob,
      fileName: `${title || 'opportunity'}-applications-${format(new Date(), 'yyyy-MM-dd')}.csv`,
    });
  } catch (error) {
    showError('Export failed', error);
  }
}

async function openFile(applicationId: string, fieldId: string) {
  try {
    await openSignedLink(() =>
      fetchApplicationFileLink(applicationId, fieldId)
    );
  } catch (error) {
    showError('Could not open file', error);
  }
}

// ── One application ─────────────────────────────────────────────────────────

const selectedApplication = ref<OpportunityApplicationRow | null>(null);
// In the URL so email links and refreshes open the application. It may not
// be on the loaded page, so a link fetches it by id.
const applicationParam = useQueryState<string>('application', '');
const isApplicationOpen = computed({
  get: () => !!applicationParam.value && !!selectedApplication.value,
  set: (open) => {
    if (!open) applicationParam.value = '';
  },
});
const { data: linkedApplication } = useOpportunityApplicationQuery(() =>
  canManage.value && applicationParam.value !== selectedApplication.value?.id
    ? applicationParam.value
    : ''
);
watch(linkedApplication, (row) => {
  if (row) openApplication(row);
});
const isInterviewOpen = ref(false);
const { mutateAsync: updateStatus, isPending: isUpdatingStatus } =
  useUpdateApplicationStatusMutation();

async function openApplication(row: OpportunityApplicationRow) {
  selectedApplication.value = row;
  applicationParam.value = row.id;
  // Opening it is the review starting; the applicant sees "In review".
  if (row.status !== 'applied') return;
  try {
    selectedApplication.value = await updateStatus({
      applicationId: row.id,
      status: 'in_review',
    });
  } catch {
    // Still readable; the status just stays "Applied" until the next try.
  }
}

type Decision = 'in_review' | 'shortlisted' | 'selected' | 'not_selected';
const decision = ref<Decision | null>(null);
const isDecisionOpen = ref(false);
const isNoteOnly = ref(false);

function askDecision(status: 'shortlisted' | 'selected' | 'not_selected') {
  decision.value = status;
  isNoteOnly.value = false;
  isDecisionOpen.value = true;
}

/** Rewrites the note on the current status; the applicant isn't emailed again. */
function editNote() {
  const application = selectedApplication.value;
  if (!application) return;
  // Interview notes live with the interview details.
  if (application.status === 'interview') {
    isInterviewOpen.value = true;
    return;
  }
  if (application.status === 'applied') return;
  decision.value = application.status;
  isNoteOnly.value = true;
  isDecisionOpen.value = true;
}

async function decide(note: string | null) {
  const status = decision.value;
  if (!selectedApplication.value || !status) return;
  try {
    selectedApplication.value = await updateStatus({
      applicationId: selectedApplication.value.id,
      status,
      note,
    });
    isDecisionOpen.value = false;
    if (isNoteOnly.value) {
      toast.add({ title: 'Note updated', color: 'success' });
      return;
    }
    toast.add({
      title: `Moved to ${APPLICATION_STATUS_LABELS[status]}`,
      description: 'We let the applicant know by email.',
      color: 'success',
    });
    if (status === 'selected') void suggestClosingIfFilled();
  } catch (error) {
    showError('Could not update the application', error);
  }
}

/** Openings are a hint, not a limit: once they're all filled, offer to close. */
async function suggestClosingIfFilled() {
  const openings = opportunity.value?.openings;
  if (!openings || opportunity.value?.closedReason) return;
  const fresh = await refetchApplications();
  const selected = fresh.data?.statusCounts.selected ?? 0;
  if (selected < openings) return;
  toast.add({
    title:
      openings === 1
        ? 'The opening is filled'
        : `All ${openings} openings are filled`,
    description: 'Close applications when you’re ready.',
    color: 'neutral',
    actions: [
      {
        label: 'Close Applications',
        color: 'neutral',
        variant: 'outline',
        onClick: openClose,
      },
    ],
  });
}

// ── Decline everyone still undecided ────────────────────────────────────────

const UNDECIDED_STATUSES = [
  'applied',
  'in_review',
  'shortlisted',
  'interview',
] as const;
const undecidedCounts = computed(() =>
  UNDECIDED_STATUSES.map((status) => ({
    status,
    count: applications.value?.statusCounts[status] ?? 0,
  }))
);
const undecidedTotal = computed(() =>
  undecidedCounts.value.reduce((sum, item) => sum + item.count, 0)
);
const isDeclineOpen = ref(false);
const { mutate: declineRemaining, isPending: isDeclining } =
  useDeclineRemainingMutation(opportunityId);

function onDeclineRemaining(note: string | null) {
  declineRemaining(note, {
    onSuccess: ({ declined }) => {
      isDeclineOpen.value = false;
      toast.add({
        title: `${declined} ${declined === 1 ? 'applicant' : 'applicants'} declined`,
        description: 'Each of them gets an email with your note.',
        color: 'success',
      });
    },
    onError: (error) => showError('Could not decline applicants', error),
  });
}

async function scheduleInterview(details: {
  interview: InterviewDetailsInput;
  note: string | null;
}) {
  if (!selectedApplication.value) return;
  const isReschedule = selectedApplication.value.status === 'interview';
  try {
    selectedApplication.value = await updateStatus({
      applicationId: selectedApplication.value.id,
      status: 'interview',
      ...details,
    });
    isInterviewOpen.value = false;
    toast.add({
      title: isReschedule ? 'Interview updated' : 'Interview invitation sent!',
      description: 'We emailed the applicant all the details.',
      color: 'success',
    });
  } catch (error) {
    showError('Could not save the interview', error);
  }
}

// ── Member ──────────────────────────────────────────────────────────────────

const isApplyOpen = ref(false);

function openApply() {
  isApplyOpen.value = true;
}
const myApplication = computed(() => opportunity.value?.myApplication ?? null);
const {
  isEnabled: isCalendarEnabled,
  isAdding: isAddingToCalendar,
  add: addToCalendar,
} = useInterviewCalendar(() => myApplication.value?.id ?? null);

let viewCounted = false;
watch(
  [opportunity, canManage],
  ([value, manager]) => {
    if (!import.meta.client || !value || manager || viewCounted) return;
    viewCounted = true;
    void recordOpportunityView(value.id);
  },
  { immediate: true }
);

async function openOwnFile(fieldId: string) {
  if (!myApplication.value) return;
  await openFile(myApplication.value.id, fieldId);
}

const statusLabel = computed(() =>
  opportunity.value
    ? opportunityStatusLabel(opportunity.value.closedReason)
    : ''
);
</script>

<template>
  <div v-if="isLoading" class="flex flex-col gap-6 py-2">
    <USkeleton class="h-8 w-80 rounded-md" />
    <USkeleton class="h-10 w-96 max-w-full rounded-md" />
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
    </div>
  </div>

  <UiNotFoundState
    v-else-if="!opportunity"
    icon="i-lucide-telescope"
    title="This opportunity has moved&nbsp;on"
    description="It may have been taken down, or the link is out of date. New ones are shared all the time, so keep&nbsp;exploring."
    back-label="Discover Other Opportunities"
    back-icon="i-lucide-compass"
    :error="opportunityError"
    @back="goBack"
    @retry="refetchOpportunity()"
  />

  <template v-else-if="canManage">
    <OpportunityDetailShell
      v-model:active-tab="activeTab"
      :title="opportunity.title"
      :status-label="statusLabel"
      :is-open="!opportunity.closedReason"
      :status-hint="
        opportunity.closedReason
          ? opportunityClosedExplanation(opportunity)
          : undefined
      "
      :tab-actions="tabActions"
      :announce="announceItem"
      :is-manually-closed="!opportunity.isOpen"
      @back="goBackToPrevious"
      @edit="isEditOpen = true"
      @announce="isAnnounceOpen = true"
      @close="isCloseOpen = true"
      @reopen="onReopen"
      @delete="isDeleteOpen = true"
    >
      <UAlert
        v-if="opportunity.closedReason === 'expired' && opportunity.deadline"
        color="warning"
        variant="subtle"
        icon="i-lucide-calendar-x"
        :title="`Applications closed on ${format(parseISO(opportunity.deadline), 'd MMM yyyy')}`"
        description="The deadline passed. Move it to a later date to take more&nbsp;applications."
        :actions="[
          {
            label: 'Edit Details',
            color: 'neutral',
            variant: 'outline',
            onClick: () => {
              isEditOpen = true;
            },
          },
        ]"
        class="mb-4"
      />
      <div
        v-if="activeTab === 'details'"
        class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]"
      >
        <OpportunityView
          :opportunity="opportunity"
          :community-name="currentOrg?.name ?? ''"
          :time-zone="timeZone"
        />
        <div class="flex flex-col gap-4 lg:sticky lg:top-6">
          <OpportunityPersonCard
            v-if="opportunity.postedBy"
            :person="opportunity.postedBy"
            caption="Posted by"
          />
          <div class="flex flex-col gap-2 rounded-lg bg-surface p-5">
            <p
              class="text-xs font-medium tracking-[1.2px] text-subtle uppercase"
            >
              Members email
            </p>
            <p class="text-sm text-ink">
              {{
                !opportunity.announcedAt
                  ? 'Not sent yet. Use the menu to email your members.'
                  : nextReminderAt
                    ? `Last sent ${format(new Date(opportunity.announcedAt), 'd MMM yyyy')}. You can send a reminder from ${format(nextReminderAt, 'd MMM')}.`
                    : `Last sent ${format(new Date(opportunity.announcedAt), 'd MMM yyyy')}. You can send a reminder from the menu.`
              }}
            </p>
          </div>
        </div>
      </div>

      <OpportunityQuestions
        v-show="activeTab === 'questions'"
        :opportunity="opportunity"
        :templates="templates ?? []"
        :saving="isSaving"
        @save="saveQuestions"
        @save-template="openSaveTemplate"
      />

      <OpportunityApplications
        v-if="activeTab === 'applications'"
        v-model:page="applicationsPage"
        v-model:status="statusFilter"
        :fields="opportunity.fields"
        :rows="applications?.items ?? []"
        :total="applications?.total ?? 0"
        :status-counts="applications?.statusCounts ?? null"
        :page-size="OPPORTUNITY_APPLICATIONS_PAGE_SIZE"
        :loading="isFetchingApplications && !applications"
        @open="openApplication"
        @open-file="openFile"
      />

      <template v-if="activeTab === 'insights'">
        <OpportunityDashboard v-if="stats" :stats="stats" />
        <div
          v-else
          class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <USkeleton v-for="index in 4" :key="index" class="h-27 rounded-lg" />
        </div>
      </template>
    </OpportunityDetailShell>

    <OpportunityCreateSlideover
      ref="editSlideover"
      v-model:open="isEditOpen"
      :opportunity="opportunity"
      :organizers="organizers ?? []"
      :templates="[]"
      :current-user-id="currentUserId"
      :time-zone="timeZone"
      :saving="isSaving"
      @save="onEditDetails"
    />

    <OpportunityApplicationSlideover
      v-model:open="isApplicationOpen"
      :application="selectedApplication"
      :fields="opportunity.fields"
      :time-zone="timeZone"
      :pending="isUpdatingStatus"
      @decide="askDecision"
      @interview="isInterviewOpen = true"
      @edit-note="editNote"
      @open-file="openFile"
    >
      <OpportunityStatusModal
        v-model:open="isDecisionOpen"
        :applicant-name="selectedApplication?.applicant.name ?? ''"
        :status="decision"
        :note-only="isNoteOnly"
        :initial-note="selectedApplication?.statusNote ?? null"
        :pending="isUpdatingStatus"
        @confirm="decide"
      />

      <OpportunityInterviewModal
        v-model:open="isInterviewOpen"
        :applicant-name="selectedApplication?.applicant.name ?? ''"
        :interview="selectedApplication?.interview ?? null"
        :note="selectedApplication?.statusNote ?? null"
        :organizers="organizers ?? []"
        :default-contact-id="opportunity.postedBy?.userId ?? currentUserId"
        :time-zone="timeZone"
        :pending="isUpdatingStatus"
        @confirm="scheduleInterview"
      />
    </OpportunityApplicationSlideover>

    <OpportunityDeclineModal
      v-model:open="isDeclineOpen"
      :counts="undecidedCounts"
      :initial-note="opportunity.isOpen ? null : opportunity.closeNote"
      :pending="isDeclining"
      @confirm="onDeclineRemaining"
    />

    <FormNameModal
      v-model:open="isCloseOpen"
      title="Close opportunity"
      label="Reason members will see"
      placeholder="e.g. Position filled, thank you all!"
      confirm-label="Close Opportunity"
      :max-length="300"
      :pending="isSaving"
      @confirm="onClose"
    />

    <FormNameModal
      v-model:open="isSaveTemplateOpen"
      title="Save as template"
      label="Template name"
      :initial-value="opportunity.title"
      confirm-label="Save Template"
      :max-length="80"
      :pending="isCreatingTemplate"
      @confirm="onSaveTemplate"
    />

    <UiConfirmDeleteModal
      v-model:open="isAnnounceOpen"
      :title="isReminder ? 'Remind Your Members?' : 'Tell Your Members?'"
      :confirm-label="isReminder ? 'Send Reminder' : 'Send to Members'"
      confirm-color="neutral"
      :pending="isAnnouncing"
      @confirm="onAnnounce"
    >
      <template v-if="isReminder">
        Members who haven't applied yet get a friendly reminder that
        <span class="font-medium text-ink">"{{ opportunity.title }}"</span> is
        still open. You can send the next one in
        {{ ANNOUNCEMENT_COOLDOWN_DAYS }}&nbsp;days.
      </template>
      <template v-else>
        Every member of {{ currentOrg?.name }} gets one friendly email about
        <span class="font-medium text-ink">"{{ opportunity.title }}"</span>. You
        can send a reminder {{ ANNOUNCEMENT_COOLDOWN_DAYS }} days later, so
        check the details and questions&nbsp;first.
      </template>
    </UiConfirmDeleteModal>

    <UiConfirmDeleteModal
      v-model:open="isDeleteOpen"
      title="Delete Opportunity?"
      :confirm-label="
        opportunity.applicationCount ? 'Close Instead' : undefined
      "
      :confirm-color="opportunity.applicationCount ? 'neutral' : undefined"
      :pending="isDeleting"
      @confirm="onDeleteConfirm"
    >
      <template v-if="opportunity.applicationCount">
        <span class="font-medium text-ink">"{{ opportunity.title }}"</span>
        has {{ opportunity.applicationCount }}
        {{
          opportunity.applicationCount === 1 ? 'application' : 'applications'
        }}, so it can't be deleted. Close it instead, and members will see
        your&nbsp;reason.
      </template>
      <template v-else>
        <span class="font-medium text-ink">"{{ opportunity.title }}"</span> is
        deleted for good. Nobody has applied yet. This can't be&nbsp;undone.
      </template>
    </UiConfirmDeleteModal>
  </template>

  <div v-else class="flex flex-1 flex-col gap-8 pb-8">
    <div class="flex min-w-0 items-start gap-3 pt-2 sm:pt-0">
      <UTooltip text="Back">
        <UButton
          icon="i-lucide-chevron-left"
          color="primary"
          class="mt-1 mr-1 flex size-7! items-center justify-center bg-ink/5 text-ink hover:bg-ink/10 sm:mr-2"
          aria-label="Back"
          @click="goBackToPrevious"
        />
      </UTooltip>
      <div
        class="mt-1 max-w-3xl min-w-0 text-xl leading-[1.2] text-balance sm:text-2xl"
      >
        <h1 class="inline font-normal tracking-widest text-ink uppercase">
          {{ opportunity.title }}
        </h1>
        <span
          class="relative -top-0.5 ml-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1.25 align-middle text-[0.625rem] leading-none font-medium tracking-wider uppercase"
          :class="
            !opportunity.closedReason
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-ink/5 text-subtle'
          "
        >
          <span class="size-1.5 rounded-full bg-current" />
          {{ statusLabel }}
        </span>
      </div>
    </div>

    <div
      class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_28rem]"
    >
      <OpportunityView
        :opportunity="opportunity"
        :community-name="currentOrg?.name ?? ''"
        :time-zone="timeZone"
      />

      <div class="flex flex-col gap-4 lg:sticky lg:top-6">
        <OpportunityMyApplication
          v-if="myApplication"
          :application="myApplication"
          :fields="opportunity.fields"
          :time-zone="timeZone"
          :can-add-to-calendar="isCalendarEnabled"
          :adding-to-calendar="isAddingToCalendar"
          @edit="isApplyOpen = true"
          @open-file="openOwnFile"
          @add-to-calendar="addToCalendar()"
        />

        <section v-else class="flex flex-col gap-4 rounded-lg bg-surface p-6">
          <template v-if="opportunity.applyBlockedReason === 'closed'">
            <h2
              class="text-xl font-medium tracking-[0.125rem] text-ink uppercase"
            >
              This One Has Closed
            </h2>
            <p class="text-sm leading-relaxed text-subtle">
              {{ opportunityClosedExplanation(opportunity) }} New opportunities
              are shared all the time, so keep an&nbsp;eye&nbsp;out.
            </p>
            <UButton
              label="Explore More Opportunities"
              leading-icon="i-lucide-compass"
              color="neutral"
              class="h-10 w-fit cursor-pointer rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
              @click="goBack"
            />
          </template>
          <template v-else-if="opportunity.applyBlockedReason === 'no_card'">
            <h2
              class="text-xl font-medium tracking-[0.125rem] text-ink uppercase"
            >
              One Quick Step First
            </h2>
            <p class="text-sm leading-relaxed text-subtle">
              You apply with your community card. Set yours up and you’re ready
              to&nbsp;go.
            </p>
            <UButton
              label="Set Up My Card"
              color="neutral"
              :to="`${ROUTES.PLATFORM.ROOT}/${organizationSlug}/cards`"
              class="h-10 w-fit cursor-pointer rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            />
          </template>
          <template v-else>
            <h2
              class="text-xl font-medium tracking-[0.125rem] text-ink uppercase"
            >
              This Could Be Yours
            </h2>
            <p class="text-sm leading-relaxed text-subtle">
              Apply with your community card and a few quick answers. You’ll see
              every step right here, and we’ll email you as things&nbsp;move.
            </p>
            <UButton
              label="Grab This Opportunity"
              leading-icon="i-lucide-zap"
              color="neutral"
              class="h-12 cursor-pointer justify-center rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
              @click="openApply"
            />
          </template>
        </section>

        <OpportunityPersonCard
          v-if="opportunity.postedBy"
          :person="opportunity.postedBy"
          caption="Posted by"
        />
      </div>
    </div>

    <OpportunityApplySlideover
      v-model:open="isApplyOpen"
      :opportunity="opportunity"
      :application="myApplication"
    />
  </div>
</template>
