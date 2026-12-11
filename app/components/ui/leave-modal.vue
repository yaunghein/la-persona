<script setup lang="ts">
// Opened through useOverlay by useLeaveGuard; `close` resolves with whether to leave.
const emit = defineEmits<{ close: [leave: boolean] }>();
</script>

<template>
  <UModal
    :close="false"
    title="Leave without saving?"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
    @update:open="(open) => !open && emit('close', false)"
  >
    <template #body>
      <p class="text-sm leading-relaxed text-soft">
        You have changes that aren't saved yet. If you leave now, they'll
        be&nbsp;lost.
      </p>
    </template>
    <template #footer>
      <UButton
        label="Keep Editing"
        color="neutral"
        variant="ghost"
        class="h-10 rounded-full px-5 text-sm"
        @click="emit('close', false)"
      />
      <UButton
        label="Leave"
        color="error"
        class="h-10 rounded-full px-6 text-sm font-medium"
        @click="emit('close', true)"
      />
    </template>
  </UModal>
</template>
