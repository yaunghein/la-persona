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
  organizationName: string;
  inviteUrl: string;
}>();
</script>

<template>
  <EmailLayout
    :preview="`You're invited to organize ${organizationName} on LA PERSONA`"
  >
    <EText :style="titleStyle">YOU'RE&nbsp;INVITED</EText>
    <EText :style="bodyStyle">
      You've been invited to
      <strong>{{ organizationName }}</strong> on
      <strong>LA&nbsp;PERSONA</strong> as community&nbsp;organizer.
    </EText>

    <EText :style="sectionTitleStyle"
      >AS THE <strong>COMMUNITY&nbsp;ORGANIZER</strong></EText
    >
    <EmailList
      :items="[
        'Share your own community\u00A0card',
        'Invite and manage your\u00A0members',
        'Run events with registration and\u00A0check-in',
        'See views, contacts and attendance in\u00A0analytics',
      ]"
    />

    <EmailButton :href="inviteUrl">Accept Invitation</EmailButton>

    <EHr :style="dividerStyle" />

    <EmailFallbackLink :href="inviteUrl" />
  </EmailLayout>
</template>
