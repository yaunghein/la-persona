<script setup lang="ts">
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { headingStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    kindLabel?: string;
    message?: string;
    submitterName?: string;
    submitterEmail?: string;
    organizationName?: string;
  }>(),
  {
    kindLabel: 'Report a Bug',
    message: 'The QR code on my card does not scan on older Android phones.',
    submitterName: 'Aung Pyae Kyaw',
    submitterEmail: 'aung@example.com',
    organizationName: 'Studio AMK',
  }
);

const rows = [
  { label: 'From', value: `${props.submitterName} <${props.submitterEmail}>` },
  { label: 'Organization', value: props.organizationName },
  { label: 'Message', value: props.message },
];
</script>

<template>
  <EmailLayout
    :preview="`New ${kindLabel.toLowerCase()} from ${submitterName}`"
  >
    <EText
      style="
        margin: 0;
        font-size: 11px;
        color: #888888;
        letter-spacing: 1px;
        text-transform: uppercase;
      "
    >
      From the feedback form
    </EText>
    <h4 :style="`${headingStyle}; margin-top: 4px`">
      {{ kindLabel }}
    </h4>

    <EmailDetails :rows="rows" />
  </EmailLayout>
</template>
