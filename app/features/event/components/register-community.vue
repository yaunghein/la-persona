<script setup lang="ts">
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';

defineProps<{
  organizerName: string;
  logoUrl: string | null;
  sending: boolean;
}>();

const emit = defineEmits<{
  send: [];
  back: [];
}>();

const reducedMotion = usePreferredReducedMotion();

const SLIDES = [
  { src: '/carousel/checkin.webp', alt: 'Quick check-in' },
  { src: '/carousel/exchange.webp', alt: 'Seamless contact exchange' },
  { src: '/carousel/events.webp', alt: 'Discover more events' },
];
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="hide-scrollbar min-h-0 flex-1 overflow-y-auto">
      <div
        class="mx-auto flex w-full max-w-120 flex-col gap-6 px-6 pt-13 pb-4 sm:max-w-md"
      >
        <UAvatar
          width="184"
          height="184"
          :src="resolveObjectStorageUrl(logoUrl) || undefined"
          :alt="organizerName"
          icon="i-lucide-users"
          :ui="{
            root: 'size-23 bg-white',
            icon: 'size-10 text-subtle',
          }"
        />
        <div class="flex flex-col gap-4">
          <h1
            class="text-xl font-medium leading-tight tracking-[0.125rem] uppercase text-ink"
          >
            Be part of <span class="font-bold">{{ organizerName }}</span>
            community
          </h1>
          <p class="text-sm leading-normal text-subtle">
            Register as a participant so you can enjoy the full event experience
            and stay&nbsp;connected.
          </p>
        </div>
        <div class="flex flex-col gap-3">
          <p class="text-sm font-medium text-ink">As a participant, you can:</p>
          <UCarousel
            v-slot="{ item }"
            loop
            dots
            :autoplay="
              reducedMotion === 'reduce'
                ? false
                : { delay: 3000, stopOnInteraction: false }
            "
            :items="SLIDES"
            :ui="{
              // The frame clips and rounds, so slides pass under one rounded edge.
              viewport: 'isolate overflow-hidden rounded-2xl',
              container: 'ms-0',
              item: 'basis-full ps-0',
              dots: 'mt-4 flex items-center justify-center gap-2',
              dot: 'size-1.5 rounded-full bg-ink/30 data-[state=active]:bg-ink',
            }"
          >
            <img
              :src="item.src"
              :alt="item.alt"
              width="684"
              height="624"
              class="aspect-[1/0.912] w-full object-cover"
            />
          </UCarousel>
        </div>
        <slot />
      </div>
    </div>

    <div class="shrink-0 border-t border-line px-6 py-4 sm:px-8 lg:px-16">
      <div
        class="mx-auto flex w-full max-w-120 flex-col items-center gap-4 sm:max-w-md"
      >
        <UButton
          color="neutral"
          block
          :disabled="sending"
          class="h-13 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90 disabled:bg-ink"
          @click="emit('send')"
        >
          <!-- The spinner hangs off the label's left, so the label never moves. -->
          <span class="relative">
            <UIcon
              v-if="sending"
              name="i-lucide-loader-circle"
              class="absolute top-1/2 right-full mr-2 size-4 -translate-y-1/2 animate-spin"
            />
            Send Verification Email
          </span>
        </UButton>
        <button
          type="button"
          class="cursor-pointer text-sm font-medium text-ink underline underline-offset-4 hover:text-ink/80"
          @click="emit('back')"
        >
          Back
        </button>
      </div>
    </div>
  </div>
</template>
