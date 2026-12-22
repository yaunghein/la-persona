<script setup lang="ts">
definePageMeta({
  layout: 'platform',
});

useSeoMeta({ ...getSeoTitle('Create New Contact - LA PERSONA') });

const route = useRoute();
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const { data: registeredEvents, isLoading: isRegisteredEventsLoading } =
  useRegisteredEventsQuery();

const goBack = useBackNavigation(() =>
  navigateTo(`/platform/${orgSlug.value}/contacts`)
);

async function goToContacts() {
  await navigateTo(`/platform/${orgSlug.value}/contacts?view=list&page=1`);
}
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
      <div class="mt-1 min-w-0">
        <h1
          class="text-xl leading-[1.2] font-normal tracking-widest text-ink uppercase sm:text-2xl"
        >
          Create New Contact
        </h1>
        <p class="mt-2 text-sm leading-5 text-muted">
          Manually add a new contact.
        </p>
      </div>
    </div>

    <UCard
      :ui="{
        root: 'rounded-[8px] bg-surface border border-transparent',
        body: 'p-5 sm:p-8',
      }"
    >
      <div class="mb-8 space-y-4">
        <h2 class="text-[20px] font-medium uppercase tracking-widest text-ink">
          New Contact
        </h2>
        <p class="text-sm text-subtle">
          This information will be shown in "the contacts".
        </p>
      </div>
      <ContactManualForm
        :organization-slug="orgSlug"
        layout="wide"
        :events="registeredEvents?.items ?? []"
        :events-loading="isRegisteredEventsLoading"
        @created="goToContacts"
      />
    </UCard>
  </div>
</template>
