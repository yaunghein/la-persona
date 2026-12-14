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
      'We were not able to approve your subscription payment (reference: PAY-1042).\n\nDetails:\nThe receipt amount does not match the plan price.\n\nIf you believe this is a mistake, please reply to this email or contact us through your usual LA PERSONA channel.',
    platformUrl: '#',
  }
);
</script>

<template>
  <EmailLayout preview="An update on your payment">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">Payment <strong>update</strong></EText>
    <EText :style="`${bodyStyle}; white-space: pre-line`">{{
      noWidows(bodyText)
    }}</EText>

    <EmailButton :href="platformUrl">Open LA PERSONA</EmailButton>
  </EmailLayout>
</template>
