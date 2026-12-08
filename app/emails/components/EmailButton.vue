<script setup lang="ts">
import { computed, inject } from 'vue';
import { BUTTON_COLOR_KEY, DEFAULT_BUTTON_COLOR } from './email-styles';

const props = withDefaults(
  defineProps<{
    href: string;
    inline?: boolean;
    light?: boolean;
    /** Outlined, for the second button beside a primary one. */
    secondary?: boolean;
    /** Half width in EmailButtonPair: smaller text, no margin of its own. */
    compact?: boolean;
    /** Ends the email box: the box's own padding is the only space below. */
    last?: boolean;
  }>(),
  {
    inline: false,
    light: false,
    secondary: false,
    compact: false,
    last: false,
  }
);

const fill = inject(BUTTON_COLOR_KEY, DEFAULT_BUTTON_COLOR);

/** Dark text on light brand colors (YIQ brightness), white otherwise. */
function readableTextColor(hex: string) {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#121212' : '#ffffff';
}

const colors = computed(() =>
  props.secondary
    ? // The brand color outlines it; a light one is unreadable as text on white.
      `background: #ffffff; color: ${readableTextColor(fill) === '#ffffff' ? fill : '#121212'}; border: 1px solid ${fill}`
    : props.light
      ? 'background: #ffffff; color: #121212'
      : `background: ${fill}; color: ${readableTextColor(fill)}`
);
</script>

<template>
  <EContainer v-if="inline" style="margin: 24px 0 0; text-align: center">
    <EButton
      :href="href"
      target="_blank"
      :style="`display: inline-block; ${colors}; padding: 13px 24px; border-radius: 999px; font-size: 14px; font-weight: 700; text-decoration: none`"
    >
      <slot />
    </EButton>
  </EContainer>
  <!-- A secondary button's border sits inside the primary's size: 1px less padding. -->
  <EButton
    v-else-if="compact"
    :href="href"
    target="_blank"
    :style="`display: block; ${colors}; padding: ${secondary ? '13px 7px' : '14px 8px'}; border-radius: 999px; text-align: center; font-size: 12px; font-weight: 700; text-transform: uppercase; white-space: nowrap; text-decoration: none`"
  >
    <slot />
  </EButton>
  <EButton
    v-else
    :href="href"
    target="_blank"
    :style="`display: block; margin: ${last ? '24px 0 0' : '24px 0'}; ${colors}; padding: 16px 24px; border-radius: 999px; text-align: center; font-size: 14px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; text-decoration: none`"
  >
    <slot />
  </EButton>
</template>
