<script setup lang="ts">
defineProps<{
  recipientSummary: string;
  subject: string;
  sending: boolean;
}>();

const emit = defineEmits<{ confirm: [] }>();
const open = defineModel<boolean>('open', { default: false });

function close() {
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Send email blast"
    :ui="{
      content: 'sm:max-w-md rounded-lg bg-surface',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'px-5 py-4 sm:px-6 sm:py-5',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <p class="text-sm leading-normal text-ink">
          Send to <strong>{{ recipientSummary }}</strong
          >?
        </p>
        <p class="rounded-[4px] bg-raised px-3 py-2.5 text-sm text-ink">
          {{ subject }}
        </p>
        <p class="text-sm leading-normal text-subtle">
          Each person gets their own email with the variables filled in. You
          can't undo this once it&nbsp;starts.
        </p>
        <div class="flex justify-end gap-2 pt-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            class="h-10 cursor-pointer rounded-full px-5 text-sm text-ink hover:bg-raised"
            @click="close"
          />
          <UButton
            label="Send"
            leading-icon="i-lucide-send"
            color="neutral"
            :loading="sending"
            class="h-10 cursor-pointer rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="emit('confirm')"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
