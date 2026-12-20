<script setup lang="ts">
definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const {
  data: account,
  isLoading,
  isError,
  error,
  refetch,
} = useOwnAccountQuery();
const { mutate: deleteAccount, isPending: isDeleting } =
  useDeleteOwnAccountMutation();

function retry() {
  refetch();
}

function deleteOwnAccount(confirmEmail: string) {
  deleteAccount(confirmEmail, {
    onSuccess: () => {
      clearFormDrafts();
      // A full reload drops the cached session and user data.
      reloadNuxtApp({ path: '/' });
    },
    onError: (error) => {
      const isStale = apiErrorCode(error) === 'session_not_fresh';
      toast.add({
        title: 'Could not delete your account',
        description: isStale
          ? 'For your safety, sign in again, then delete your account within a day.'
          : apiErrorMessage(error),
        color: 'error',
        ...(isStale && {
          actions: [{ label: 'Sign in again', onClick: () => signOut() }],
        }),
      });
    },
  });
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-8">
    <h1
      class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
    >
      Account
    </h1>
    <div v-if="isLoading" class="flex flex-col gap-6">
      <USkeleton class="h-24 w-full rounded-lg" />
      <USkeleton class="h-48 w-full rounded-lg" />
    </div>
    <div v-else-if="isError" class="flex flex-col items-start gap-4">
      <p class="text-sm text-subtle">
        {{ apiErrorMessage(error, 'Could not load your account.') }}
      </p>
      <UButton
        label="Try again"
        color="neutral"
        class="h-10 rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="retry"
      />
    </div>
    <template v-else-if="account">
      <section class="flex flex-col gap-1 rounded-lg bg-surface p-6 sm:p-8">
        <p class="text-base font-medium text-ink">{{ account.name }}</p>
        <p class="text-sm text-subtle">{{ account.email }}</p>
      </section>
      <AuthDeleteAccountSection
        :account="account"
        :pending="isDeleting"
        @delete="deleteOwnAccount"
      />
    </template>
  </div>
</template>
