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

const goBack = useBackNavigation(() =>
  navigateTo(`/platform/${organizationSlug.value}/settings`)
);
</script>

<template>
  <div class="flex flex-col gap-8">
    <div class="flex min-w-0 items-start gap-3">
      <UTooltip text="Back">
        <UButton
          icon="i-lucide-chevron-left"
          color="primary"
          class="mt-1 mr-1 flex size-7! items-center justify-center bg-ink/5 text-ink hover:bg-ink/10 sm:mr-2"
          aria-label="Back"
          @click="goBack"
        />
      </UTooltip>
      <h1
        class="mt-1 text-xl leading-[1.2] font-normal tracking-widest text-ink uppercase sm:text-2xl"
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
