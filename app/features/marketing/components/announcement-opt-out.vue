<script setup lang="ts">
import type { AnnouncementOptOut } from '~~/shared/contracts/marketing';

defineProps<{
  optOut: AnnouncementOptOut;
  pending: boolean;
}>();

const emit = defineEmits<{
  set: [optedOut: boolean];
}>();
</script>

<template>
  <div class="flex flex-col items-center gap-6 text-center">
    <template v-if="optOut.isOptedOut">
      <h1 class="text-xl font-normal tracking-widest text-ink uppercase">
        You're unsubscribed
      </h1>
      <p class="text-sm text-subtle">
        LA PERSONA won't send news and announcements to
        {{ optOut.email }} anymore. Emails about your account, cards and events
        still&nbsp;arrive.
      </p>
      <UButton
        label="Turn back on"
        color="neutral"
        variant="outline"
        :loading="pending"
        class="h-11 justify-center rounded-full px-6 text-sm font-medium"
        @click="emit('set', false)"
      />
    </template>
    <template v-else>
      <h1 class="text-xl font-normal tracking-widest text-ink uppercase">
        Unsubscribe
      </h1>
      <p class="text-sm text-subtle">
        Stop LA PERSONA news and announcements to {{ optOut.email }}? Emails
        about your account, cards and events still&nbsp;arrive.
      </p>
      <UButton
        label="Unsubscribe"
        color="neutral"
        :loading="pending"
        class="h-11 justify-center rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="emit('set', true)"
      />
    </template>
  </div>
</template>
