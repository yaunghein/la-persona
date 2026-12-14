<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  bodyStyle,
  labelStyle,
  noWidows,
  titleStyle,
} from './components/email-styles';

// One layout for every opportunity email: announcement, application received,
// new application and each status change. Defaults are devtools preview data.
withDefaults(
  defineProps<{
    preview?: string;
    heading?: string;
    recipientName?: string;
    bodyText?: string;
    /** Plain-text rows, e.g. interview time and link. */
    details?: { label: string; value: string }[];
    /** The organizer's own words to the applicant. */
    note?: string | null;
    buttonLabel?: string;
    buttonUrl?: string;
  }>(),
  {
    preview: "You've been invited to interview",
    heading: 'Interview invitation',
    recipientName: 'Aung',
    bodyText:
      'Yangon Creatives invited you to interview for Junior Brand Designer at Rangoon Tea House.',
    details: () => [
      { label: 'Format', value: 'Online' },
      { label: 'When', value: 'Tue, 15 Dec 2026, 2:00 PM' },
      { label: 'Meeting link', value: 'https://meet.google.com/abc-defg-hij' },
    ],
    note: 'Please bring two portfolio pieces you are proud of.',
    buttonLabel: 'VIEW YOUR APPLICATION',
    buttonUrl: '#',
  }
);
</script>

<template>
  <EmailLayout :preview="preview">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">{{ heading }}</EText>
    <EText :style="`${bodyStyle}; white-space: pre-line`">{{
      noWidows(bodyText)
    }}</EText>

    <EmailDetails v-if="details.length" :rows="details" />

    <template v-if="note">
      <EText :style="labelStyle">Note from the organizer</EText>
      <EText :style="`${bodyStyle}; margin-top: 4px; white-space: pre-line`">{{
        note
      }}</EText>
    </template>

    <EmailButton :href="buttonUrl">{{ buttonLabel }}</EmailButton>
  </EmailLayout>
</template>
