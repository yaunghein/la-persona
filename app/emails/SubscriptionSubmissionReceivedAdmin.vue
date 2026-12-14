<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';
import { noteStyle, titleStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    payerName?: string;
    payerEmail?: string;
    submissionTitle?: string;
    detailLines?: string[];
    requestsDashboardUrl?: string;
  }>(),
  {
    payerName: 'Aung Pyae Kyaw',
    payerEmail: 'aung@example.com',
    submissionTitle: 'subscription renewal payment',
    detailLines: () => [
      'Payment ID: PAY-1042',
      'Organization: Studio AMK',
      'Card: Aung Pyae Kyaw — plan: standard',
    ],
  }
);

const rows = [
  { label: 'From', value: `${props.payerName} <${props.payerEmail}>` },
  { label: 'Details', value: props.detailLines.join('\n') },
];
</script>

<template>
  <EmailLayout :preview="`New ${submissionTitle} from ${payerName}`">
    <EText :style="`${noteStyle}; text-transform: uppercase`">
      Payment to review
    </EText>
    <EText :style="`${titleStyle}; margin-top: 4px`">
      {{ submissionTitle }}
    </EText>

    <EmailDetails :rows="rows" />

    <EmailButton v-if="requestsDashboardUrl" :href="requestsDashboardUrl">
      Open Requests Page
    </EmailButton>
  </EmailLayout>
</template>
