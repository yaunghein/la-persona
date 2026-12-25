<script setup lang="ts">
definePageMeta({
  colorMode: 'dark',
});

usePageSeo({
  title: 'Sign In - LA PERSONA',
  description:
    'Sign in to LA PERSONA to manage your digital business card, contacts, and community events.',
});

import { Application } from '@splinetool/runtime';
import { z } from 'zod';
import type { SignInPartner } from '~~/shared/contracts/auth';
import { getSafeInternalPath } from '~~/shared/utils/safe-redirect';

const toast = useToast();
const route = useRoute();

// Signing in for a community page (emails, invites, deep links) shows that
// community's co-branded screen; anything else keeps the default one.
const returnPath = getSafeInternalPath(route.query.redirectTo) || '';
const { data: partner } = await useFetch<SignInPartner>(
  '/api/public/sign-in-partner',
  { query: { path: returnPath }, immediate: !!returnPath }
);
const loading = ref(false);
const email = ref('');

const { data: inviteeEmail } = useInviteeEmailQuery(
  () => getSafeInternalPath(route.query.redirectTo) || ''
);
watch(
  inviteeEmail,
  (value) => {
    if (value && !email.value) email.value = value;
  },
  { immediate: true }
);
const isGoogleSigningIn = ref(false);
const isLinkedInSigningIn = ref(false);
const isMagicLinkSending = ref(false);
const magicLinkSentAt = ref(0);

watch(
  () => route.query.error,
  (authError) => {
    if (authError === 'EXPIRED_TOKEN') {
      toast.add({
        title: 'Magic link expired',
        description: 'Please request a new sign-in link to continue.',
        color: 'warning',
      });
      return;
    }

    if (typeof authError === 'string' && authError) {
      toast.add({
        title: 'Sign-in failed',
        description: 'Please try signing in again.',
        color: 'error',
      });
    }
  },
  { immediate: true }
);

onMounted(async () => {
  if (partner.value) {
    // Visitors often arrive here right after answering one of the partner's forms.
    if (!email.value) email.value = recallSignInEmail();
    return;
  }
  loading.value = true;
  const canvas = document.querySelector('#login-spline') as HTMLCanvasElement;
  const spline = new Application(canvas);
  spline.load(
    'https://prod.spline.design/szr0-6Srx9EJxnil/scene.splinecode' +
      `?v=${new Date().getTime()}`
  );
});

const onGoogle = async () => {
  isGoogleSigningIn.value = true;
  try {
    await signInWithGoogle();
  } catch (error) {
    toast.add({
      title: 'Sign-in failed',
      description:
        (error instanceof Error && error.message) ||
        'Could not continue with Google login. Please try again.',
      color: 'error',
    });
  } finally {
    isGoogleSigningIn.value = false;
  }
};

const onLinkedIn = async () => {
  isLinkedInSigningIn.value = true;
  try {
    await signInWithLinkedIn();
  } catch (error) {
    toast.add({
      title: 'Sign-in failed',
      description:
        (error instanceof Error && error.message) ||
        'Could not continue with LinkedIn login. Please try again.',
      color: 'error',
    });
  } finally {
    isLinkedInSigningIn.value = false;
  }
};

const onMagicLink = async () => {
  const normalizedEmail = email.value.trim().toLowerCase();
  if (!normalizedEmail) {
    toast.add({
      title: 'Email required',
      description: 'Enter your email and we will send you a sign-in\u00a0link.',
      color: 'warning',
    });
    return;
  }
  if (!z.email().safeParse(normalizedEmail).success) {
    toast.add({
      title: 'Invalid email',
      description: 'Enter a valid email address, like\u00a0name@example.com.',
      color: 'warning',
    });
    return;
  }

  isMagicLinkSending.value = true;
  try {
    const { error } = await signInWithMagicLink(normalizedEmail);
    if (error) {
      toast.add({
        title: "Couldn't send the link",
        description:
          error.message || 'Check your email address and try\u00a0again.',
        color: 'error',
      });
      return;
    }

    // The partner screen moves on to its own "Check your inbox" step.
    if (partner.value) {
      if (magicLinkSentAt.value) {
        toast.add({ title: 'Link sent again', color: 'success' });
      }
      magicLinkSentAt.value = Date.now();
      return;
    }

    toast.add({
      title: 'Check your inbox',
      description: `We sent a sign-in link to ${normalizedEmail}. It expires in 30\u00a0minutes.`,
      color: 'success',
    });
  } catch (error) {
    toast.add({
      title: "Couldn't send the link",
      description:
        (error instanceof Error && error.message) ||
        'Check your email address and try\u00a0again.',
      color: 'error',
    });
  } finally {
    isMagicLinkSending.value = false;
  }
};
</script>

<template>
  <div v-if="partner && magicLinkSentAt" class="min-h-dvh bg-canvas">
    <UiCheckInbox
      :sent-at="magicLinkSentAt"
      :sending="isMagicLinkSending"
      @resend="onMagicLink"
    />
  </div>
  <AuthPartnerSignIn
    v-else-if="partner"
    v-model:email="email"
    :partner-name="partner.name"
    :logo-src="communityLogoSrc(partner.logoUrl)"
    :sending="isMagicLinkSending"
    :google-signing-in="isGoogleSigningIn"
    :linked-in-signing-in="isLinkedInSigningIn"
    @send="onMagicLink"
    @google="onGoogle"
    @linkedin="onLinkedIn"
  />
  <div v-else class="min-h-screen bg-canvas">
    <div class="mx-auto flex min-h-screen flex-col sm:flex-row p-4 sm:p-0">
      <div
        class="w-full sm:w-1/2 bg-canvas relative overflow-hidden min-h-[28dvh] flex-1 sm:flex-none sm:min-h-full"
      >
        <canvas
          id="login-spline"
          class="h-full w-full absolute inset-0 scale-120 sm:scale-100"
        ></canvas>
      </div>

      <div
        class="relative w-full sm:w-1/2 flex items-center justify-center bg-surface px-6 py-10 sm:py-16 min-h-[58dvh] sm:min-h-full rounded-lg sm:rounded-none"
      >
        <div class="w-full max-w-121.25 space-y-8 mb-12">
          <div class="mx-auto max-w-63.5 space-y-6 text-center">
            <h1
              class="text-[1.75rem] font-medium leading-none tracking-widest text-ink uppercase"
            >
              Sign In
            </h1>
            <p class="text-sm leading-5.25 text-muted">
              Access your cards, manage your contacts, and update your presence.
            </p>
          </div>

          <div class="space-y-4">
            <UButton
              block
              color="neutral"
              :loading="isGoogleSigningIn"
              class="h-10 text-sm justify-center rounded-full bg-ink font-medium text-ink-inverse hover:bg-ink/90"
              @click="onGoogle"
            >
              <template #leading>
                <UIcon name="i-simple-icons-google" class="size-[0.9rem]" />
              </template>
              Continue with Google
            </UButton>

            <UButton
              block
              color="neutral"
              :loading="isLinkedInSigningIn"
              class="h-10 text-sm justify-center rounded-full bg-ink font-medium text-ink-inverse hover:bg-ink/90"
              @click="onLinkedIn"
            >
              <template #leading>
                <UIcon name="i-simple-icons-linkedin" class="size-4" />
              </template>
              Continue with LinkedIn
            </UButton>
          </div>

          <div class="flex items-center gap-2">
            <div class="h-px flex-1 bg-line" />
            <span class="px-2 text-sm leading-5.25 text-subtle">or</span>
            <div class="h-px flex-1 bg-line" />
          </div>

          <form class="space-y-4" novalidate @submit.prevent="onMagicLink">
            <UFormField
              label="Email"
              name="email"
              class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
            >
              <UInput
                v-model="email"
                type="email"
                size="xl"
                class="w-full"
                :ui="{
                  base: 'h-11.75 rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
                }"
              />
            </UFormField>

            <UButton
              block
              color="neutral"
              type="submit"
              icon="i-lucide-sparkles"
              :loading="isMagicLinkSending"
              class="h-10 text-sm justify-center rounded-full bg-ink font-medium text-ink-inverse hover:bg-ink/90"
              :ui="{ leadingIcon: 'size-4' }"
            >
              Send Magic Link
            </UButton>
          </form>
        </div>

        <p
          class="absolute bottom-6 left-1/2 w-full text-xs max-w-121.25 -translate-x-1/2 px-6 text-center sm:text-sm leading-5.25 text-subtle"
        >
          By continuing, you agree to La Persona's
          <NuxtLink href="/privacy-policy" class="underline underline-offset-2">
            Terms and Privacy Policy
          </NuxtLink>
          .
        </p>
      </div>
    </div>
  </div>
</template>
