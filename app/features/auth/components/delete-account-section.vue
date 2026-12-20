<script setup lang="ts">
import type { OwnAccount } from '~~/shared/contracts/account';

defineProps<{ account: OwnAccount; pending: boolean }>();
const emit = defineEmits<{ delete: [confirmEmail: string] }>();

const isConfirmOpen = ref(false);

function openConfirm() {
  isConfirmOpen.value = true;
}
</script>

<template>
  <section
    class="flex flex-col gap-4 rounded-lg border border-error/30 bg-surface p-6 sm:p-8"
  >
    <div class="flex flex-col gap-1">
      <h2 class="text-base font-medium text-ink">Delete account</h2>
      <p class="max-w-lg text-sm text-subtle">
        This removes your account and can't be&nbsp;undone.
      </p>
    </div>

    <ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-soft">
      <li v-if="account.deletion.personalCardCount">
        Your personal cards ({{ account.deletion.personalCardCount }}) and the
        contacts they&nbsp;collected.
      </li>
      <li v-for="org in account.deletion.organizations" :key="org.name">
        You leave {{ org.name }}. Your card there stops&nbsp;working.
      </li>
      <li>
        Payment records stay for accounting, without your name or
        receipt&nbsp;images.
      </li>
    </ul>

    <p
      v-if="account.deletion.blocker"
      class="rounded-md bg-error/10 p-3 text-sm text-ink"
    >
      {{ account.deletion.blocker.message }}
    </p>

    <div>
      <UButton
        label="Delete Account"
        color="error"
        class="h-10 rounded-full px-5 text-sm font-medium"
        :disabled="!!account.deletion.blocker"
        @click="openConfirm"
      />
    </div>

    <UiConfirmDeleteModal
      v-model:open="isConfirmOpen"
      title="Delete your account?"
      confirm-label="Delete Account"
      :confirm-text="account.email"
      :pending="pending"
      @confirm="emit('delete', account.email)"
    >
      You will be signed out, and your account can't be&nbsp;restored.
    </UiConfirmDeleteModal>
  </section>
</template>
