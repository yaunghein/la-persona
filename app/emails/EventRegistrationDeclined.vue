<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  bodyStyle,
  labelStyle,
  noWidows,
  titleStyle,
} from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
withDefaults(
  defineProps<{
    recipientName?: string;
    eventTitle?: string;
    organizationName?: string;
    /** The organizer's own words (`reason` is the layout's footer line). */
    note?: string;
    eventUrl?: string;
  }>(),
  {
    recipientName: 'Aung',
    eventTitle: 'Imagine First 2026',
    organizationName: 'Yangon Creatives',
    note: 'This session is for members who work in branding.',
    eventUrl: '#',
  }
);
</script>

<template>
  <EmailLayout :preview="`Your request to join ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">
      Your request to join<br /><strong>{{ eventTitle }}</strong>
    </EText>
    <EText :style="bodyStyle">{{
      noWidows(
        `${organizationName} couldn't confirm your spot at ${eventTitle} this time.`
      )
    }}</EText>

    <EText :style="labelStyle">Note from the organizer</EText>
    <EText :style="`${bodyStyle}; margin-top: 4px; white-space: pre-line`">{{
      note
    }}</EText>

    <EmailButton :href="eventUrl">View Event</EmailButton>
  </EmailLayout>
</template>
