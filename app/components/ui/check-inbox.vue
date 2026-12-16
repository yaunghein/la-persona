<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    /** When the last link went out (ms); starts the resend cooldown. */
    sentAt: number;
    sending: boolean;
    canResend?: boolean;
  }>(),
  { canResend: true }
);

const emit = defineEmits<{
  resend: [];
}>();

const RESEND_AFTER_SECONDS = 60;

const now = useNow({ interval: 1000 });
// `now` ticks once a second, so right after sending it can still be behind `sentAt`.
const resendIn = computed(() => {
  const elapsed = Math.max(0, now.value.getTime() - props.sentAt);
  return Math.max(0, RESEND_AFTER_SECONDS - Math.floor(elapsed / 1000));
});
const resendLabel = computed(
  () => `0:${String(resendIn.value).padStart(2, '0')}`
);

function resend() {
  if (props.sending || resendIn.value > 0) return;
  emit('resend');
}
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-120 flex-col gap-8 px-6 pt-16 pb-8 sm:max-w-md"
  >
    <header class="flex flex-col gap-4">
      <h1
        class="max-w-53 text-[1.75rem] font-medium leading-tight tracking-[0.175rem] uppercase text-ink"
      >
        Check your inbox
      </h1>
      <p class="text-sm leading-normal text-subtle">
        We've sent a verification link to your email&nbsp;address.
      </p>
    </header>
    <div class="mt-1 flex h-34 items-center justify-center rounded-2xl bg-line">
      <IconInbox class="size-13.5 text-ink" />
    </div>
    <div class="flex flex-col gap-3 text-sm leading-normal">
      <p class="text-ink">What to do next</p>
      <ol class="text-subtle">
        <li>1. Open your email inbox.</li>
        <li>2. Find the email from La Persona.</li>
        <li>3. Click the Verify My Email&nbsp;button.</li>
      </ol>
    </div>
    <div class="flex flex-col gap-6">
      <p class="text-sm leading-normal text-subtle">
        Can't find the email? Check your spam folder&nbsp;too.
      </p>
      <div class="flex flex-col items-center gap-3">
        <UButton
          label="Resend Verification Email"
          color="neutral"
          variant="soft"
          block
          :loading="sending"
          :disabled="resendIn > 0 || !canResend"
          class="h-13 cursor-pointer justify-center rounded-full border-[0.5px] border-ink/10 bg-raised px-5 text-sm font-medium text-ink hover:bg-raised/80 disabled:bg-raised disabled:opacity-50"
          @click="resend"
        />
        <p v-if="resendIn > 0" class="text-xs text-subtle">
          You can resend in {{ resendLabel }}
        </p>
      </div>
      <slot />
    </div>
  </div>
</template>
