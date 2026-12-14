<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import { format } from 'date-fns';
import type {
  FormField,
  FormFileAnswerSummary,
  FormSubmissionRow,
} from '~~/shared/contracts/form';
import { formAnswerPreview } from '~/features/form/utils/form-answers';

const props = defineProps<{
  fields: FormField[];
  rows: FormSubmissionRow[];
  total: number;
  pageSize: number;
  loading?: boolean;
  showDeletedFields: boolean;
}>();

const page = defineModel<number>('page', { default: 1 });

const emit = defineEmits<{
  'open-file': [submissionId: string, fieldId: string];
  open: [row: FormSubmissionRow];
  delete: [row: FormSubmissionRow];
}>();

const { siblingCount, showEdges } = usePaginationWindow();
const shownFields = computed(() =>
  props.fields.filter((field) => props.showDeletedFields || !field.hiddenAt)
);

const columns = computed<TableColumn<FormSubmissionRow>[]>(() => [
  { id: 'submittedAt', header: 'SUBMITTED' },
  { id: 'source', header: 'QR' },
  ...shownFields.value.map((field) => ({
    id: `field-${field.id}`,
    header: field.hiddenAt
      ? `${field.label.toUpperCase()} (DELETED)`
      : field.label.toUpperCase(),
    meta: {
      class: {
        th: field.hiddenAt ? 'text-subtle' : '',
        td: 'min-w-48 max-w-80',
      },
    },
  })),
  {
    id: 'actions',
    header: '',
    meta: { class: { th: STICKY_ACTIONS_CELL, td: STICKY_ACTIONS_CELL } },
  },
]);

function fileAnswer(row: FormSubmissionRow, field: FormField) {
  const answer = row.answers[field.id];
  return field.type === 'file' && answer
    ? (answer as FormFileAnswerSummary)
    : null;
}
</script>

<template>
  <div
    v-if="!loading && !total"
    class="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center"
  >
    <UIcon name="i-lucide-inbox" class="size-8 text-muted" />
    <h2 class="text-base font-medium uppercase tracking-widest text-ink">
      No responses yet
    </h2>
    <p class="max-w-[18rem] text-sm text-muted">
      Share a QR to start collecting&nbsp;leads.
    </p>
  </div>

  <div v-else class="flex flex-col">
    <p class="text-sm text-subtle">
      {{ total }} {{ total === 1 ? 'response' : 'responses' }}
    </p>

    <div class="shrink-0 pt-2 pb-6">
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
        empty="No responses yet. Share a QR to start collecting leads."
        class="hide-scrollbar w-full"
        @select="(_event, row) => emit('open', row.original)"
      >
        <template #submittedAt-cell="{ row }">
          <span class="whitespace-nowrap text-ink">
            {{
              format(new Date(row.original.submittedAt), 'd MMM yyyy, h:mm a')
            }}
          </span>
        </template>
        <template #source-cell="{ row }">
          <span class="whitespace-nowrap text-subtle">
            {{ row.original.sourceName }}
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
          <span
            v-else
            class="block max-w-60 truncate"
            :class="field.hiddenAt ? 'text-subtle' : 'text-ink'"
          >
            {{
              formAnswerPreview(field, row.original.answers[field.id]) || '—'
            }}
          </span>
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu
            :items="[
              {
                label: 'View Answers',
                icon: 'i-lucide-eye',
                onSelect: () => emit('open', row.original),
              },
              {
                label: 'Delete',
                icon: 'i-lucide-trash-2',
                color: 'error',
                onSelect: () => emit('delete', row.original),
              },
            ]"
            :content="{ align: 'end' }"
          >
            <UButton
              icon="i-mdi-dots-vertical"
              color="neutral"
              aria-label="Actions for this response"
              :ui="{ leadingIcon: 'size-5' }"
              class="flex size-9 cursor-pointer items-center justify-center rounded-full bg-transparent p-0 text-ink hover:bg-ink/10"
            />
          </UDropdownMenu>
        </template>
      </UTable>
    </div>

    <div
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
