<script setup lang="ts">
// Declines one pending registration; the person gets the reason by email.
const props = defineProps<{
  attendeeName: string;
  pending?: boolean;
}>();

const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ confirm: [reason: string] }>();

const reason = ref('');
watch(open, (isOpen) => {
  if (isOpen) reason.value = '';
});

function confirm() {
  if (props.pending || !reason.value.trim()) return;
  emit('confirm', reason.value.trim());
}
</script>

<template>
  <UModal
    v-model:open="open"
    :dismissible="!pending"
    title="Decline registration"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <p class="text-sm text-subtle">
          <span class="font-medium text-ink">{{ attendeeName }}</span> gets an
          email with your reason. They stay a community member and can ask to
          join&nbsp;again.
        </p>
        <label for="decline-reason-input" class="text-sm font-medium text-ink">
          Reason they'll see
        </label>
        <UTextarea
          id="decline-reason-input"
          v-model="reason"
          :rows="3"
          :maxlength="500"
          autoresize
          placeholder="e.g. This session is for members who work in branding. We'd love to see you at the next one."
          class="w-full"
          :ui="{
            base: 'rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
          }"
        />
      </div>
    </template>
    <template #footer>
      <UButton
        label="Cancel"
        color="neutral"
        variant="ghost"
        class="h-10 rounded-full px-5 text-sm"
        :disabled="pending"
        @click="
          () => {
            open = false;
          }
        "
      />
      <UButton
        label="Decline"
        color="error"
        class="h-10 cursor-pointer rounded-full px-6 text-sm font-medium"
        :loading="pending"
        :disabled="!reason.trim()"
        @click="confirm"
      />
    </template>
  </UModal>
</template>
