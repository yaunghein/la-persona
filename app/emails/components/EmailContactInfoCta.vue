<script setup lang="ts">
import EmailButton from './EmailButton.vue';
import { bodyStyle, sectionTitleStyle } from './email-styles';

defineProps<{ href: string }>();
</script>

<template>
  <EText :style="sectionTitleStyle">
    Keep Your Contact Info&nbsp;<strong>Updated</strong>
  </EText>
  <EText :style="`${bodyStyle}; margin-top: 4px`">
    Make sure your contact information is up to date so other participants can
    easily reach you after the&nbsp;event.
  </EText>
  <EmailButton :href="href">Update Your Contact Info</EmailButton>
</template>
