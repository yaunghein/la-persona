<script setup lang="ts">
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';

const route = useRoute();
const toast = useToast();
const joinToken = computed(() => String(route.params.joinToken || ''));

const { data: link, isLoading, error } = useEventJoinLinkQuery(joinToken);
const { mutate: join, isPending: isJoining } = useJoinEventMutation();
usePageTheme(() => link.value?.theme);

usePageSeo({
  title: () => link.value?.event.title || 'Join event',
  noindex: true,
});

// Meeting links often fail inside LinkedIn or Messenger.
useInAppBrowserPreview(() =>
  link.value
    ? {
        heading: 'Join This Event in Your Browser',
        item: {
          imageUrl: resolveObjectStorageUrl(link.value.event.coverUrl) || null,
          title: link.value.event.title,
        },
      }
    : null
);

function joinMeeting() {
  join(joinToken.value, {
    onSuccess: ({ meetingUrl }) => window.location.assign(meetingUrl),
    onError: (joinError) =>
      toast.add({
        title: 'Could not join',
        description: apiErrorMessage(joinError),
        color: 'error',
      }),
  });
}
</script>

<template>
  <ClientOnly>
    <div
      v-if="isLoading"
      class="flex h-dvh items-center justify-center bg-surface"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-6 animate-spin text-subtle"
      />
    </div>
    <div
      v-else-if="error || !link"
      class="flex h-dvh flex-col items-center justify-center gap-2.5 bg-surface px-6 text-center"
    >
      <UIcon name="i-lucide-calendar-x" class="size-23 text-subtle" />
      <p class="max-w-82 text-sm leading-normal text-ink">
        {{ apiErrorMessage(error, 'This join link is not valid.') }}
      </p>
    </div>
    <EventJoinScreen
      v-else
      :link="link"
      :joining="isJoining"
      @join="joinMeeting"
    />
  </ClientOnly>
</template>
