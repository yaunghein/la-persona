<script setup lang="ts">
import { LABEL_BRAND_COLORS } from '~~/shared/constants/label';
import type { BackgroundTheme } from '~~/shared/utils/constants';

/** Tint and mode of public event and form pages; null means "Default" (the level above decides). */
const color = defineModel<string | null>('color', { required: true });
const mode = defineModel<BackgroundTheme | null>('mode', { required: true });

defineProps<{ defaultHint: string }>();

const MODE_TABS = [
  { label: 'Default', value: 'default' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

const isCustom = computed(
  () =>
    !!color.value &&
    !(LABEL_BRAND_COLORS as readonly string[]).includes(color.value)
);
const previewModes = computed<BackgroundTheme[]>(() =>
  mode.value ? [mode.value] : ['light', 'dark']
);

function pickCustom(value: string | undefined) {
  if (value) color.value = value.toLowerCase();
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2" role="radiogroup">
      <button
        type="button"
        role="radio"
        :aria-checked="color === null"
        aria-label="Default color"
        class="flex size-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-line-heavy text-subtle ring-offset-2 ring-offset-surface"
        :class="color === null && 'ring-2 ring-ink'"
        @click="color = null"
      >
        <UIcon name="i-lucide-ban" class="size-4" />
      </button>
      <button
        v-for="swatch in LABEL_BRAND_COLORS"
        :key="swatch"
        type="button"
        role="radio"
        :aria-checked="color === swatch"
        :aria-label="`Color ${swatch}`"
        class="size-7 cursor-pointer rounded-full ring-offset-2 ring-offset-surface"
        :class="color === swatch && 'ring-2 ring-ink'"
        :style="{ backgroundColor: swatch }"
        @click="color = swatch"
      />
      <UPopover
        :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
        :ui="{ content: 'border border-line bg-surface p-3' }"
      >
        <button
          type="button"
          role="radio"
          :aria-checked="isCustom"
          aria-label="Custom color"
          class="flex size-7 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-surface"
          :class="isCustom && 'ring-2 ring-ink'"
          :style="{
            background: isCustom
              ? color!
              : 'conic-gradient(#e07a5f, #e0b84f, #6fae8a, #4fa3b5, #6f8fd8, #a77dc2, #d4687f, #e07a5f)',
          }"
        >
          <UIcon name="i-lucide-pipette" class="size-4 text-white" />
        </button>
        <template #content>
          <UColorPicker
            :model-value="color ?? '#c8a97e'"
            size="sm"
            @update:model-value="pickCustom"
          />
        </template>
      </UPopover>
    </div>

    <UTabs
      :model-value="mode ?? 'default'"
      :items="MODE_TABS"
      :content="false"
      color="neutral"
      variant="pill"
      :ui="{
        root: 'items-start',
        list: 'w-full max-w-xs rounded-lg bg-raised/60 p-1',
        indicator: 'bg-raised',
        trigger:
          'flex-1 rounded-sm px-4 py-2 data-[state=active]:text-ink data-[state=inactive]:text-subtle',
      }"
      @update:model-value="
        mode = $event === 'default' ? null : ($event as BackgroundTheme)
      "
    />

    <div class="flex gap-3">
      <div
        v-for="previewMode in previewModes"
        :key="previewMode"
        class="flex w-36 flex-col gap-1.5"
      >
        <!-- Same tokens the public page gets, so the tile shows the real colors. -->
        <div
          :class="previewMode"
          :style="
            color || previewMode === 'light'
              ? pageThemeTokens(color ?? PAGE_THEME_NEUTRAL, previewMode)
              : undefined
          "
          aria-hidden="true"
          class="flex flex-col gap-2 rounded-xl border border-line bg-canvas p-2"
        >
          <div class="aspect-[1.75/1] rounded bg-raised" />
          <div class="h-2 w-3/4 rounded-full bg-ink" />
          <div class="h-1.5 w-1/2 rounded-full bg-subtle" />
          <div class="mt-1 h-4 rounded-full bg-ink" />
        </div>
        <p
          v-if="previewModes.length > 1"
          class="text-xs text-subtle capitalize"
        >
          {{ previewMode }}
        </p>
      </div>
    </div>

    <p class="max-w-lg text-sm text-subtle">{{ defaultHint }}</p>
  </div>
</template>
