<script setup lang="ts">
const route = useRoute();
const token = computed(() => String(route.params.token || ''));
const toast = useToast();

const { data, isLoading, isError } = useEmailOptOutQuery(token);
const { mutate: setOptOut, isPending } = useSetEmailOptOutMutation(token);

function save(optedOut: boolean) {
  setOptOut(optedOut, {
    onError: (error) =>
      toast.add({
        title: 'Could not save',
        description: apiErrorMessage(error),
        color: 'error',
      }),
  });
}

useHead({ meta: [{ name: 'robots', content: 'noindex' }] });
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center px-4 py-16">
    <div class="w-full max-w-md">
      <USkeleton v-if="isLoading" class="mx-auto h-40 w-full rounded-lg" />
      <p v-else-if="isError" class="text-center text-sm text-subtle">
        This unsubscribe link isn't&nbsp;valid.
        <!-- Email preferences is hidden for now.
        Manage your emails from
        <NuxtLink :to="ROUTES.PLATFORM.EMAIL_PREFERENCES" class="underline">
          Email&nbsp;preferences</NuxtLink
        >. -->
      </p>
      <OpportunityEmailOptOut
        v-else-if="data"
        :opt-out="data"
        :pending="isPending"
        @set="save"
      />
    </div>
  </main>
</template>
