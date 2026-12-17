<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailEventDetails from './components/EmailEventDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, dividerStyle, titleStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
withDefaults(
  defineProps<{
    /** `day`: 1 day before. `start`: 15 minutes before. */
    kind?: 'day' | 'start';
    recipientName?: string;
    eventTitle?: string;
    eventDate?: string;
    eventTime?: string;
    eventLocation?: string;
    joinUrl?: string;
    /** Origin for /public images; empty keeps them relative for local preview. */
    assetBaseUrl?: string;
  }>(),
  {
    kind: 'day',
    recipientName: 'Aung',
    eventTitle: 'Imagine First 2026',
    eventDate: '11 November 2026',
    eventTime: '1 PM - 6 PM (Yangon time)',
    eventLocation: 'Online',
    joinUrl: '#',
    assetBaseUrl: '',
  }
);
</script>

<template>
  <EmailLayout
    :preview="
      kind === 'start'
        ? `${eventTitle} starts in 15 minutes`
        : `Reminder: ${eventTitle} is tomorrow`
    "
  >
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText v-if="kind === 'start'" :style="titleStyle">
      <strong>{{ eventTitle }}</strong> starts in 15&nbsp;minutes.
    </EText>
    <EText v-else :style="titleStyle">
      Just a reminder: <strong>{{ eventTitle }}</strong> is&nbsp;tomorrow.
    </EText>
    <EmailButton :href="joinUrl">Join Now</EmailButton>
    <EText :style="`${bodyStyle}; margin-top: 12px`">
      <template v-if="kind === 'start'"
        >This link is only for&nbsp;you.</template
      >
      <template v-else>
        This link is only for you. The Join button works from 15 minutes before
        the&nbsp;start.
      </template>
    </EText>
    <EHr :style="dividerStyle" />

    <EmailEventDetails
      :event-date="eventDate"
      :event-time="eventTime"
      :event-location="eventLocation"
      :asset-base-url="assetBaseUrl"
    />
  </EmailLayout>
</template>
