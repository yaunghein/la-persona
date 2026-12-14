<script setup lang="ts">
import EmailButton from './components/EmailButton.vue';
import EmailFallbackLink from './components/EmailFallbackLink.vue';
import EmailLayout from './components/EmailLayout.vue';
import EmailList from './components/EmailList.vue';
import {
  bodyStyle,
  noteStyle,
  noWidows,
  titleStyle,
} from './components/email-styles';

// With `eventTitle`, the link confirms an event form sent before signing in.
defineProps<{ url: string; eventTitle?: string; recipientName?: string }>();
</script>

<template>
  <EmailLayout
    v-if="eventTitle"
    :preview="`Verify your email to register for ${eventTitle}`"
  >
    <EText v-if="recipientName" :style="bodyStyle">
      Hi&nbsp;{{ recipientName }},
    </EText>
    <EText :style="bodyStyle">
      {{
        noWidows(
          `Please verify your email address to complete your registration for ${eventTitle} and access your La Persona account.`
        )
      }}
    </EText>
    <EText :style="bodyStyle">With your account, you can:</EText>
    <EmailList
      :items="[
        'Manage your contact information.',
        'Find and connect with other participants.',
        'Keep track of the connections you make.',
      ]"
    />
    <EText :style="bodyStyle">Click below to get&nbsp;started.</EText>
    <EmailButton :href="url">Verify My Email</EmailButton>
    <EText :style="noteStyle">This link expires in 30&nbsp;minutes.</EText>
    <EmailFallbackLink :href="url" />
  </EmailLayout>

  <EmailLayout v-else preview="Your secure sign-in link for LA PERSONA">
    <EText :style="titleStyle">Sign in to LA&nbsp;PERSONA</EText>
    <EText :style="bodyStyle">
      Tap the button below to sign in securely. No password&nbsp;needed.
    </EText>
    <EmailButton :href="url">Sign In to LA PERSONA</EmailButton>
    <EText :style="noteStyle">This link expires in 30&nbsp;minutes.</EText>
    <EmailFallbackLink :href="url" />
  </EmailLayout>
</template>
