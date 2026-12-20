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
</script>

<template>
  <section
    class="flex flex-col gap-4 rounded-lg border border-error/30 bg-surface p-6 sm:p-8"
  >
    <div class="flex flex-col gap-1">
      <h2 class="text-base font-medium text-ink">Delete {{ kind }}</h2>
      <p class="max-w-lg text-sm text-subtle">
        Deletes {{ name }} for everyone. Members keep their accounts and
        personal&nbsp;cards.
      </p>
    </div>

    <ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-soft">
      <li>
        Every card in the {{ kind }}, and the contacts they&nbsp;collected.
      </li>
      <li>
        Everything else it owns, such as events, forms and their&nbsp;responses.
      </li>
      <li>All uploaded images and&nbsp;files.</li>
      <li>
        Payment records stay for accounting, without the {{ kind }} or
        receipt&nbsp;images.
      </li>
    </ul>

    <div>
      <UButton
        :label="isCompany ? 'Delete Company' : 'Delete Community'"
        color="error"
        class="h-10 rounded-full px-5 text-sm font-medium"
        @click="openConfirm"
      />
    </div>

    <UiConfirmDeleteModal
      v-model:open="isConfirmOpen"
      :title="`Delete ${name}?`"
      :confirm-label="isCompany ? 'Delete Company' : 'Delete Community'"
      :confirm-text="name"
      :pending="pending"
      @confirm="emit('delete', name)"
    >
      This can't be undone. Everything listed above is deleted right&nbsp;away.
    </UiConfirmDeleteModal>
  </section>
</template>
