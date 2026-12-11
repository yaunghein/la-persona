<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { headingStyle } from './components/email-styles';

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
    <h4 :style="headingStyle">New response</h4>
    <EText style="margin: 12px 0 0; line-height: 1.5">
      Someone just filled in
      <strong style="font-weight: 700">{{ props.formTitle }}</strong> through
      the <strong style="font-weight: 700">{{ props.sourceName }}</strong
      >&nbsp;QR.
    </EText>

    <!-- Questions can be long, so each answer sits under its question. -->
    <EContainer style="margin: 24px 0">
      <template v-for="answer in props.answers" :key="answer.label">
        <EText
          style="margin: 0; font-size: 14px; line-height: 1.5; font-weight: 700"
        >
          {{ answer.label }}
        </EText>
        <EText
          style="
            margin: 2px 0 12px;
            font-size: 14px;
            line-height: 1.5;
            white-space: pre-line;
            word-break: break-word;
          "
        >
          {{ answer.value || 'N/A' }}
        </EText>
      </template>
    </EContainer>

    <EmailButton :href="props.responsesUrl" last>VIEW RESPONSES</EmailButton>
  </EmailLayout>
</template>
