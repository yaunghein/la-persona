<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, noWidows, titleStyle } from './components/email-styles';

// Sent when someone registers for a full event that has a waitlist.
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
  <EmailLayout :preview="`You're on the waitlist for ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">
      You're on the waitlist for<br /><strong>{{ eventTitle }}</strong>
    </EText>
    <EText :style="bodyStyle">{{
      noWidows(
        `${eventTitle} is full right now. If a spot opens, ${organizationName} may give it to you, and we'll email you as soon as they do.`
      )
    }}</EText>
    <EText :style="bodyStyle">{{
      noWidows(
        "Once you're in, that email has your ticket. Can't make it anymore? Leave the waitlist from the event page."
      )
    }}</EText>

    <EmailButton :href="eventUrl">View Event</EmailButton>
  </EmailLayout>
</template>
