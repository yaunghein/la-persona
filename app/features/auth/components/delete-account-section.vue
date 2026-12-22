<script setup lang="ts">
import type { OwnAccount } from '~~/shared/contracts/account';

const props = defineProps<{ account: OwnAccount; pending: boolean }>();
const emit = defineEmits<{ delete: [confirmEmail: string] }>();

const isConfirmOpen = ref(false);

function openConfirm() {
  isConfirmOpen.value = true;
}

const cardCount = computed(() => props.account.deletion.personalCardCount);
const organizationNames = computed(() =>
  props.account.deletion.organizations.map((org) => org.name).join(', ')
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
      class="flex flex-col gap-4 rounded-lg border border-error/25 bg-error/2.5 p-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="space-y-1">
        <p class="text-sm font-medium text-ink">Delete account</p>
        <p class="text-sm text-subtle">
          Your account, personal cards and their contacts go for good. This
          can't be&nbsp;undone.
        </p>
        <p v-if="account.deletion.blocker" class="pt-1 text-sm text-error">
          {{ account.deletion.blocker.message }}
        </p>
      </div>
      <UButton
        label="Delete Account"
        leading-icon="i-lucide-trash-2"
        color="error"
        :disabled="!!account.deletion.blocker"
        class="h-10 w-fit shrink-0 cursor-pointer rounded-full pr-6 pl-5 text-sm font-medium"
        @click="openConfirm"
      />
    </section>

    <UiConfirmDeleteModal
      v-model:open="isConfirmOpen"
      title="Delete your account?"
      confirm-label="Delete Account"
      :confirm-text="account.email"
      :pending="pending"
      @confirm="emit('delete', account.email)"
    >
      <p>
        You'll be signed out.
        <template v-if="cardCount">
          Your {{ cardCount }} personal
          {{ cardCount === 1 ? 'card' : 'cards' }} and their contacts are
          deleted.
        </template>
        <template v-if="organizationNames">
          You leave {{ organizationNames }}, and your cards there stop working.
        </template>
        Payment records stay for accounting, without your name or
        receipt&nbsp;images.
      </p>
    </UiConfirmDeleteModal>
  </div>
</template>
