<script setup lang="ts">
defineProps<{
  /** 0–100. */
  value: number;
  label: string;
  submitting?: boolean;
}>();
</script>

<template>
  <div class="flex w-full items-center gap-3">
    <div
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(value)"
      :aria-valuetext="label"
      class="relative h-2.5 flex-1 overflow-hidden rounded-full bg-raised ring-1 ring-ink/5 ring-inset"
    >
      <div
        class="absolute inset-y-0 left-0 overflow-hidden rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-in"
        :style="{ width: `${value}%` }"
      >
        <span
          v-if="submitting"
          class="shimmer absolute inset-0 motion-reduce:hidden"
        />
      </div>
    </div>
    <span class="shrink-0 text-sm text-subtle tabular-nums">{{ label }}</span>
  </div>
</template>

<style scoped>
.shimmer {
  background: linear-gradient(
    90deg,
    transparent 0%,
    color-mix(in oklab, var(--color-ink-inverse) 35%, transparent) 50%,
    transparent 100%
  );
  animation: shimmer 1.2s linear infinite;
}

@keyframes shimmer {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}
</style>
