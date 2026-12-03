<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailDetails from './components/EmailDetails.vue';
import EmailLayout from './components/EmailLayout.vue';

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
    <EHeading
      as="h4"
      style="
        margin: 0;
        font-weight: 600;
        letter-spacing: 1px;
        text-transform: uppercase;
      "
    >
      Thanks for your response
    </EHeading>
    <EText style="margin: 12px 0 0; line-height: 1.5">
      <strong style="font-weight: 700">{{ props.organizationName }}</strong>
      received your response to
      <strong style="font-weight: 700">{{ props.formTitle }}</strong
      >. Here's a copy for your&nbsp;records.
    </EText>

    <EmailDetails :rows="props.answers" />

    <template v-if="props.communityUrl">
      <EText style="margin: 0; line-height: 1.5; font-weight: 600">
        Join {{ props.organizationName }} on LA&nbsp;PERSONA
      </EText>
      <EText style="margin: 8px 0 0; line-height: 1.5">
        Meet the community, see upcoming events, and connect with members
        through your own digital business&nbsp;card.
      </EText>
      <EmailButton :href="props.communityUrl">VIEW COMMUNITY</EmailButton>
    </template>
  </EmailLayout>
</template>
