<script setup lang="ts">
import EmailContactInfoCta from './components/EmailContactInfoCta.vue';
import EmailEventDetails from './components/EmailEventDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  bodyStyle,
  dividerStyle,
  imageStyle,
  labelStyle,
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
    /** Community artwork; the block is hidden when empty. */
    contactExchangeImageUrl?: string;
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
    contactExchangeImageUrl: '/images/emails/email-contact-exchange.png',
    contactInfoUrl: '#',
    assetBaseUrl: '',
  }
);
</script>

<template>
  <EmailLayout :preview="`Reminder: ${eventTitle} is coming up`">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">
      Just a reminder about upcoming <strong>{{ eventTitle }}</strong
      >!
    </EText>
    <EHr :style="dividerStyle" />

    <EmailEventDetails
      :event-date="eventDate"
      :event-time="eventTime"
      :event-location="eventLocation"
      :directions-url="directionsUrl"
      :asset-base-url="assetBaseUrl"
    />
    <EImg
      :src="qrImageUrl"
      :alt="`Your ${eventTitle} check-in QR`"
      :style="imageStyle"
    />

    <EText :style="labelStyle">Pro Tip:</EText>
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      During the event, scan other participants' QR to see their contact
      information and exchange contacts&nbsp;easily.
    </EText>
    <EImg
      v-if="contactExchangeImageUrl"
      :src="contactExchangeImageUrl"
      alt="Two phones exchanging community cards"
      :style="imageStyle"
    />

    <EmailContactInfoCta :href="contactInfoUrl" />
  </EmailLayout>
</template>
