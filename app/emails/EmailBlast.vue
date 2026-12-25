<script setup lang="ts">
import { computed } from 'vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, ink, textStyle } from './components/email-styles';

const props = withDefaults(
  defineProps<{
    preview?: string;
    bodyHtml?: string;
  }>(),
  {
    preview: 'A short update from LA PERSONA',
    bodyHtml:
      '<p>Hi Aung,</p><p>Before the new year begins, here is a short update on <strong>LA PERSONA</strong>.</p><ul><li>New card designs</li><li>Faster contact exchange</li></ul><p>See it on your <a href="#">dashboard</a>.</p><p>The LA PERSONA Team</p>',
  }
);

const TAG_STYLES: Record<string, string> = {
  p: bodyStyle,
  ul: `margin: 20px 0 0; padding-left: 24px; ${textStyle}`,
  ol: `margin: 20px 0 0; padding-left: 24px; ${textStyle}`,
  li: `margin: 0 0 4px; ${textStyle}`,
  a: `${ink}; text-decoration: underline`,
};

const html = computed(() =>
  props.bodyHtml.replace(
    /<(p|ul|ol|li|a)(?=[\s>])/g,
    (_, tag: string) => `<${tag} style="${TAG_STYLES[tag]}"`
  )
);
</script>

<template>
  <EmailLayout :preview="preview">
    <div v-html="html" />
  </EmailLayout>
</template>
