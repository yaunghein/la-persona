import posthog from 'posthog-js';
import { env } from '~~/env';

// Pages with no personal data, so replays show their text and images. Every
// other page masks both (fail-closed): cards, events, forms, community pages
// and the platform all show names, emails, phones or photos.
const UNMASKED_PATHS = new Set(['/', '/trust', '/privacy-policy', '/sign-in']);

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
  const isMasked = () => !UNMASKED_PATHS.has(router.currentRoute.value.path);
  const isRecorded = (path: string) => !path.startsWith('/thakhin');

  posthog.init(env.POSTHOG_KEY, {
    api_host: 'https://us.i.posthog.com',
    defaults: '2026-08-30',
    disable_session_recording: !isRecorded(route.path),
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
      maskTextFn: (text) => (isMasked() ? text.replace(/\S/g, '*') : text),
      maskAttributeFn: (name, value, element) =>
        isMasked() &&
        (name === 'src' || name === 'srcset' || name === 'poster') &&
        ['IMG', 'SOURCE', 'VIDEO'].includes(element?.tagName ?? '')
          ? ''
          : value,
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
