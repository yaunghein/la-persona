<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailLayout from './components/EmailLayout.vue';
import { headingStyle } from './components/email-styles';

// Defaults are sample data for the email renderer devtools preview.
const props = withDefaults(
  defineProps<{
    formTitle?: string;
    organizationName?: string;
    /** Answers as plain text; the template escapes them like any other value. */
    answers?: { label: string; value: string }[];
    /** Community forms invite the visitor to the community's public page. */
    communityUrl?: string | null;
  }>(),
  {
    formTitle: 'Imagine First 2026 Booth',
    organizationName: 'Yangon Founders Club',
    answers: () => [
      { label: 'Name', value: 'Aung Pyae Kyaw' },
      { label: 'Email', value: 'aung@example.com' },
      { label: 'Interested in', value: 'Membership, Events' },
    ],
    communityUrl: '#',
  }
);
</script>

<template>
  <EmailLayout :preview="`Thanks for your response to ${props.formTitle}`">
    <EHeading as="h4" :style="headingStyle">
      Thanks for your response
    </EHeading>
    <EText style="margin: 12px 0 0; line-height: 1.5">
      <strong style="font-weight: 700">{{ props.organizationName }}</strong>
      received your response to
      <strong style="font-weight: 700">{{ props.formTitle }}</strong
      >. Here's a copy for your&nbsp;records.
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
            white-space: pre-wrap;
            word-break: break-word;
          "
        >
          {{ answer.value || 'N/A' }}
        </EText>
      </template>
    </EContainer>

    <template v-if="props.communityUrl">
      <EText style="margin: 0; line-height: 1.5; font-weight: 700">
        Join {{ props.organizationName }} on LA&nbsp;PERSONA
      </EText>
      <EText style="margin: 8px 0 0; line-height: 1.5">
        Meet the community, see upcoming events, and connect with members
        through your own digital business&nbsp;card.
      </EText>
      <EmailButton :href="props.communityUrl" last>VIEW COMMUNITY</EmailButton>
    </template>
  </EmailLayout>
</template>
