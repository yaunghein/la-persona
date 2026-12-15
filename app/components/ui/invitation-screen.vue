<script setup lang="ts">
const props = defineProps<{
  pending?: boolean;
  errorTitle?: string;
  errorMessage?: string;
  retryLabel?: string;
  coverSrc?: string;
  coverAspectClass?: string;
  hideCover?: boolean;
  logoSrc?: string;
  organizationName?: string;
  meta?: string[];
  notice?: string;
  noticeColor?: 'warning' | 'error' | 'neutral' | 'success';
  actionLabel?: string;
  actionLoading?: boolean;
  actionDisabled?: boolean;
}>();

const emit = defineEmits<{
  action: [];
  retry: [];
}>();
</script>

<template>
  <div class="flex min-h-dvh items-center justify-center bg-surface px-6 py-10">
    <div class="flex w-full max-w-120 flex-col gap-8">
      <div v-if="pending" class="flex flex-col items-center gap-3 py-16">
        <UIcon
          name="i-lucide-loader-2"
          class="size-8 animate-spin text-primary"
        />
        <p class="text-sm text-subtle">Loading invitation...</p>
      </div>

      <div v-else-if="errorTitle" class="space-y-4 py-16 text-center">
        <h1 class="text-xl font-medium uppercase tracking-widest text-ink">
          {{ errorTitle }}
        </h1>
        <p v-if="errorMessage" class="text-sm text-subtle">
          {{ errorMessage }}
        </p>
        <UButton
          :label="retryLabel || 'Try again'"
          color="neutral"
          class="h-10 text-sm rounded-full bg-ink px-5 font-medium text-ink-inverse"
          @click="emit('retry')"
        />
      </div>

      <div
        v-else
        class="flex flex-col gap-10 pb-10 rounded-lg bg-raised"
        :class="{ 'pt-10': hideCover }"
      >
        <div
          v-if="!hideCover"
          class="flex w-full items-center justify-center overflow-hidden rounded-t-lg"
          :class="[
            props.coverAspectClass || 'aspect-[1/0.25]',
            coverSrc ? 'bg-raised' : 'bg-ink/5',
          ]"
        >
          <UiSkeletonImage
            v-if="coverSrc"
            :src="coverSrc"
            alt=""
            width="480"
            class="size-full object-cover"
          />
          <UIcon
            v-else
            name="i-lucide-image"
            class="size-6 text-subtle sm:size-8"
          />
        </div>

        <div class="flex flex-col items-center gap-6 px-6">
          <p class="text-base font-medium leading-5 text-ink">
            You’ve been invited to join
          </p>
          <div class="flex w-full flex-col items-center gap-4">
            <div
              class="flex size-18 items-center justify-center overflow-hidden rounded-full"
              :class="logoSrc ? 'bg-white' : 'bg-surface'"
            >
              <UiSkeletonImage
                v-if="logoSrc"
                :src="logoSrc"
                :alt="organizationName || ''"
                width="144"
                height="144"
                class="size-full object-cover"
              />
              <UIcon v-else name="i-lucide-users" class="size-7 text-subtle" />
            </div>
            <div class="flex flex-col items-center gap-2 text-center">
              <h1
                class="text-xl font-normal uppercase leading-5 tracking-widest text-ink"
              >
                {{ organizationName }}
              </h1>
              <p
                v-if="meta?.length"
                class="flex flex-wrap items-center justify-center gap-2 text-sm font-medium leading-5 text-subtle"
              >
                <template v-for="(item, index) in meta" :key="item">
                  <span
                    v-if="index > 0"
                    class="size-0.75 shrink-0 rounded-full bg-subtle"
                    aria-hidden="true"
                  />
                  <span>{{ item }}</span>
                </template>
              </p>
            </div>
          </div>
        </div>

        <div class="flex flex-col items-center gap-6 px-6">
          <UAlert
            v-if="notice"
            :color="'warning'"
            variant="soft"
            :title="notice"
            class="w-full text-center"
          />
          <slot name="support" />
          <UButton
            v-if="actionLabel"
            :label="actionLabel"
            color="neutral"
            :loading="actionLoading"
            :disabled="actionDisabled || actionLoading"
            class="h-10 w-auto min-w-56 justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="emit('action')"
          />
        </div>
      </div>

      <p
        class="w-full mx-auto max-w-80 text-center text-sm leading-normal text-subtle"
      >
        By creating a La Persona account, you agree to our
        <NuxtLink
          href="/privacy-policy"
          class="text-ink underline underline-offset-2"
        >
          E-sign Consent
        </NuxtLink>
        and
        <NuxtLink
          href="/privacy-policy"
          class="text-ink underline underline-offset-2"
        >
          User Agreement
        </NuxtLink>
        .
      </p>
    </div>
  </div>
</template>
