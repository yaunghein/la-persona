<script setup lang="ts">
defineProps<{
  eyebrow: string;
  title: string;
  lead: string;
  lastUpdated: string;
}>();
</script>

<template>
  <div class="max-w-3xl">
    <p class="text-xs uppercase tracking-[0.15rem] text-subtle">
      {{ eyebrow }}
    </p>
    <h1
      class="mt-3 text-3xl font-light uppercase leading-tight tracking-[0.15rem] sm:text-[2.5rem]"
    >
      {{ title }}
    </h1>
    <p class="mt-4 text-sm leading-7 text-soft sm:text-base">{{ lead }}</p>
    <p class="mt-4 text-xs uppercase tracking-[0.1rem] text-subtle">
      Last updated {{ lastUpdated }}
    </p>
  </div>
</template>
