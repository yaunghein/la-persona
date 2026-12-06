<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { noWidows } from './components/email-styles';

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
    <EHeading
      as="h4"
      style="
        margin: 0;
        font-weight: 600;
        letter-spacing: 1px;
        text-transform: uppercase;
      "
    >
      {{ heading }}
    </EHeading>
    <EText style="margin: 12px 0 0">Hi&nbsp;{{ recipientName }},</EText>
    <EText style="margin: 8px 0 0; line-height: 1.5; white-space: pre-wrap">{{
      noWidows(bodyText)
    }}</EText>

    <EmailDetails v-if="details.length" :rows="details" />

    <template v-if="note">
      <EText
        style="
          margin: 24px 0 0;
          font-size: 11px;
          color: #888888;
          text-transform: uppercase;
          letter-spacing: 1px;
        "
      >
        Note from the organizer
      </EText>
      <EText style="margin: 4px 0 0; line-height: 1.5; white-space: pre-wrap">{{
        note
      }}</EText>
    </template>

    <EmailButton :href="buttonUrl">{{ buttonLabel }}</EmailButton>

    <EText style="margin: 0">
      Warmest Regards,<br />
      <strong style="font-weight: 900">LA&nbsp;PERSONA</strong> Team
    </EText>
  </EmailLayout>
</template>
