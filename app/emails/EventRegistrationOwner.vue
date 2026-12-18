<script setup lang="ts">
import { computed } from 'vue';
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, titleStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    ownerName?: string;
    attendeeName?: string;
    attendeeEmail?: string;
    eventTitle?: string;
    /** `pending` waits for approval; `waitlisted` joined a full event's waitlist. */
    status?: 'registered' | 'pending' | 'waitlisted';
    registeredCount?: number;
    capacity?: number | null;
    attendeesUrl?: string;
  }>(),
  {
    ownerName: 'Thiri',
    attendeeName: 'Aung Pyae Kyaw',
    attendeeEmail: 'aung@example.com',
    eventTitle: 'Imagine First 2026',
    status: 'registered',
    registeredCount: 42,
    capacity: 100,
    attendeesUrl: '#',
  }
);

const pending = computed(() => props.status === 'pending');
const waitlisted = computed(() => props.status === 'waitlisted');

const rows = computed(() => [
  { label: 'Attendee', value: props.attendeeName },
  { label: 'Email', value: props.attendeeEmail },
  { label: 'Event', value: props.eventTitle },
  {
    label: 'Status',
    value: {
      registered: 'Registered',
      pending: 'Waiting for approval',
      waitlisted: 'Waitlisted',
    }[props.status],
  },
  {
    label: 'Registered',
    value: props.capacity
      ? `${props.registeredCount} / ${props.capacity}`
      : String(props.registeredCount),
  },
]);
</script>

<template>
  <EmailLayout :preview="`${attendeeName} registered for ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ ownerName }},</EText>
    <EText :style="titleStyle">
      {{
        pending
          ? 'New registration to review'
          : waitlisted
            ? 'New waitlist entry'
            : 'New registration'
      }}
    </EText>
    <EText :style="bodyStyle">
      <strong>{{ attendeeName }}</strong>
      {{
        pending
          ? 'asked to join'
          : waitlisted
            ? 'joined the waitlist for'
            : 'registered for'
      }}
      <strong>{{ eventTitle }}</strong
      >.
      <template v-if="pending"
        >Approve them to confirm their&nbsp;spot.</template
      >
      <template v-else-if="waitlisted"
        >The event is full. Approve them if a spot&nbsp;opens.</template
      >
    </EText>

    <EmailDetails :rows="rows" />

    <EmailButton :href="attendeesUrl">
      {{ pending || waitlisted ? 'Review Registration' : 'View Attendees' }}
    </EmailButton>
  </EmailLayout>
</template>
