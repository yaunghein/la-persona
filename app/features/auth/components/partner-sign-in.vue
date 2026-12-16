<script setup lang="ts">
defineProps<{
  partnerName: string;
  logoSrc: string;
  sending: boolean;
}>();

const email = defineModel<string>('email', { required: true });

const emit = defineEmits<{ send: [] }>();
</script>

<template>
  <div class="min-h-dvh bg-canvas px-6 pt-23 pb-12">
    <div
      class="mx-auto flex w-full max-w-120 flex-col items-center gap-13 sm:max-w-md"
    >
      <div class="flex w-full flex-col items-center gap-8">
        <div class="flex items-center justify-center gap-4">
          <UAvatar
            width="104"
            height="104"
            :src="logoSrc"
            :alt="partnerName"
            icon="i-lucide-users"
            :ui="{ root: 'size-13 bg-white', icon: 'size-6 text-subtle' }"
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
    </div>
  </div>
</template>
