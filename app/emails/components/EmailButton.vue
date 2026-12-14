<script setup lang="ts">
import { computed, inject } from 'vue';
import { BUTTON_COLOR_KEY, DEFAULT_BUTTON_COLOR } from './email-styles';

defineProps<{ href: string }>();

const fill = inject(BUTTON_COLOR_KEY, DEFAULT_BUTTON_COLOR);

/** Dark text on light brand colors (YIQ brightness), white otherwise. */
function readableTextColor(hex: string) {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#121212' : '#ffffff';
}

const colors = computed(
  () => `background: ${fill}; color: ${readableTextColor(fill)}`
);
</script>

<template>
  <EContainer style="margin: 20px 0 0">
    <EButton
      :href="href"
      target="_blank"
      :style="`display: inline-block; ${colors}; padding: 12px 24px; border-radius: 40px; font-size: 14px; line-height: 16px; font-weight: 700; text-decoration: none`"
    >
      <slot />
    </EButton>
  </EContainer>
</template>
