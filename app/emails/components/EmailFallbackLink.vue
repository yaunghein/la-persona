<script setup lang="ts">
import { noteStyle } from './email-styles';

defineProps<{ href: string }>();
</script>

<template>
  <EText :style="noteStyle">
    If the button doesn't work, paste this link into your&nbsp;browser:
  </EText>
  <EText :style="`${noteStyle}; margin-top: 4px; word-break: break-all`">
    {{ href }}
  </EText>
</template>
