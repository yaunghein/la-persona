<script setup lang="ts">
definePageMeta({
  layout: 'platform',
});

const { organizationSlug } = useOrganizationSlug();
const page = ref(1);
const { data, isLoading, isError, error, refetch } = useAuditEventsQuery(
  organizationSlug,
  page
);

function retry() {
  refetch();
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <div class="flex flex-col gap-2">
      <UButton
        label="Settings"
        leading-icon="i-lucide-arrow-left"
        color="neutral"
        variant="link"
        :to="`/platform/${organizationSlug}/settings`"
        class="self-start p-0 text-sm text-subtle hover:text-ink"
      />
      <h1
        class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
      >
        Audit log
      </h1>
    </div>
    <div v-if="isError" class="flex flex-col items-start gap-4">
      <p class="text-sm text-subtle">
        {{ apiErrorMessage(error, 'Could not load the audit log.') }}
      </p>
      <UButton
        label="Try again"
        color="neutral"
        class="h-10 rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="retry"
      />
    </div>
    <AuditLog
      v-else
      v-model:page="page"
      :rows="data?.items ?? []"
      :total="data?.total ?? 0"
      :page-size="AUDIT_EVENTS_PAGE_SIZE"
      :loading="isLoading"
    />
  </div>
</template>
