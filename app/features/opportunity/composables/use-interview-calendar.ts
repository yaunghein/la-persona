import { env } from '~~/env';
import {
  GOOGLE_CALENDAR_QUERY_KEY,
  GOOGLE_CALENDAR_SCOPE,
} from '~~/shared/constants/google-calendar';

/**
 * "Add to Google Calendar" for the member's interview, with the same Google
 * consent round trip as events: consent returns to this page with
 * `?calendar=add`, and the add resumes once the application has loaded.
 */
export function useInterviewCalendar(
  applicationId: MaybeRefOrGetter<string | null>
) {
  const toast = useToast();
  const route = useRoute();
  const router = useRouter();
  const isAdding = ref(false);
  const isEnabled = computed(() => env.GOOGLE_CALENDAR_ENABLED);
  let consentState = route.query[GOOGLE_CALENDAR_QUERY_KEY];

  function returnUrl(state: 'add' | 'error') {
    return `${route.path}?${GOOGLE_CALENDAR_QUERY_KEY}=${state}`;
  }

  async function add(options: { afterConsent?: boolean } = {}) {
    const id = toValue(applicationId);
    if (!id || isAdding.value) return;
    isAdding.value = true;
    let redirecting = false;
    try {
      const result = await addInterviewToGoogleCalendar(id);
      if (result.status === 'consent_required') {
        if (options.afterConsent) {
          toast.add({
            title: 'Calendar access not granted',
            description:
              'Allow LA PERSONA to add events to your Google Calendar and try again.',
            color: 'error',
          });
          return;
        }
        redirecting = true;
        const { error } = await authClient.linkSocial({
          provider: 'google',
          scopes: [GOOGLE_CALENDAR_SCOPE],
          callbackURL: returnUrl('add'),
          errorCallbackURL: returnUrl('error'),
        });
        if (error) throw new Error(error.message || 'Could not open Google.');
        return;
      }
      toast.add({
        title:
          result.status === 'updated'
            ? 'Google Calendar updated'
            : 'Added to Google Calendar',
        description: 'Your interview is on your Google Calendar.',
        color: 'success',
        actions: result.htmlLink
          ? [
              {
                label: 'Open',
                color: 'neutral',
                variant: 'outline',
                to: result.htmlLink,
                target: '_blank',
              },
            ]
          : undefined,
      });
    } catch (error) {
      redirecting = false;
      toast.add({
        title: 'Could not add to Google Calendar',
        description: apiErrorMessage(error),
        color: 'error',
      });
    } finally {
      if (!redirecting) isAdding.value = false;
    }
  }

  watch(
    () => toValue(applicationId),
    (id) => {
      if (!import.meta.client || !id || !consentState) return;
      if (consentState === 'add') {
        void add({ afterConsent: true });
      } else {
        toast.add({
          title: 'Could not connect Google Calendar',
          description: 'Google sign-in was cancelled or failed. Try again.',
          color: 'error',
        });
      }
      consentState = undefined;
      const query = { ...route.query };
      delete query[GOOGLE_CALENDAR_QUERY_KEY];
      delete query.error;
      delete query.error_description;
      router.replace({ path: route.path, query });
    },
    { immediate: true }
  );

  return { isEnabled, isAdding, add };
}
