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
    :preview="`You're invited to administer ${organizationName} on LA PERSONA`"
  >
    <EText :style="titleStyle">YOU'RE&nbsp;INVITED</EText>
    <EText :style="bodyStyle">
      You've been invited to
      <strong>{{ organizationName }}</strong> on
      <strong>LA&nbsp;PERSONA</strong> as company&nbsp;admin.
    </EText>

    <EText :style="sectionTitleStyle"
      >AS THE <strong>COMPANY&nbsp;ADMIN</strong></EText
    >
    <EmailList
      :items="[
        'Share your own company\u00A0card',
        'Manage cards and teams for your\u00A0staff',
        'See every contact your team\u00A0collects',
        'Track views and contacts in\u00A0analytics',
      ]"
    />

    <EmailButton :href="inviteUrl">Accept Invitation</EmailButton>

    <EHr :style="dividerStyle" />

    <EmailFallbackLink :href="inviteUrl" />
  </EmailLayout>
</template>
