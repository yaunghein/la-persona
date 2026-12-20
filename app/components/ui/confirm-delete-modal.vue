<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string;
    pending?: boolean;
    confirmLabel?: string;
    /** `neutral` for a confirm that destroys nothing, like Duplicate. */
    confirmColor?: 'error' | 'neutral';
    /** When set, the confirm button stays disabled until this text is typed. */
    confirmText?: string;
  }>(),
  { pending: false, confirmLabel: 'Delete', confirmColor: 'error' }
);

const open = defineModel<boolean>('open', { required: true });
defineEmits<{ confirm: [] }>();

const typed = ref('');
watch(open, () => {
  typed.value = '';
});
const isConfirmed = computed(
  () =>
    !props.confirmText ||
    typed.value.trim().toLowerCase() === props.confirmText.trim().toLowerCase()
);

function close() {
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :close="false"
    :dismissible="!pending"
    :title="title"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <div class="text-sm leading-relaxed text-soft">
          <slot />
        </div>
        <UFormField
          v-if="confirmText"
          :label="`Type “${confirmText}” to confirm`"
          :ui="{ label: 'text-sm text-ink' }"
        >
          <UInput
            v-model="typed"
            class="w-full"
            autocomplete="off"
            :disabled="pending"
          />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Cancel"
        color="neutral"
        variant="ghost"
        class="h-10 text-sm rounded-full px-5"
        :disabled="pending"
        @click="close"
      />
      <UButton
        :label="confirmLabel"
        :color="confirmColor"
        class="h-10 text-sm rounded-full px-6 font-medium"
        :class="
          confirmColor === 'neutral' &&
          'bg-ink text-ink-inverse hover:bg-ink/90'
        "
        :disabled="!isConfirmed"
        :loading="pending"
        @click="$emit('confirm')"
      />
    </template>
  </UModal>
</template>
