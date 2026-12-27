<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import { format } from 'date-fns';
import type { AuditEventSummary } from '~~/shared/contracts/audit';

defineProps<{
  rows: AuditEventSummary[];
  total: number;
  pageSize: number;
  loading?: boolean;
}>();

const page = defineModel<number>('page', { default: 1 });

const { siblingCount, showEdges } = usePaginationWindow();

const columns: TableColumn<AuditEventSummary>[] = [
  { id: 'createdAt', header: 'WHEN' },
  { id: 'actor', header: 'WHO' },
  { id: 'action', header: 'WHAT' },
  { id: 'target', header: 'ON' },
];
</script>

<template>
  <div
    v-if="!loading && !total"
    class="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center"
  >
    <UIcon name="i-lucide-scroll-text" class="size-8 text-muted" />
    <h2 class="text-base font-medium uppercase tracking-widest text-ink">
      Nothing recorded yet
    </h2>
    <p class="max-w-[18rem] text-sm text-muted">
      Exports, deletions and changes to people and settings show up&nbsp;here.
    </p>
  </div>

  <div v-else class="flex flex-col">
    <p class="text-sm text-subtle">
      {{ total }} {{ total === 1 ? 'entry' : 'entries' }}
    </p>

    <div class="shrink-0 pt-2 pb-6">
      <UTable
        data-ph-mask-rows
        :data="rows"
        :columns="columns"
        :loading="loading"
        :ui="{
          th: 'px-4 py-4 border-b border-raised text-xs font-medium tracking-wide uppercase text-ink whitespace-nowrap',
          td: 'px-4 py-4 border-b border-raised text-sm align-middle',
          tr: 'bg-transparent',
        }"
        class="hide-scrollbar w-full"
      >
        <template #createdAt-cell="{ row }">
          <span class="whitespace-nowrap text-ink">
            {{ format(new Date(row.original.createdAt), 'd MMM yyyy, h:mm a') }}
          </span>
        </template>
        <template #actor-cell="{ row }">
          <span class="flex flex-col">
            <span class="text-ink">{{ row.original.actorEmail }}</span>
            <span
              v-if="row.original.isPlatformStaff"
              class="text-xs text-subtle"
            >
              LA PERSONA staff
            </span>
          </span>
        </template>
        <template #action-cell="{ row }">
          <span class="whitespace-nowrap text-ink">
            {{ auditActionLabel(row.original.action) }}
          </span>
        </template>
        <template #target-cell="{ row }">
          <span class="block max-w-60 truncate text-subtle">
            {{ row.original.targetLabel || '—' }}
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
