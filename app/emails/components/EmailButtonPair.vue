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
</script>

<template>
  <!-- Two half-width buttons, primary on the right; labels stay short enough for a 360px phone. -->
  <ERow :style="`margin: ${last ? '24px 0 0' : '24px 0'}`">
    <EColumn style="width: 50%; padding: 0 4px 0 0; vertical-align: top">
      <EmailButton compact secondary :href="secondaryHref">
        <slot name="secondary" />
      </EmailButton>
    </EColumn>
    <EColumn style="width: 50%; padding: 0 0 0 4px; vertical-align: top">
      <EmailButton compact :href="primaryHref">
        <slot name="primary" />
      </EmailButton>
    </EColumn>
  </ERow>
</template>
