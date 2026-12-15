<script setup lang="ts">
import type { DropdownMenuItem, TabsItem, TableColumn } from '@nuxt/ui';
import { format } from 'date-fns';
import {
  visibleFormFields,
  type FormField,
  type FormFileAnswerSummary,
} from '~~/shared/contracts/form';
import { formAnswerPreview } from '~/features/form/utils/form-answers';
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type OpportunityApplicationRow,
} from '~~/shared/contracts/opportunity';

const props = defineProps<{
  fields: FormField[];
  rows: OpportunityApplicationRow[];
  total: number;
  statusCounts: Record<ApplicationStatus, number> | null;
  pageSize: number;
  loading?: boolean;
}>();

const page = defineModel<number>('page', { default: 1 });
const status = defineModel<ApplicationStatus | ''>('status', { default: '' });

const emit = defineEmits<{
  open: [row: OpportunityApplicationRow];
  'open-file': [applicationId: string, fieldId: string];
}>();

const { siblingCount, showEdges } = usePaginationWindow();
const shownFields = computed(() => visibleFormFields(props.fields));
const allCount = computed(() =>
  props.statusCounts
    ? Object.values(props.statusCounts).reduce((sum, value) => sum + value, 0)
    : 0
);

const statusTabs = computed<TabsItem[]>(() => [
  { label: `All (${allCount.value})`, value: '' },
  ...APPLICATION_STATUSES.map((value) => ({
    label: `${APPLICATION_STATUS_LABELS[value]} (${props.statusCounts?.[value] ?? 0})`,
    value,
  })),
]);

const selectedStatus = computed({
  get: () => status.value,
  set: (value: string | number) => {
    status.value = value as ApplicationStatus | '';
    page.value = 1;
  },
});

const columns = computed<TableColumn<OpportunityApplicationRow>[]>(() => [
  { id: 'applicant', header: 'APPLICANT' },
  { id: 'status', header: 'STATUS' },
  { id: 'submittedAt', header: 'APPLIED' },
  ...shownFields.value.map((field) => ({
    id: `field-${field.id}`,
    header: field.label.toUpperCase(),
    meta: { class: { td: 'min-w-48 max-w-80' } },
  })),
  {
    id: 'actions',
    header: '',
    meta: { class: { th: STICKY_ACTIONS_CELL, td: STICKY_ACTIONS_CELL } },
  },
]);

function rowActions(row: OpportunityApplicationRow): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'View Application',
        icon: 'i-lucide-eye',
        onSelect: () => emit('open', row),
      },
    ],
  ];
}

// Shown when a status tab has nobody in it.
const STATUS_EMPTY_STATES: Record<
  ApplicationStatus,
  { icon: string; title: string; description: string }
> = {
  applied: {
    icon: 'i-lucide-mail',
    title: 'You’re all caught up',
    description: 'New applications wait here until you open\u00a0them.',
  },
  in_review: {
    icon: 'i-lucide-eye',
    title: 'Nothing in review right now',
    description: 'Applications you’ve opened but not moved yet show\u00a0here.',
  },
  shortlisted: {
    icon: 'i-lucide-star',
    title: 'No one shortlisted yet',
    description:
      'Shortlist the applicants you’d like to get to know\u00a0better.',
  },
  interview: {
    icon: 'i-lucide-calendar-clock',
    title: 'No interviews yet',
    description:
      'Invite applicants to interview from their application, using Move\u00a0to.',
  },
  selected: {
    icon: 'i-lucide-circle-check',
    title: 'No one selected yet',
    description: 'The people you choose for this opportunity show\u00a0here.',
  },
  not_selected: {
    icon: 'i-lucide-circle-x',
    title: 'Everyone’s still in the running',
    description: 'Applicants you don’t move forward with show\u00a0here.',
  },
};

const statusEmptyState = computed(() =>
  status.value && !props.loading && !props.rows.length
    ? STATUS_EMPTY_STATES[status.value]
    : null
);

function fileAnswer(row: OpportunityApplicationRow, field: FormField) {
  const answer = row.answers[field.id];
  return field.type === 'file' && answer
    ? (answer as FormFileAnswerSummary)
    : null;
}
</script>

<template>
  <div
    v-if="!loading && !allCount"
    class="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center"
  >
    <div
      class="mb-2 flex size-16 items-center justify-center rounded-full bg-raised"
    >
      <UIcon name="i-lucide-inbox" class="size-7 text-ink" />
    </div>
    <h2 class="text-base font-medium tracking-widest text-ink uppercase">
      Applications will land here
    </h2>
    <p class="max-w-md text-sm leading-relaxed text-muted">
      Tell your members about this opportunity to welcome the first&nbsp;ones.
    </p>
  </div>

  <div v-else class="flex flex-col gap-4">
    <UTabs
      v-model="selectedStatus"
      :items="statusTabs"
      :content="false"
      color="neutral"
      variant="pill"
      :ui="{
        root: 'items-start w-fit max-w-full',
        list: 'bg-surface w-fit max-w-full rounded-lg p-1 overflow-x-auto',
        indicator: 'bg-raised',
        trigger:
          'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0 shrink-0',
      }"
    />

    <div
      v-if="statusEmptyState"
      class="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center"
    >
      <div
        class="mb-2 flex size-16 items-center justify-center rounded-full bg-raised"
      >
        <UIcon :name="statusEmptyState.icon" class="size-7 text-ink" />
      </div>
      <h2 class="text-base font-medium tracking-widest text-ink uppercase">
        {{ statusEmptyState.title }}
      </h2>
      <p class="max-w-md text-sm leading-relaxed text-muted">
        {{ statusEmptyState.description }}
      </p>
    </div>

    <div v-else class="shrink-0 pb-6">
      <UTable
        :data="rows"
        :columns="columns"
        :loading="loading"
        :ui="{
          th: 'px-4 py-4 border-b border-raised text-xs font-medium tracking-wide uppercase text-ink whitespace-nowrap',
          td: 'px-4 py-4 border-b border-raised text-sm align-middle',
          tr: 'bg-transparent data-[selectable=true]:cursor-pointer data-[selectable=true]:hover:bg-ink/3',
          empty: 'py-16 text-center text-sm text-muted',
        }"
        empty="No applications with this status."
        class="hide-scrollbar w-full"
        @select="(_event, row) => emit('open', row.original)"
      >
        <template #applicant-cell="{ row }">
          <div class="flex min-w-52 items-center gap-3">
            <UAvatar
              width="36"
              height="36"
              :src="row.original.applicant.avatarUrl || undefined"
              :alt="row.original.applicant.name"
              icon="i-lucide-user"
              :ui="{
                root: 'size-9 shrink-0 bg-raised',
                icon: 'size-4 text-subtle',
              }"
            />
            <span class="min-w-0">
              <span class="block truncate font-medium text-ink">
                {{ row.original.applicant.name }}
              </span>
              <span class="block truncate text-xs text-subtle">
                {{
                  [
                    row.original.applicant.position,
                    row.original.applicant.company,
                  ]
                    .filter(Boolean)
                    .join(' • ') || row.original.applicant.email
                }}
              </span>
            </span>
          </div>
        </template>
        <template #status-cell="{ row }">
          <span
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider whitespace-nowrap uppercase"
            :class="
              isHopefulStatus(row.original.status)
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-ink/5 text-subtle'
            "
          >
            <span class="size-1.5 rounded-full bg-current" />
            {{ APPLICATION_STATUS_LABELS[row.original.status] }}
          </span>
        </template>
        <template #submittedAt-cell="{ row }">
          <span class="whitespace-nowrap text-ink">
            {{ format(new Date(row.original.submittedAt), 'd MMM yyyy') }}
          </span>
        </template>
        <template
          v-for="field in shownFields"
          :key="field.id"
          #[`field-${field.id}-cell`]="{ row }"
        >
          <button
            v-if="fileAnswer(row.original, field)"
            type="button"
            class="inline-flex max-w-60 cursor-pointer items-center gap-1.5 rounded-full bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/15"
            @click.stop="emit('open-file', row.original.id, field.id)"
          >
            <UIcon name="i-lucide-paperclip" class="size-3.5 shrink-0" />
            <span class="truncate">{{
              fileAnswer(row.original, field)!.name
            }}</span>
          </button>
          <span v-else class="line-clamp-3 whitespace-pre-line text-ink">
            {{
              formAnswerPreview(field, row.original.answers[field.id]) || '—'
            }}
          </span>
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu
            :items="rowActions(row.original)"
            :content="{ align: 'end' }"
          >
            <UButton
              icon="i-mdi-dots-vertical"
              color="neutral"
              :aria-label="`Actions for ${row.original.applicant.name}`"
              :ui="{ leadingIcon: 'size-5' }"
              class="flex size-9 cursor-pointer items-center justify-center rounded-full bg-transparent p-0 text-ink hover:bg-ink/10"
              @click.stop
            />
          </UDropdownMenu>
        </template>
      </UTable>
    </div>

    <div
      v-if="!statusEmptyState"
      class="mt-auto flex w-full min-w-0 items-center justify-center pb-10 sm:justify-end"
    >
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="pageSize"
        :sibling-count="siblingCount"
        :show-edges="showEdges"
        show-controls
        color="neutral"
        variant="outline"
      />
    </div>
  </div>
</template>
