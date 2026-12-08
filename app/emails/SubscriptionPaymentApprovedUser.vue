<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { noWidows, headingStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
withDefaults(
  defineProps<{
    recipientName?: string;
    bodyText?: string;
    platformUrl?: string;
  }>(),
  {
    recipientName: 'Aung',
    bodyText:
      'Your subscription payment has been approved (reference: PAY-1042). Your updated subscription term is now active in the platform.\n\nThank you for choosing LA PERSONA.',
    platformUrl: '#',
  }
);
</script>

<template>
  <EmailLayout preview="Your payment was approved">
    <h4 :style="headingStyle">PAYMENT APPROVED</h4>
    <EText style="margin: 12px 0 0">Hi&nbsp;{{ recipientName }},</EText>
    <EText style="margin: 8px 0 0; line-height: 1.5; white-space: pre-line">{{
      noWidows(bodyText)
    }}</EText>

    <EmailButton :href="platformUrl" last>VIEW YOUR CARD</EmailButton>
  </EmailLayout>
</template>
