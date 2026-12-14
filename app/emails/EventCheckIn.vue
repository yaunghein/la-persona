<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import EmailList from './components/EmailList.vue';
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
    contactsUrl?: string;
  }>(),
  {
    recipientName: 'Aung',
    eventTitle: 'Imagine First 2026',
    contactsUrl: '#',
  }
);
</script>

<template>
  <EmailLayout :preview="`You're checked in to ${eventTitle}`">
    <EText :style="bodyStyle">Hi&nbsp;{{ recipientName }},</EText>
    <EText :style="titleStyle">
      You're successfully checked in to <strong>{{ eventTitle }}</strong
      >!
    </EText>
    <EHr :style="dividerStyle" />

    <EText :style="sectionTitleStyle">
      <strong>Make</strong> the most of&nbsp;today
    </EText>
    <EmailList
      :items="[
        'Scan other participants\' QR to see their contact information and exchange contacts\u00A0easily.',
        'Show your own QR whenever someone wants your\u00A0details.',
      ]"
    />
    <EHr :style="dividerStyle" />

    <EText :style="sectionTitleStyle">
      All Your <strong>Contacts</strong> in one&nbsp;place
    </EText>
    <EText :style="`${bodyStyle}; margin-top: 4px`">
      After the event, you can find and manage the contacts you exchanged
      through your La Persona&nbsp;account.
    </EText>
    <EmailButton :href="contactsUrl">Manage Your Contacts</EmailButton>
  </EmailLayout>
</template>
