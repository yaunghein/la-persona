<script setup lang="ts">
const reducedMotion = usePreferredReducedMotion();

const SLIDES = [
  { src: '/carousel/events_form.webp', alt: 'Discover more events' },
  {
    src: '/carousel/participants.webp',
    alt: 'Connect with other participants',
  },
  { src: '/carousel/opportunities.webp', alt: 'Explore opportunities' },
];
</script>

<template>
  <section class="flex w-full flex-col items-center gap-6 text-center">
    <p class="max-w-69 text-sm leading-normal text-subtle">
      We're working on new ways to help you connect with&nbsp;participants.
    </p>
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
        root: 'w-full',
        // The frame clips and rounds, so slides pass under one rounded edge.
        viewport: 'isolate overflow-hidden rounded-2xl',
        container: 'ms-0',
        item: 'basis-full ps-0',
        // Nuxt UI positions dots absolutely below the frame; keep them in flow so they take up space.
        dots: 'static mt-4 flex items-center justify-center gap-2',
        dot: 'size-1.5 rounded-full bg-ink/30 data-[state=active]:bg-ink',
      }"
    >
      <img
        :src="item.src"
        :alt="item.alt"
        width="684"
        height="568"
        class="aspect-[1/0.83] w-full object-cover"
      />
    </UCarousel>
  </section>
</template>
