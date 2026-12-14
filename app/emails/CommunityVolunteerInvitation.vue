<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailFallbackLink from './components/EmailFallbackLink.vue';
import EmailLayout from './components/EmailLayout.vue';
import EmailList from './components/EmailList.vue';
import {
  bodyStyle,
  dividerStyle,
  sectionTitleStyle,
  titleStyle,
} from './components/email-styles';

defineProps<{
  inviterName: string;
  organizationName: string;
  inviteUrl: string;
}>();
</script>

<template>
  <EmailLayout
    :preview="`${inviterName} invited you to volunteer with ${organizationName}`"
  >
    <EText :style="titleStyle">YOU'RE INVITED TO&nbsp;VOLUNTEER</EText>
    <EText :style="bodyStyle">
      <strong>{{ inviterName }}</strong> invited you to join
      <strong>{{ organizationName }}</strong> as a volunteer on
      <strong>LA&nbsp;PERSONA</strong>.
    </EText>

    <EText :style="sectionTitleStyle"
      >AS A&nbsp;<strong>VOLUNTEER</strong></EText
    >
    <EmailList
      :items="[
        'Check in attendees at community events',
        'Get your community card',
        'Connect with fellow\u00A0members',
      ]"
    />

    <EmailButton :href="inviteUrl">Accept Invitation</EmailButton>

    <EHr :style="dividerStyle" />

    <EmailFallbackLink :href="inviteUrl" />
  </EmailLayout>
</template>
