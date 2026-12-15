<script setup lang="ts">
import { ROUTES } from '~~/shared/utils/routes';

defineProps<{
  name: string;
  slug: string;
  logoUrl: string | null;
  isMember: boolean;
}>();
</script>

<template>
  <section
    class="flex w-full flex-col items-center gap-5 rounded-lg bg-raised/60 px-6 py-8 text-center"
  >
    <UAvatar
      width="128"
      height="128"
      :src="logoUrl || undefined"
      :alt="name"
      icon="i-lucide-users"
      :ui="{ root: 'size-16 bg-raised', icon: 'size-7 text-subtle' }"
    />
    <div class="flex flex-col gap-2">
      <p
        class="text-base font-medium leading-[1.35] tracking-[0.125rem] uppercase text-ink"
      >
        {{ isMember ? name : `Join ${name}` }}
      </p>
      <p class="text-sm leading-normal text-subtle">
        Meet the community, see upcoming events and connect with members through
        your own digital business&nbsp;card.
      </p>
    </div>
    <UButton
      :label="isMember ? 'View Community' : 'Join Community'"
      trailing-icon="i-lucide-arrow-right"
      color="neutral"
      :to="ROUTES.COMMUNITY.PUBLIC(slug)"
      class="h-11 cursor-pointer rounded-full bg-ink pr-5 pl-6 text-sm font-medium text-ink-inverse hover:bg-ink/90"
    />
  </section>
</template>
