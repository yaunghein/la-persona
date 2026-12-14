<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailButtonPair from './components/EmailButtonPair.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, noteStyle, titleStyle } from './components/email-styles';

// Sent to a card holder (an account), so the button opens their contacts.
// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    name?: string;
    email?: string;
    phone?: string;
    company?: string;
    position?: string;
    contactsUrl?: string;
    /** Downloads the contact's vCard; null when there's none (pre-platform cards). */
    saveContactUrl?: string | null;
  }>(),
  {
    name: 'Aung Pyae Kyaw',
    email: 'aung@example.com',
    phone: '+66626365372',
    company: 'Studio AMK',
    position: 'Designer',
    contactsUrl: '#',
    saveContactUrl: '#',
  }
);

const rows = [
  { label: 'Name', value: props.name },
  { label: 'Position', value: props.position },
  { label: 'Company', value: props.company },
  { label: 'Email', value: props.email, href: `mailto:${props.email}` },
  {
    label: 'Phone',
    value: props.phone,
    href: `tel:${props.phone.replace(/[^\d+]/g, '')}`,
  },
];
</script>

<template>
  <EmailLayout
    :preview="`${props.name || 'Someone'} exchanged contacts with you`"
  >
    <EText :style="titleStyle">New <strong>connection</strong></EText>
    <EText :style="bodyStyle">
      You exchanged contact information via your LA&nbsp;PERSONA digital card.
      Here are the details of your new&nbsp;connection:
    </EText>

    <EmailDetails :rows="rows" />

    <EmailButtonPair
      v-if="props.saveContactUrl"
      :primary-href="props.saveContactUrl"
      :secondary-href="props.contactsUrl"
    >
      <template #primary>Save Contact</template>
      <template #secondary>Manage Contacts</template>
    </EmailButtonPair>
    <EmailButton v-else :href="props.contactsUrl">Manage Contacts</EmailButton>

    <EText :style="noteStyle">
      This contact is saved to your LA&nbsp;PERSONA contacts, so you can find
      and follow up with them&nbsp;anytime.
    </EText>
  </EmailLayout>
</template>
