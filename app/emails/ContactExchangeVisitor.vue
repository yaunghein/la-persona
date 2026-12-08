<script setup lang="ts">
import EmailButtonPair from './components/EmailButtonPair.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';

// Sent to a public-form visitor without an account, so the button opens the card.
// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    recipientName?: string;
    name?: string;
    email?: string;
    phone?: string;
    company?: string;
    position?: string;
    cardUrl?: string;
    /** Downloads the card holder's vCard. */
    saveContactUrl?: string;
  }>(),
  {
    recipientName: 'Aung Pyae Kyaw',
    name: 'Yan Aung Hein',
    email: 'yan@example.com',
    phone: '+959791091162',
    company: 'My World',
    position: 'Consultant',
    cardUrl: '#',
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
  <EmailLayout :preview="`${props.name}'s contact details`">
    <EText style="margin: 0; line-height: 1.5">
      Hi {{ props.recipientName }},
    </EText>
    <EText style="margin: 10px 0 0; line-height: 1.5">
      Thanks for reaching out! Here are my contact&nbsp;details:
    </EText>

    <EmailDetails :rows="rows" />

    <EmailButtonPair
      :primary-href="props.saveContactUrl"
      :secondary-href="props.cardUrl"
      last
    >
      <template #primary>Save Contact</template>
      <template #secondary>View Persona Card</template>
    </EmailButtonPair>
  </EmailLayout>
</template>
