<script setup lang="ts">
const props = defineProps<{
  name: string;
  isCompany: boolean;
  pending: boolean;
}>();
const emit = defineEmits<{ delete: [confirmName: string] }>();

const isConfirmOpen = ref(false);

function openConfirm() {
  isConfirmOpen.value = true;
}
const kind = computed(() => (props.isCompany ? 'company' : 'community'));
const label = computed(() =>
  props.isCompany ? 'Delete Company' : 'Delete Community'
);
</script>

<template>
  <div class="flex flex-col gap-3">
    <h2
      class="px-1 text-base font-medium tracking-[0.125rem] uppercase text-error"
    >
      Danger Zone
    </h2>
    <section
      class="flex flex-col gap-4 rounded-lg border border-error/25 bg-error/2.5 p-6 sm:flex-row sm:p-8 sm:items-center sm:justify-between"
    >
      <div class="space-y-1">
        <p class="text-sm font-medium text-ink">Delete {{ kind }}</p>
        <p class="text-sm text-subtle">
          Delete {{ name }} with its cards, contacts, events, forms and files.
          Members keep their accounts. This can't be&nbsp;undone.
        </p>
      </div>
      <UButton
        :label="label"
        leading-icon="i-lucide-trash-2"
        color="error"
        class="h-10 w-fit shrink-0 cursor-pointer rounded-full pr-6 pl-5 text-sm font-medium"
        @click="openConfirm"
      />
    </section>

    <UiConfirmDeleteModal
      v-model:open="isConfirmOpen"
      :title="`Delete ${name}?`"
      :confirm-label="label"
      :confirm-text="name"
      :pending="pending"
      @confirm="emit('delete', name)"
    >
      Every card in the {{ kind }}, the contacts they collected, its events,
      forms, responses and uploaded files are deleted right away. Payment
      records stay for accounting, without the {{ kind }} or
      receipt&nbsp;images.
    </UiConfirmDeleteModal>
  </div>
</template>
