<script setup lang="ts">
import type { FormStats } from '~~/shared/contracts/form';

const props = defineProps<{
  choice: FormStats['choices'][number];
  /** What one answer is called: "response", "answer", "registration". */
  unit: string;
}>();

const leadingOption = computed(() => {
  const peak = Math.max(
    0,
    ...props.choice.options.map((option) => option.count)
  );
  return peak
    ? props.choice.options.find((option) => option.count === peak)
    : null;
});
</script>

<template>
  <section class="flex flex-col gap-5 rounded-lg bg-surface p-6">
    <div class="space-y-1">
      <h3 class="text-base font-medium text-ink">{{ choice.label }}</h3>
      <p class="text-sm text-subtle">
        <template v-if="leadingOption">
          Most picked: {{ leadingOption.label }} •
        </template>
        {{ choice.answered }}
        {{ choice.answered === 1 ? unit : `${unit}s` }}
        <template v-if="choice.type === 'checkboxes'">
          • people could pick more than&nbsp;one
        </template>
      </p>
    </div>
    <ul class="flex flex-col gap-2">
      <li
        v-for="option in choice.options"
        :key="option.id"
        class="relative flex h-10 items-center justify-between gap-4 overflow-hidden rounded-md bg-ink/3 px-3 text-sm"
      >
        <div
          class="absolute inset-y-0 left-0 rounded-md motion-safe:transition-[width] motion-safe:duration-500"
          :class="option.id === leadingOption?.id ? 'bg-ink/25' : 'bg-ink/8'"
          :style="{ width: `${percent(option.count, choice.answered)}%` }"
        />
        <span
          :lang="textLang(option.label)"
          class="relative min-w-0 truncate text-ink"
        >
          {{ option.label }}
        </span>
        <span class="relative shrink-0 tabular-nums text-subtle">
          <span class="font-medium text-ink">
            {{ percent(option.count, choice.answered) }}%
          </span>
          • {{ option.count }}
        </span>
      </li>
    </ul>
  </section>
</template>
