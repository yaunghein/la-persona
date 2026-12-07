<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { noWidows, headingStyle } from './components/email-styles';

defineProps<{
  recipientName: string;
  bodyText: string;
  platformUrl: string;
}>();
</script>

<template>
  <EmailLayout preview="An update on your payment">
    <EHeading as="h4" :style="headingStyle"> PAYMENT UPDATE </EHeading>
    <EText style="margin: 12px 0 0">Hi&nbsp;{{ recipientName }},</EText>
    <EText style="margin: 8px 0 0; line-height: 1.5; white-space: pre-wrap">{{
      noWidows(bodyText)
    }}</EText>

    <EmailButton :href="platformUrl">OPEN LA PERSONA</EmailButton>

    <EText style="margin: 0">
      Warmest Regards,<br />
      <strong style="font-weight: 900">LA&nbsp;PERSONA</strong> Team
    </EText>
  </EmailLayout>
</template>
