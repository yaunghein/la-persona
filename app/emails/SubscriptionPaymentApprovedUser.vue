<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, noWidows, titleStyle } from './components/email-styles';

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
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">Payment <strong>approved</strong></EText>
    <EText :style="`${bodyStyle}; white-space: pre-line`">{{
      noWidows(bodyText)
    }}</EText>

    <EmailButton :href="platformUrl">View Your Card</EmailButton>
  </EmailLayout>
</template>
