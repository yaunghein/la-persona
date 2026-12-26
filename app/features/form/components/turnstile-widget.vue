<script setup lang="ts">
import { env } from '~~/env';

type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

const props = defineProps<{
  /** Stays hidden unless Cloudflare needs the visitor to click (e.g. a resend button). */
  interactionOnly?: boolean;
}>();

/** The current one-time token; `null` until the check passes, or once it expires. */
const token = defineModel<string | null>({ default: null });

const container = ref<HTMLElement>();
const isUnavailable = ref(false);
const colorMode = useColorMode();
const pageMode = usePageMode();
let turnstile: Turnstile | undefined;
let widgetId: string | undefined;

function loadTurnstile() {
  const loaded = (window as { turnstile?: Turnstile }).turnstile;
  if (loaded) return Promise.resolve(loaded);
  return new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () =>
      resolve((window as { turnstile?: Turnstile }).turnstile!);
    script.onerror = reject;
    document.head.append(script);
  });
}

onMounted(async () => {
  try {
    turnstile = await loadTurnstile();
  } catch {
    // Usually an ad or script blocker.
    isUnavailable.value = true;
    return;
  }
  if (!container.value) return;
  widgetId = turnstile.render(container.value, {
    sitekey: env.TURNSTILE_SITE_KEY,
    theme: (pageMode.value ?? colorMode.value) === 'light' ? 'light' : 'dark',
    size: 'flexible',
    ...(props.interactionOnly && { appearance: 'interaction-only' }),
    callback: (value: string) => (token.value = value),
    'expired-callback': () => (token.value = null),
    'error-callback': () => {
      token.value = null;
    },
  });
});

onBeforeUnmount(() => {
  if (turnstile && widgetId) turnstile.remove(widgetId);
});

// A token passes the server once, so every submit attempt needs a fresh one.
defineExpose({
  reset() {
    token.value = null;
    if (turnstile && widgetId) turnstile.reset(widgetId);
  },
});
</script>

<template>
  <div class="w-full">
    <div ref="container" />
    <p v-if="isUnavailable" class="text-center text-xs text-error">
      The spam check couldn't load. Turn off content blockers or try
      another&nbsp;browser.
    </p>
  </div>
</template>
