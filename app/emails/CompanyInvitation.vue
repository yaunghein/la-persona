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
    :preview="`You're invited to join ${organizationName} on LA PERSONA`"
  >
    <EText :style="titleStyle">YOU'RE INVITED</EText>
    <EText :style="bodyStyle">
      <strong>{{ organizationName }}</strong> has set up your company card on
      <strong>LA&nbsp;PERSONA</strong>.
    </EText>

    <EText :style="sectionTitleStyle"
      >AS A <strong>TEAM&nbsp;MEMBER</strong></EText
    >
    <EmailList
      :items="[
        'Get your company\u00A0card',
        'Share it with a tap or QR\u00A0code',
        'Keep every contact you meet in one\u00A0place',
      ]"
    />

    <EmailButton :href="inviteUrl">Accept Invitation</EmailButton>

    <EHr :style="dividerStyle" />

    <EmailFallbackLink :href="inviteUrl" />
  </EmailLayout>
</template>
