<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailContactInfoCta from './components/EmailContactInfoCta.vue';
import EmailEventDetails from './components/EmailEventDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import EmailList from './components/EmailList.vue';
import {
  bodyStyle,
  dividerStyle,
  imageStyle,
  labelStyle,
  sectionTitleStyle,
  titleStyle,
} from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
withDefaults(
  defineProps<{
    recipientName?: string;
    eventTitle?: string;
    eventDate?: string;
    eventTime?: string;
    eventLocation?: string;
    directionsUrl?: string | null;
    qrImageUrl?: string;
    /** Online events: the attendee's personal join link, in place of the QR. */
    joinUrl?: string | null;
    contactInfoUrl?: string;
    /** Origin for /public images; empty keeps them relative for local preview. */
    assetBaseUrl?: string;
  }>(),
  {
    recipientName: 'Aung',
    eventTitle: 'Imagine First 2026',
    eventDate: '11 November 2026',
    eventTime: '1 PM - 6 PM',
    eventLocation: 'Design Institute',
    directionsUrl: 'https://maps.google.com',
    qrImageUrl: '/api/public/cards/sample-card/qr-ticket',
    joinUrl: null,
    contactInfoUrl: '#',
    assetBaseUrl: '',
  }
);

// \u00A0 keeps the last two words together, so no line ends on one word.
const checkInSteps = [
  'Find your QR attached to this\u00A0email.',
  'Show your QR to the organizer when you\u00A0arrive.',
  "Once checked in, you're ready to enjoy the\u00A0event!",
];

const joinSteps = [
  "We'll email you the link again 1 day and 15 minutes\u00A0before.",
  'The Join button works from 15 minutes before the\u00A0start.',
  'Click Join to open the\u00A0meeting.',
];
</script>

<template>
  <EmailLayout :preview="`You're registered for ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">
      You've registered for<br /><strong>{{ eventTitle }}</strong>
    </EText>
    <EHr :style="dividerStyle" />

    <EmailEventDetails
      :event-date="eventDate"
      :event-time="eventTime"
      :event-location="eventLocation"
      :directions-url="directionsUrl"
      :asset-base-url="assetBaseUrl"
    />
    <template v-if="joinUrl">
      <EmailButton :href="joinUrl">Join Event</EmailButton>
      <EText :style="sectionTitleStyle">How to <strong>join</strong></EText>
      <EmailList :items="joinSteps" />
    </template>
    <template v-else>
      <EImg
        :src="qrImageUrl"
        :alt="`Your ${eventTitle} check-in QR`"
        :style="imageStyle"
      />

      <EText :style="sectionTitleStyle"
        >How to <strong>check&nbsp;in</strong></EText
      >
      <EmailList :items="checkInSteps" />
      <EText :style="labelStyle">Pro Tip:</EText>
      <EText :style="`${bodyStyle}; margin-top: 4px`">
        Scan other participants' QR to view their Community Cards and exchange
        contact&nbsp;information.
      </EText>
    </template>
    <EHr :style="dividerStyle" />

    <EmailContactInfoCta :href="contactInfoUrl" />
  </EmailLayout>
</template>
