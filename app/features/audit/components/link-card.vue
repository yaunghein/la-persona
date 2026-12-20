<script setup lang="ts">
defineProps<{ to: string }>();
</script>

<template>
  <section
    class="flex flex-col items-start justify-between gap-4 rounded-lg bg-surface p-6 sm:flex-row sm:items-center sm:p-8"
  >
    <div class="flex flex-col gap-1">
      <h2 class="text-base font-medium text-ink">Audit log</h2>
      <p class="max-w-lg text-sm text-subtle">
        See who exported, changed or deleted your data, including LA
        PERSONA&nbsp;staff.
      </p>
    </div>
    <UButton
      label="View Log"
      :to="to"
      color="neutral"
      class="h-10 shrink-0 rounded-full bg-raised px-5 text-sm font-medium text-ink hover:bg-line"
    />
  </section>
</template>
