<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import {
  bodyStyle,
  dividerStyle,
  sectionTitleStyle,
  titleStyle,
} from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
withDefaults(
  defineProps<{
    recipientName?: string;
    eventTitle?: string;
    /** Community artwork; the block is hidden when empty. */
    afterEventImageUrl?: string;
    contactsUrl?: string;
    /** Online events: the attendee may not have joined, so no "great time" line. */
    isOnline?: boolean;
    recordingUrl?: string | null;
  }>(),
  {
    recipientName: 'Aung',
    eventTitle: 'Imagine First 2026',
    afterEventImageUrl: '/images/emails/email-la-persona.png',
    contactsUrl: '#',
    isOnline: false,
    recordingUrl: null,
  }
);
</script>

<template>
  <EmailLayout :preview="`Thank you for being part of ${eventTitle}`">
    <EText :style="titleStyle">
      Thanks, <strong>{{ recipientName }}!</strong>
    </EText>
    <EText v-if="isOnline" :style="bodyStyle">
      Thank you for registering for <strong>{{ eventTitle }}</strong
      >.<template v-if="recordingUrl">
        If you missed a part, the recording is ready to&nbsp;watch.</template
      >
    </EText>
    <EText v-else :style="bodyStyle">
      We hope you had a great time at <strong>{{ eventTitle }}</strong
      >, met interesting people, and made connections worth&nbsp;keeping.
    </EText>
    <EmailButton v-if="recordingUrl" :href="recordingUrl"
      >Watch Recording</EmailButton
    >
    <EText :style="bodyStyle">
      Here's something to remember, your community card doesn't end with
      the&nbsp;event.
    </EText>

    <template v-if="afterEventImageUrl">
      <EHr :style="dividerStyle" />
      <EText :style="sectionTitleStyle">
        You can <strong>continue</strong> using your Community card&nbsp;to:
      </EText>
      <EImg
        :src="afterEventImageUrl"
        alt="Share your profile, stay ready, and register for future events"
        style="display: block; width: 100%; height: auto; margin: 20px 0 0"
      />
    </template>
    <!-- Online attendees exchanged no contacts at the event. -->
    <template v-if="!isOnline">
      <EHr :style="dividerStyle" />

      <EText :style="sectionTitleStyle">
        <strong>Stay Connected</strong> After the&nbsp;Event
      </EText>
      <EText :style="`${bodyStyle}; margin-top: 4px`">
        See and manage the contacts you exchanged details with at the event.
        Keep your new connections organized and easily accessible on
        La&nbsp;Persona.
      </EText>
      <EmailButton :href="contactsUrl">Manage Your Contacts</EmailButton>
    </template>
  </EmailLayout>
</template>
