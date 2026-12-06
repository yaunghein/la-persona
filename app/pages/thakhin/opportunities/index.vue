<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui';
import { format } from 'date-fns';
import { ADMIN_TABLE_UI } from '~/features/admin/utils/admin-table';
import { ADMIN_PAGE_CLASS } from '~/features/admin/utils/admin-ui';
import type { AdminOpportunityRow } from '~~/shared/contracts/opportunity';

definePageMeta({
  layout: 'thakhin',
});

const PAGE_SIZE = 50;
const page = ref(1);
const { data, isLoading } = useAdminOpportunitiesQuery(page, PAGE_SIZE);

const columns: TableColumn<AdminOpportunityRow>[] = [
  { accessorKey: 'title', header: 'Opportunity' },
  { id: 'community', header: 'Community' },
  { id: 'status', header: 'Status' },
  { accessorKey: 'applications', header: 'Applications' },
  { id: 'createdAt', header: 'Posted' },
];
</script>

<template>
  <div :class="ADMIN_PAGE_CLASS">
    <AdminPageHeader
      title="Opportunities"
      description-class="max-w-115"
      description="Every community's opportunities, newest first. Read only; organizers manage their&nbsp;own."
    />

    <AdminTableFrame
      v-model:page="page"
      :total="data?.total ?? 0"
      :items-per-page="PAGE_SIZE"
      :loading="isLoading"
    >
      <UTable
        :data="data?.items ?? []"
        :columns="columns"
        :ui="{ ...ADMIN_TABLE_UI, base: 'w-full min-w-3xl' }"
        empty="No opportunities yet."
        class="w-full"
      >
        <template #title-cell="{ row }">
          <span class="font-medium text-ink">{{ row.original.title }}</span>
        </template>
        <template #community-cell="{ row }">
          <span class="text-ink">{{ row.original.organization.name }}</span>
        </template>
        <template #status-cell="{ row }">
          <AdminStatusPill
            :label="opportunityStatusLabel(row.original.closedReason)"
            :tone="row.original.closedReason ? 'neutral' : 'success'"
          />
        </template>
        <template #applications-cell="{ row }">
          <span class="text-ink tabular-nums">{{
            row.original.applications
          }}</span>
        </template>
        <template #createdAt-cell="{ row }">
          {{ format(new Date(row.original.createdAt), 'd MMM yyyy') }}
        </template>
      </UTable>
    </AdminTableFrame>
  </div>
</template>
