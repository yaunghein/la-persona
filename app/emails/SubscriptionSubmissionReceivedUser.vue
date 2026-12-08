<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  noWidows,
  sectionLabelStyle,
  headingStyle,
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
    <h4 :style="headingStyle">PAYMENT RECEIVED</h4>
    <EText style="margin: 12px 0 0">Hi&nbsp;{{ recipientName }},</EText>
    <EText style="margin: 8px 0 0; line-height: 1.5; white-space: pre-line">{{
      noWidows(bodyText)
    }}</EText>

    <EText :style="sectionLabelStyle">WHAT HAPPENS&nbsp;NEXT</EText>
    <EText style="margin: 8px 0 0; line-height: 1.5">
      Our team will review your receipt and email you as soon as it's confirmed.
      You don't need to do anything in the&nbsp;meantime.
    </EText>

    <EmailButton :href="platformUrl" last>OPEN LA PERSONA</EmailButton>
  </EmailLayout>
</template>
