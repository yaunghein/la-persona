<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import { format } from 'date-fns';
import {
  formatFormAnswer,
  type FormField,
  type FormFileAnswer,
  type FormSubmissionRow,
} from '~~/shared/contracts/form';

const props = defineProps<{
  fields: FormField[];
  rows: FormSubmissionRow[];
  total: number;
  pageSize: number;
  loading?: boolean;
  sourceOptions: { label: string; value: string }[];
}>();

const sourceId = defineModel<string>('sourceId', { default: '' });
const page = defineModel<number>('page', { default: 1 });

const emit = defineEmits<{
  export: [];
  'open-file': [submissionId: string, fieldId: string];
}>();

const { siblingCount, showEdges } = usePaginationWindow();
const showDeletedFields = ref(false);

const ALL_SOURCES = '__all__';
const selectedSource = computed({
  get: () => sourceId.value || ALL_SOURCES,
  set: (value: string) => {
    sourceId.value = value === ALL_SOURCES ? '' : value;
  },
});
const filterItems = computed(() => [
  { label: 'All QR codes', value: ALL_SOURCES },
  ...props.sourceOptions,
]);

const hasDeletedFields = computed(() =>
  props.fields.some((field) => field.hiddenAt)
);
const shownFields = computed(() =>
  props.fields.filter((field) => showDeletedFields.value || !field.hiddenAt)
);

const columns = computed<TableColumn<FormSubmissionRow>[]>(() => [
  { id: 'submittedAt', header: 'SUBMITTED' },
  { id: 'source', header: 'QR CODE' },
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
]);

function toggleDeletedFields() {
  showDeletedFields.value = !showDeletedFields.value;
}

function fileAnswer(row: FormSubmissionRow, field: FormField) {
  const answer = row.answers[field.id];
  return answer && typeof answer === 'object' && !Array.isArray(answer)
    ? (answer as FormFileAnswer)
    : null;
}
</script>

<template>
  <div class="flex flex-col">
    <div
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p class="text-sm text-subtle">
        {{ total }} {{ total === 1 ? 'response' : 'responses' }}
      </p>
      <div class="flex items-center gap-2">
        <USelect
          v-model="selectedSource"
          :items="filterItems"
          value-key="value"
          leading-icon="i-lucide-qr-code"
          aria-label="Filter by QR code"
          class="min-w-0 flex-1 sm:w-60 sm:flex-none"
          :ui="filterSelectUi"
        />
        <UTooltip
          v-if="hasDeletedFields"
          text="Show answers to deleted questions"
        >
          <UButton
            icon="i-lucide-eye"
            label="Deleted"
            color="neutral"
            class="h-9 shrink-0 cursor-pointer gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink hover:bg-ink/15"
            :ui="{ leadingIcon: 'size-4' }"
            :class="showDeletedFields ? 'bg-ink/15' : 'bg-ink/5'"
            :aria-pressed="showDeletedFields"
            aria-label="Show deleted fields"
            @click="toggleDeletedFields"
          />
        </UTooltip>
        <UTooltip text="Export responses as CSV">
          <UButton
            icon="i-lucide-download"
            color="neutral"
            class="flex h-9 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
            :ui="{ leadingIcon: 'size-4' }"
            aria-label="Export responses as CSV"
            @click="emit('export')"
          />
        </UTooltip>
      </div>
    </div>

    <div
      class="hide-scrollbar shrink-0 overflow-x-auto overflow-y-hidden pt-2 pb-6"
    >
      <UTable
        :data="rows"
        :columns="columns"
        :loading="loading"
        :ui="{
          th: 'px-4 py-4 border-b border-raised text-xs font-medium tracking-wide uppercase text-ink whitespace-nowrap',
          td: 'px-4 py-4 border-b border-raised text-sm align-top',
          tr: 'bg-transparent',
          empty: 'py-16 text-center text-sm text-muted',
        }"
        empty="No responses yet. Share a QR code to start collecting leads."
        class="w-full"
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
            @click="emit('open-file', row.original.id, field.id)"
          >
            <UIcon name="i-lucide-paperclip" class="size-3.5 shrink-0" />
            <span class="truncate">{{
              fileAnswer(row.original, field)!.name
            }}</span>
          </button>
          <span
            v-else
            class="line-clamp-3 whitespace-pre-line"
            :class="field.hiddenAt ? 'text-subtle' : 'text-ink'"
          >
            {{ formatFormAnswer(field, row.original.answers[field.id]) || '—' }}
          </span>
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
