import posthog from 'posthog-js';
import { createAuthClient } from 'better-auth/vue';
import {
  magicLinkClient,
  adminClient,
  organizationClient,
  inferOrgAdditionalFields,
} from 'better-auth/client/plugins';
import {
  organizationAccessControl,
  organizationRoles,
} from '~~/shared/permissions/organization';
import { getSafeInternalPath } from '~~/shared/utils/safe-redirect';
import { ROUTES } from '~~/shared/utils/routes';

export const authClient = createAuthClient({
  plugins: [
    magicLinkClient(),
    adminClient(),
    organizationClient({
      ac: organizationAccessControl,
      roles: organizationRoles,
      schema: inferOrgAdditionalFields({
        organization: {
          additionalFields: {
            type: {
              type: 'string',
            },
          },
        },
      }),
    }),
  ],
});

type SocialProvider = 'google' | 'linkedin' | 'github';

function getAuthRedirectTo() {
  return (
    getSafeInternalPath(useRoute().query.redirectTo, ROUTES.PLATFORM.ROOT) ||
    ROUTES.PLATFORM.ROOT
  );
}

function getAuthCallbackURL() {
  return getAuthRedirectTo();
}

function getAuthErrorCallbackURL() {
  const redirectTo = getAuthRedirectTo();
  if (redirectTo === ROUTES.PLATFORM.ROOT) {
    return ROUTES.SIGN_IN;
  }

  return `${ROUTES.SIGN_IN}?redirectTo=${encodeURIComponent(redirectTo)}`;
}

export const signInWithSocial = async (provider: SocialProvider) => {
  await authClient.signIn.social({
    provider,
    callbackURL: getAuthCallbackURL(),
    newUserCallbackURL: getAuthCallbackURL(),
    errorCallbackURL: getAuthErrorCallbackURL(),
  });
};

export const signInWithGoogle = async () => signInWithSocial('google');
export const signInWithLinkedIn = async () => signInWithSocial('linkedin');

export const signInWithMagicLink = async (email: string, name?: string) => {
  return await authClient.signIn.magicLink({
    email,
    name,
    callbackURL: getAuthCallbackURL(),
    errorCallbackURL: getAuthErrorCallbackURL(),
    newUserCallbackURL: getAuthCallbackURL(),
  });
};

export const signOut = async () => {
  const route = useRoute();
  await authClient.signOut({
    fetchOptions: {
      onSuccess: () => {
        clearFormDrafts();
        // Unlinks this browser from the user, so the next person to sign in on
        // it gets their own PostHog profile.
        if (posthog.__loaded) posthog.reset();
        // A full reload, not navigateTo: the cached session would otherwise make
        // the sign-in guard bounce back to /platform, and it drops cached user data.
        reloadNuxtApp({
          path: `${ROUTES.SIGN_IN}?redirectTo=${encodeURIComponent(route.fullPath)}`,
        });
      },
    },
  });
};
