<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';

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
  }>(),
  {
    name: 'Aung Pyae Kyaw',
    email: 'aung@example.com',
    phone: '+66626365372',
    company: 'Studio AMK',
    position: 'Designer',
    contactsUrl: '#',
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
    <EText style="margin: 0; line-height: 1.5">
      You exchanged contact information via your LA&nbsp;PERSONA digital card.
      Here are the details of your new&nbsp;connection:
    </EText>

    <EmailDetails :rows="rows" />

    <EmailButton :href="props.contactsUrl">Manage Contacts</EmailButton>

    <EText style="margin: 0; font-size: 12px; line-height: 1.5; color: #555555">
      This contact is saved to your LA&nbsp;PERSONA contacts, so you can find
      and follow up with them&nbsp;anytime.
    </EText>
  </EmailLayout>
</template>
