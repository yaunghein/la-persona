<script setup lang="ts">
/** One-field modal for naming a new form or QR code, or renaming one. */
const props = withDefaults(
  defineProps<{
    title: string;
    label: string;
    placeholder?: string;
    initialValue?: string;
    confirmLabel: string;
    maxLength: number;
    pending?: boolean;
  }>(),
  { placeholder: '', initialValue: '', pending: false }
);

const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ confirm: [value: string] }>();

const value = ref('');
watch(open, (isOpen) => {
  if (isOpen) value.value = props.initialValue;
});

const trimmed = computed(() => value.value.trim());

function close() {
  open.value = false;
}

function confirm() {
  if (!trimmed.value || props.pending) return;
  emit('confirm', trimmed.value);
}
</script>

<template>
  <UModal
    v-model:open="open"
    :dismissible="!pending"
    :title="title"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'pt-4',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <form class="flex flex-col gap-3" @submit.prevent="confirm">
        <label for="form-name-input" class="text-sm font-medium text-ink">
          {{ label }}
        </label>
        <UInput
          id="form-name-input"
          v-model="value"
          :placeholder="placeholder"
          :maxlength="maxLength"
          autofocus
          class="w-full"
          :ui="{
            base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
          }"
        />
      </form>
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
        color="neutral"
        class="h-10 cursor-pointer rounded-full bg-ink px-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        :loading="pending"
        :disabled="!trimmed"
        @click="confirm"
      />
    </template>
  </UModal>
</template>
