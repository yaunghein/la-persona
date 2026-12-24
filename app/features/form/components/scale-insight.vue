<script setup lang="ts">
import type { FormScaleStats } from '~~/shared/contracts/form';

const props = defineProps<{ scale: FormScaleStats }>();

const peak = computed(() => Math.max(0, ...props.scale.counts));
</script>

<template>
  <section class="flex flex-col gap-5 rounded-lg bg-surface p-6">
    <div class="space-y-1">
      <h3 class="text-base font-medium text-ink">{{ scale.label }}</h3>
      <p class="text-sm text-subtle">
        <template v-if="scale.average !== null">
          Average: {{ scale.average }} of {{ scale.max }} •
        </template>
        {{ scale.answered }} answered
      </p>
    </div>
    <div class="flex h-40 items-end gap-1.5">
      <div
        v-for="(count, index) in scale.counts"
        :key="index"
        class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
      >
        <span class="text-xs tabular-nums text-subtle">{{ count }}</span>
        <div
          class="w-full rounded-t-sm motion-safe:transition-[height] motion-safe:duration-500"
          :class="count && count === peak ? 'bg-ink/40' : 'bg-ink/12'"
          :style="{ height: `${percent(count, peak)}%`, minHeight: '0.125rem' }"
        />
        <span class="text-sm font-medium tabular-nums text-ink">
          {{ scale.min + index }}
        </span>
      </div>
    </div>
    <div
      v-if="scale.minLabel || scale.maxLabel"
      class="-mt-2 flex justify-between gap-4 text-xs text-subtle"
    >
      <span :lang="textLang(scale.minLabel)">{{ scale.minLabel }}</span>
      <span :lang="textLang(scale.maxLabel)" class="text-right">
        {{ scale.maxLabel }}
      </span>
    </div>
  </section>
</template>
