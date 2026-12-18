<script setup lang="ts">
import { computed } from 'vue';
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, noWidows, titleStyle } from './components/email-styles';

// Sent to the organizer when a registered attendee cancels while people wait.
// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    ownerName?: string;
    eventTitle?: string;
    /** Pending requests and the waitlist together. */
    waitingCount?: number;
    registeredCount?: number;
    capacity?: number | null;
    attendeesUrl?: string;
  }>(),
  {
    ownerName: 'Thiri',
    eventTitle: 'Imagine First 2026',
    waitingCount: 4,
    registeredCount: 99,
    capacity: 100,
    attendeesUrl: '#',
  }
);

const rows = computed(() => [
  { label: 'Event', value: props.eventTitle },
  {
    label: 'Registered',
    value: props.capacity
      ? `${props.registeredCount} / ${props.capacity}`
      : String(props.registeredCount),
  },
  { label: 'Waiting', value: String(props.waitingCount) },
]);
</script>

<template>
  <EmailLayout :preview="`A spot opened at ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ ownerName }},</EText>
    <EText :style="titleStyle">A spot opened</EText>
    <EText :style="bodyStyle">{{
      noWidows(
        `Someone cancelled their registration for ${eventTitle}. ${waitingCount === 1 ? '1 person is' : `${waitingCount} people are`} waiting for a spot. Approve someone to give it to them.`
      )
    }}</EText>

    <EmailDetails :rows="rows" />

    <EmailButton :href="attendeesUrl">Review Waitlist</EmailButton>
  </EmailLayout>
</template>
