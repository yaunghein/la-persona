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

defineProps<{ inviteUrl: string }>();
</script>

<template>
  <EmailLayout preview="Your LA PERSONA digital card is ready to claim">
    <EText :style="titleStyle">YOUR CARD IS&nbsp;READY</EText>
    <EText :style="bodyStyle">
      Your <strong>LA&nbsp;PERSONA</strong> digital card has been prepared for
      you. Accept the invitation to claim it and finish setting up
      your&nbsp;profile.
    </EText>

    <EText :style="sectionTitleStyle">WHAT YOU&nbsp;<strong>GET</strong></EText>
    <EmailList
      :items="[
        'A premium 3D digital card',
        'Effortless contact exchange',
        'Details that are always up to\u00A0date',
      ]"
    />

    <EmailButton :href="inviteUrl">Accept Invitation</EmailButton>

    <EHr :style="dividerStyle" />

    <EmailFallbackLink :href="inviteUrl" />
  </EmailLayout>
</template>
