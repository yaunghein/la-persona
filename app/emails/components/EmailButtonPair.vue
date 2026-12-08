<script setup lang="ts">
import EmailButton from './EmailButton.vue';

withDefaults(
  defineProps<{
    primaryHref: string;
    secondaryHref: string;
    /** Ends the email box: the box's own padding is the only space below. */
    last?: boolean;
  }>(),
  { last: false }
);

// A border, not text-underline-offset, so the gap shows in every mail app.
const linkStyle =
  'color: #121212; text-decoration: none; border-bottom: 1px solid #121212; padding-bottom: 2px';
</script>

<template>
  <!-- The main action as a full button; the other as a quieter text link under it. -->
  <EmailButton :href="primaryHref" last>
    <slot name="primary" />
  </EmailButton>
  <EText
    :style="`margin: ${last ? '20px 0 0' : '20px 0 24px'}; font-size: 14px; line-height: 1.5; font-weight: 700; text-align: center`"
  >
    <a :href="secondaryHref" target="_blank" :style="linkStyle">
      <slot name="secondary" />
    </a>
  </EText>
</template>
