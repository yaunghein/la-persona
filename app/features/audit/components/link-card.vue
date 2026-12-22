<script setup lang="ts">
defineProps<{ to: string }>();
</script>

<template>
  <section
    class="flex flex-col gap-4 rounded-lg bg-surface p-6 sm:flex-row sm:p-8 sm:items-center sm:justify-between"
  >
    <div class="space-y-1">
      <p class="text-sm font-medium text-ink">Audit log</p>
      <p class="text-sm text-subtle">
        Who exported, changed or deleted your data, LA&nbsp;PERSONA
        staff&nbsp;included.
      </p>
    </div>
    <UButton
      label="View Log"
      trailing-icon="i-lucide-arrow-right"
      :to="to"
      color="neutral"
      class="h-10 w-fit shrink-0 cursor-pointer rounded-full bg-raised pr-5 pl-6 text-sm font-medium text-ink hover:bg-line"
    />
  </section>
</template>
