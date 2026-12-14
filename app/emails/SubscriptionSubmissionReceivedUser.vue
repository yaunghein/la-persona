<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  bodyStyle,
  noWidows,
  sectionTitleStyle,
  titleStyle,
} from './components/email-styles';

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
      'Thank you for submitting your subscription renewal payment and receipt. We have received it and will review it shortly.\n\nReference: PAY-1042',
    platformUrl: '#',
  }
);
</script>

<template>
  <EmailLayout preview="We received your payment and receipt">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">Payment <strong>received</strong></EText>
    <EText :style="`${bodyStyle}; white-space: pre-line`">{{
      noWidows(bodyText)
    }}</EText>

    <EText :style="sectionTitleStyle"
      >What happens&nbsp;<strong>next</strong></EText
    >
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      Our team will review your receipt and email you as soon as it's confirmed.
      You don't need to do anything in the&nbsp;meantime.
    </EText>

    <EmailButton :href="platformUrl">Open LA PERSONA</EmailButton>
  </EmailLayout>
</template>
