<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { bodyStyle, textStyle, titleStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    formTitle?: string;
    /** The QR the visitor scanned. */
    sourceName?: string;
    /** Answers as plain text; the template escapes them like any other value. */
    answers?: { label: string; value: string }[];
    responsesUrl?: string;
  }>(),
  {
    formTitle: 'Imagine First 2026 Booth',
    sourceName: 'Default',
    answers: () => [
      { label: 'Name', value: 'Aung Pyae Kyaw' },
      { label: 'Email', value: 'aung@example.com' },
      { label: 'Interested in', value: 'Membership, Events' },
    ],
    responsesUrl: '#',
  }
);
</script>

<template>
  <EmailLayout :preview="`New response: ${props.formTitle}`">
    <EText :style="titleStyle">New <strong>response</strong></EText>
    <EText :style="bodyStyle">
      Someone just filled in <strong>{{ props.formTitle }}</strong> through the
      <strong>{{ props.sourceName }}</strong
      >&nbsp;QR.
    </EText>

    <!-- Questions can be long, so each answer sits under its question. -->
    <template v-for="answer in props.answers" :key="answer.label">
      <EText :style="`${bodyStyle}; font-weight: 700`">
        {{ answer.label }}
      </EText>
      <EText
        :style="`margin: 4px 0 0; ${textStyle}; white-space: pre-line; word-break: break-word`"
      >
        {{ answer.value || 'N/A' }}
      </EText>
    </template>

    <EmailButton :href="props.responsesUrl">View Responses</EmailButton>
  </EmailLayout>
</template>
