<script setup lang="ts">
import type { CommunityEmailPreference } from '~~/shared/contracts/opportunity';

defineProps<{
  items: CommunityEmailPreference[];
  /** The community whose switch is saving. */
  pendingSlug: string | null;
}>();

const emit = defineEmits<{
  update: [organizationSlug: string, opportunityEmails: boolean];
}>();
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="space-y-1">
      <h1
        class="text-xl leading-tight font-normal tracking-widest text-ink uppercase sm:text-2xl"
      >
        Email preferences
      </h1>
      <p class="text-sm text-subtle">
        Your registrations, check-ins and application updates always arrive.
        Choose which communities can email you about new&nbsp;opportunities.
      </p>
    </div>

    <p v-if="!items.length" class="text-sm text-subtle">
      You're not in any communities&nbsp;yet.
    </p>
    <section
      v-for="item in items"
      v-else
      :key="item.organization.id"
      class="flex items-start justify-between gap-4 rounded-lg bg-surface p-6"
    >
      <div class="space-y-1">
        <p class="text-sm font-medium text-ink">{{ item.organization.name }}</p>
        <p class="text-sm text-subtle">
          New opportunities and reminders to&nbsp;apply.
        </p>
      </div>
      <USwitch
        :model-value="item.opportunityEmails"
        color="neutral"
        :loading="pendingSlug === item.organization.slug"
        :aria-label="`Opportunity emails from ${item.organization.name}`"
        @update:model-value="
          emit('update', item.organization.slug, Boolean($event))
        "
      />
    </section>
  </div>
</template>
