<script setup lang="ts">
import type { PublicCommunityPage } from '~~/shared/contracts/organization';
import { ROUTES } from '~~/shared/utils/routes';

const route = useRoute();
const slug = computed(() => String(route.params.slug || ''));

const { data: session } = await authClient.useSession(useFetch);
const { data: community, error } = await useFetch<PublicCommunityPage>(
  () => `/api/public/communities/${slug.value}`
);

if (!community.value) {
  throw createError({
    statusCode: error.value?.statusCode || 404,
    statusMessage: 'Page not found',
  });
}

usePageSeo({
  title: () => community.value?.name || 'Community',
  description: () =>
    truncateSeoText(
      community.value?.description || `${community.value?.name} on LA PERSONA.`
    ),
  image: () => communityCoverSrc(community.value?.coverImageUrl ?? ''),
  imageAlt: () => community.value?.name,
});

const {
  mutate: join,
  isPending: isJoining,
  isSuccess: isJoined,
} = useJoinCommunityBySlugMutation(slug);

const isMember = computed(
  () => !!session.value && !!community.value?.viewer.isMember
);

function joinCommunity() {
  if (!session.value) {
    rememberCommunityJoin(slug.value);
    return navigateTo({
      path: ROUTES.SIGN_IN,
      query: { redirectTo: ROUTES.COMMUNITY.PUBLIC(slug.value) },
    });
  }
  if (isMember.value) {
    return navigateTo(`${ROUTES.PLATFORM.ROOT}/${slug.value}`);
  }
  join(undefined, { onSuccess: (result) => navigateTo(result.redirectTo) });
}

onMounted(() => {
  if (session.value && takeCommunityJoin(slug.value)) joinCommunity();
});
</script>

<template>
  <div class="min-h-dvh bg-canvas px-6 py-6 sm:px-8 sm:py-10">
    <div class="mx-auto flex w-full max-w-120 flex-col gap-8 sm:max-w-md">
      <OrganizationAbout
        v-if="community"
        :data="community"
        variant="page"
        :action-label="isMember ? 'Open Community' : 'Join Community'"
        :action-loading="isJoining || isJoined"
        @action="joinCommunity"
      />
      <UiPoweredByLaPersona />
    </div>
  </div>
</template>
