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
    :preview="`${inviterName} invited you to join ${organizationName}`"
  >
    <EText :style="titleStyle">YOU'RE INVITED</EText>
    <EText :style="bodyStyle">
      <strong>{{ inviterName }}</strong> invited you to join
      <strong>{{ organizationName }}</strong> on
      <strong>LA&nbsp;PERSONA</strong>.
    </EText>

    <EText :style="sectionTitleStyle">AS A&nbsp;<strong>MEMBER</strong></EText>
    <EmailList
      :items="[
        'Get your community card',
        'Join community events',
        'Connect with fellow\u00A0members',
      ]"
    />

    <EmailButton :href="inviteUrl">Accept Invitation</EmailButton>

    <EHr :style="dividerStyle" />

    <EmailFallbackLink :href="inviteUrl" />
  </EmailLayout>
</template>
