<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, noWidows, titleStyle } from './components/email-styles';

// Sent when someone asks to join an event that needs approval.
// Defaults are sample data for the email renderer devtools preview.
withDefaults(
  defineProps<{
    recipientName?: string;
    eventTitle?: string;
    organizationName?: string;
    eventUrl?: string;
  }>(),
  {
    recipientName: 'Aung',
    eventTitle: 'Imagine First 2026',
    organizationName: 'Yangon Creatives',
    eventUrl: '#',
  }
);
</script>

<template>
  <EmailLayout :preview="`We got your request to join ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">
      Request received for<br /><strong>{{ eventTitle }}</strong>
    </EText>
    <EText :style="bodyStyle">{{
      noWidows(
        `Thanks for asking to join ${eventTitle}. ${organizationName} reviews each request, and we'll email you as soon as they decide.`
      )
    }}</EText>
    <EText :style="bodyStyle">{{
      noWidows(
        "Once you're approved, that email has your QR ticket for check-in. At the event, use the same QR to exchange contacts with other participants."
      )
    }}</EText>

    <EmailButton :href="eventUrl">View Event</EmailButton>
  </EmailLayout>
</template>
