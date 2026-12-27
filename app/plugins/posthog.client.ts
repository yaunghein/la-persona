import posthog from 'posthog-js';
import { env } from '~~/env';

// Replays show the app's own text and hide personal data where it is marked:
// data-ph-mask on an element, data-ph-mask-rows on a UTable (body rows only),
// or the ph-mask class (for portalled text such as a tooltip's `ui.text`).
const PRIVATE_TEXT = '[data-ph-mask], [data-ph-mask-rows] tbody, .ph-mask';

// A safety net for unmarked screens: anything shaped like an email or a phone
// number (Myanmar numbers start with 0 or +) is hidden wherever it appears.
const EMAIL_OR_PHONE = /[^\s@]+@[^\s@]+\.[^\s@]+|(?:\+|\b0)\d[\d\s-]{6,}\d/g;

// Pages with no personal data, so replays also show their images and alt text.
// Elsewhere images are blank: photos and logos are not marked one by one.
const MARKETING_PATHS = new Set(['/', '/trust', '/privacy-policy', '/sign-in']);

const hideText = (text: string) => text.replace(/\S/g, '*');

// Invite, join and unsubscribe tokens in a URL act as credentials; keep them
// out of PostHog's pageviews, replay URLs and network log.
const TOKEN_IN_PATH =
  /\/(join|join-links|event-join-links|invite\/card|accept|unsubscribe(?:\/announcements)?|opportunity-email-opt-outs|announcement-opt-outs)\/[^/?#]+/g;
const TOKEN_IN_QUERY = /([?&][^=&#]*token=)[^&#]+/gi;

const redactTokens = (url: string) =>
  url.replace(TOKEN_IN_PATH, '/$1/:token').replace(TOKEN_IN_QUERY, '$1:token');

const redactProperties = (properties?: Record<string, unknown>) => {
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (typeof value === 'string') properties![key] = redactTokens(value);
  }
};

export default defineNuxtPlugin(async () => {
  // Only the production Railway environment sets the key.
  if (!env.POSTHOG_KEY) return;

  const route = useRoute();
  const router = useRouter();
  const isMarketingPage = () =>
    MARKETING_PATHS.has(router.currentRoute.value.path);
  const isRecorded = (path: string) => !path.startsWith('/thakhin');

  posthog.init(env.POSTHOG_KEY, {
    api_host: 'https://us.i.posthog.com',
    defaults: '2026-08-30',
    disable_session_recording: !isRecorded(route.path),
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
      maskTextFn: (text, element) =>
        element?.closest(PRIVATE_TEXT)
          ? hideText(text)
          : text.replace(EMAIL_OR_PHONE, hideText),
      maskAttributeFn: (name, value, element) => {
        if (name === 'href' && /^(mailto|tel):/i.test(value)) return '';
        if (isMarketingPage()) return value;
        // Blanking an image makes the player show its alt text, which is often
        // a person's name, so alt, title and aria-label are masked as well.
        if (['alt', 'title', 'aria-label'].includes(name)) return '';
        const isMedia = ['IMG', 'SOURCE', 'VIDEO'].includes(
          element?.tagName ?? ''
        );
        return isMedia && ['src', 'srcset', 'poster'].includes(name)
          ? ''
          : value;
      },
      maskCapturedNetworkRequestFn: (request) => {
        request.name = redactTokens(request.name);
        return request;
      },
      captureJsonLd: false,
    },
    before_send: (event) => {
      if (!event) return event;
      redactProperties(event.properties);
      redactProperties(event.$set);
      redactProperties(event.$set_once);
      return event;
    },
  });

  router.afterEach((to) => {
    const isRecording = posthog.sessionRecordingStarted();
    if (isRecorded(to.path) && !isRecording) posthog.startSessionRecording();
    if (!isRecorded(to.path) && isRecording) posthog.stopSessionRecording();
  });

  const { data: session } = await authClient.useSession(useFetch);
  watch(
    session,
    (current) => {
      if (!current?.user) return;
      posthog.identify(current.user.id, {
        email: current.user.email,
        name: current.user.name,
        active_organization_id: current.session.activeOrganizationId ?? null,
      });
    },
    { immediate: true }
  );
});
