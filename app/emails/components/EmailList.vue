<script setup lang="ts">
import { textStyle } from './email-styles';

defineProps<{ items: string[] }>();
</script>

<template>
  <ol :style="`margin: 4px 0 0; padding: 0 0 0 21px; ${textStyle}`">
    <li v-for="item in items" :key="item" style="margin: 0">{{ item }}</li>
  </ol>
</template>
