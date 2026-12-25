<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import { ADMIN_TABLE_UI } from '~/features/admin/utils/admin-table';
import { formatDateTime } from '~/features/admin/utils/admin-ui';
import {
  EMAIL_BLAST_AUDIENCE_LABELS,
  type EmailBlastSummary,
} from '~~/shared/contracts/marketing';

defineProps<{
  blasts: EmailBlastSummary[];
  loading: boolean;
}>();

const columns: TableColumn<EmailBlastSummary>[] = [
  { accessorKey: 'createdAt', header: 'SENT' },
  { accessorKey: 'subject', header: 'SUBJECT' },
  { accessorKey: 'audience', header: 'AUDIENCE' },
  { accessorKey: 'recipientCount', header: 'RECIPIENTS' },
  { accessorKey: 'failedCount', header: 'STATUS' },
  { accessorKey: 'sentBy', header: 'BY' },
];
</script>

<template>
  <div v-if="loading" class="flex flex-col gap-2">
    <USkeleton v-for="i in 4" :key="i" class="h-14 w-full rounded-md" />
  </div>
  <div v-else class="hide-scrollbar overflow-x-auto">
    <UTable
      :data="blasts"
      :columns="columns"
      :get-row-id="(row) => row.id"
      :ui="ADMIN_TABLE_UI"
      empty="No email blasts sent yet."
      class="w-full"
    >
      <template #createdAt-cell="{ row }">
        <span class="whitespace-nowrap">
          {{ formatDateTime(row.original.createdAt) }}
        </span>
      </template>
      <template #subject-cell="{ row }">
        <span class="line-clamp-2 max-w-md font-medium text-ink">
          {{ row.original.subject }}
        </span>
      </template>
      <template #audience-cell="{ row }">
        {{ EMAIL_BLAST_AUDIENCE_LABELS[row.original.audience] }}
      </template>
      <template #recipientCount-cell="{ row }">
        <span class="tabular-nums">{{ row.original.recipientCount }}</span>
        <span v-if="row.original.excludedCount" class="text-subtle">
          · {{ row.original.excludedCount }} excluded
        </span>
      </template>
      <template #failedCount-cell="{ row }">
        <AdminStatusPill
          v-if="row.original.failedCount === null"
          label="Sending"
          tone="info"
        />
        <AdminStatusPill
          v-else-if="row.original.failedCount > 0"
          :label="`${row.original.failedCount} failed`"
          tone="error"
        />
        <AdminStatusPill v-else label="Sent" tone="success" />
      </template>
      <template #sentBy-cell="{ row }">
        {{ row.original.sentBy?.name ?? '-' }}
      </template>
    </UTable>
  </div>
</template>
