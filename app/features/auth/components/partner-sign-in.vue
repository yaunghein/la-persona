<script setup lang="ts">
defineProps<{
  partnerName: string;
  logoSrc: string | null;
  sending: boolean;
  googleSigningIn: boolean;
  linkedInSigningIn: boolean;
}>();

const email = defineModel<string>('email', { required: true });

const emit = defineEmits<{ send: []; google: []; linkedin: [] }>();
</script>

<template>
  <div class="min-h-dvh bg-canvas px-6 pt-23 pb-12">
    <div
      class="mx-auto flex w-full max-w-120 flex-col items-center gap-13 sm:max-w-md"
    >
      <div class="flex w-full flex-col items-center gap-8">
        <div class="flex items-center justify-center gap-4">
          <UiAvatar
            :name="partnerName"
            :src="logoSrc"
            :size="64"
            shape="team"
            class="bg-white"
          />
          <UIcon
            name="i-material-symbols:close"
            class="size-4 text-subtle"
            aria-hidden="true"
          />
          <span
            class="flex size-13 items-center justify-center rounded-full bg-white text-dark"
          >
            <IconLpMonogram aria-label="LA PERSONA" role="img" />
          </span>
        </div>
        <div class="flex flex-col items-center gap-4 text-center">
          <h1
            class="text-[2rem] font-normal leading-tight tracking-widest uppercase text-ink"
          >
            Welcome
          </h1>
          <p class="text-sm leading-normal text-subtle">
            <span class="text-ink">{{ partnerName }}</span> partners with La
            Persona to<br />
            help you manage your digital card and stay&nbsp;connected.
          </p>
        </div>
      </div>

      <div class="flex w-full flex-col gap-4">
        <form
          class="flex w-full flex-col items-center gap-4"
          novalidate
          @submit.prevent="emit('send')"
        >
          <div class="flex w-full flex-col gap-3">
            <div class="flex flex-col gap-1 text-sm leading-normal">
              <label for="partner-sign-in-email" class="text-ink">
                Sign in to continue
              </label>
              <p id="partner-sign-in-hint" class="text-subtle">
                Enter your email and we'll send you a verification&nbsp;link.
              </p>
            </div>
            <UInput
              id="partner-sign-in-email"
              v-model="email"
              type="email"
              autocomplete="email"
              placeholder="john@gmail.com"
              aria-describedby="partner-sign-in-hint"
              size="xl"
              class="w-full"
              :ui="{
                base: 'h-13 rounded-[4px] border border-line bg-raised px-4 text-sm text-ink placeholder:text-ink/50',
              }"
            />
          </div>
          <UButton
            type="submit"
            color="neutral"
            block
            :disabled="sending"
            class="h-10 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90 disabled:bg-ink"
          >
            <!-- The spinner hangs off the label's left, so the label never moves. -->
            <span class="relative">
              <UIcon
                v-if="sending"
                name="i-lucide-loader-circle"
                class="absolute top-1/2 right-full mr-2 size-4 -translate-y-1/2 animate-spin"
              />
              Send Verification Email
            </span>
          </UButton>
        </form>

        <div class="flex items-center gap-2">
          <div class="h-px flex-1 bg-line" />
          <span class="px-2 text-sm leading-5.25 text-subtle">or</span>
          <div class="h-px flex-1 bg-line" />
        </div>
        <UButton
          block
          color="neutral"
          :loading="googleSigningIn"
          class="h-10 justify-center rounded-full bg-ink text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('google')"
        >
          <template #leading>
            <UIcon name="i-simple-icons-google" class="size-[0.9rem]" />
          </template>
          Continue with Google
        </UButton>
        <UButton
          block
          color="neutral"
          :loading="linkedInSigningIn"
          class="h-10 justify-center rounded-full bg-ink text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('linkedin')"
        >
          <template #leading>
            <UIcon name="i-simple-icons-linkedin" class="size-4" />
          </template>
          Continue with LinkedIn
        </UButton>
      </div>
    </div>
  </div>
</template>
