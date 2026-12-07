<script setup lang="ts">
definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const { data, isLoading, isError, error, refetch } = useEmailPreferencesQuery();
const {
  mutate: updatePreference,
  variables,
  isPending,
} = useUpdateEmailPreferenceMutation();

const pendingSlug = computed(() =>
  isPending.value ? (variables.value?.organizationSlug ?? null) : null
);

function retry() {
  refetch();
}

function savePreference(organizationSlug: string, opportunityEmails: boolean) {
  updatePreference(
    { organizationSlug, opportunityEmails },
    {
      onError: (error) =>
        toast.add({
          title: 'Could not save',
          description: apiErrorMessage(error),
          color: 'error',
        }),
    }
  );
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl">
    <div v-if="isLoading" class="flex flex-col gap-6">
      <USkeleton class="h-8 w-64 rounded-md" />
      <USkeleton class="h-24 w-full rounded-lg" />
    </div>
    <div v-else-if="isError" class="flex flex-col items-start gap-4">
      <p class="text-sm text-subtle">
        {{ apiErrorMessage(error, 'Could not load email preferences.') }}
      </p>
      <UButton
        label="Try again"
        color="neutral"
        class="h-10 rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="retry"
      />
    </div>
    <OpportunityEmailPreferences
      v-else-if="data"
      :items="data"
      :pending-slug="pendingSlug"
      @update="savePreference"
    />
  </div>
</template>
