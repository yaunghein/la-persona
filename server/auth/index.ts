import { betterAuth } from 'better-auth';
import { magicLink, admin, organization } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { db } from '../db';
import { env } from '~~/env';
import {
  organizationAccessControl,
  organizationRoles,
} from '~~/shared/permissions/organization';
import {
  platformAccessControl,
  platformRoles,
} from '~~/shared/permissions/platform';
import {
  findAnyOrganization,
  findPersonalOrganization,
} from '~~/server/features/auth/account.repository';
import { provisionPersonalOrganization } from '~~/server/features/auth/account.service';
import { findSignInPartner } from '~~/server/features/auth/sign-in-partner.service';
import { findOrganizationById } from '~~/server/features/organization/community.repository';
import { findPublicEventById } from '~~/server/features/event/event.repository';
import { firstName } from '~~/server/features/event/event-email-content';
import { sendEmail } from '~~/server/lib/mailer';
import {
  organizationSender,
  PLATFORM_SENDER,
} from '~~/server/lib/email-sender';
import { emailBrand } from '~~/shared/utils/email-brand';
import { ROUTES } from '~~/shared/utils/routes';

const socialProviders: {
  github?: { clientId: string; clientSecret: string };
  google?: {
    clientId: string;
    clientSecret: string;
    accessType: 'offline';
  };
  linkedin?: { clientId: string; clientSecret: string };
} = {};

if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
  };
}

if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    // Google Calendar sync needs a refresh token; access tokens expire after an hour.
    accessType: 'offline',
  };
}

if (env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET) {
  socialProviders.linkedin = {
    clientId: env.LINKEDIN_CLIENT_ID,
    clientSecret: env.LINKEDIN_CLIENT_SECRET,
  };
}

export const auth = betterAuth({
  baseURL: env.BASE_URL,
  database: drizzleAdapter(db, {
    provider: 'pg',
  }),
  socialProviders,
  // Unset keeps better-auth's default: on in production, off in dev.
  rateLimit: env.DISABLE_RATE_LIMITS ? { enabled: false } : undefined,
  plugins: [
    magicLink({
      expiresIn: 60 * 30,
      // Library default is 5 per minute per IP, which stalls a walk-in queue on venue Wi-Fi.
      rateLimit: { window: 60, max: 30 },
      sendMagicLink: async ({ email, url }, ctx) => {
        const callbackURL = String(ctx?.body?.callbackURL ?? '');
        // A link back to an event page confirms the form sent there.
        const eventId = callbackURL.match(/^\/events\/([^/?#]+)/)?.[1];
        const row = eventId ? await findPublicEventById(eventId) : null;
        if (row) {
          const organizer = await findOrganizationById(
            row.event.organizationId
          );
          await sendEmail({
            to: [email],
            fromName: organizationSender({
              name: row.organizationName,
              type: 'community',
            }),
            subject: `Confirm your registration for ${row.event.title}`,
            html: await renderEmailComponent('MagicLink', {
              url,
              eventTitle: row.event.title,
              recipientName: firstName(null, String(ctx?.body?.name ?? '')),
              brand: emailBrand(organizer),
              reason: `You received this because someone registered for ${row.event.title} with this email. If this wasn't you, you can safely ignore\u00a0it.`,
            }),
          });
          return;
        }

        // A community or company sign-in speaks for it. Only the Join button
        // on a community's public page signs in back to that page.
        const partner = await findSignInPartner(callbackURL);
        const isJoining = !!partner && callbackURL.startsWith('/community/');
        await sendEmail({
          to: [email],
          fromName: partner ? organizationSender(partner) : PLATFORM_SENDER,
          subject: !partner
            ? 'Your sign-in link'
            : isJoining
              ? `Join ${partner.name} on LA PERSONA`
              : `Sign in to ${partner.name}`,
          html: await renderEmailComponent('MagicLink', {
            url,
            partnerName: partner?.name,
            isJoining,
            brand: emailBrand(partner),
            reason: `You received this because someone tried to ${isJoining ? `join ${partner?.name}` : 'sign in to LA PERSONA'} with this email. If this wasn't you, you can safely ignore\u00a0it.`,
          }),
        });
      },
    }),
    admin({
      ac: platformAccessControl,
      roles: platformRoles,
    }),
    organization({
      ac: organizationAccessControl,
      roles: organizationRoles,
      creatorRole: 'admin',
      membershipLimit: 5000,
      invitationLimit: 500,
      // Organizations are provisioned by the app (personal on sign-up, communities by Thakhin).
      allowUserToCreateOrganization: false,
      disableOrganizationDeletion: true,
      organizationHooks: {
        // Admins are only ever assigned by Thakhin; never through a role change.
        beforeUpdateMemberRole: async ({ newRole }) => {
          if (newRole.split(',').includes('admin')) {
            throw new APIError('FORBIDDEN', {
              message: 'The organizer role cannot be granted by a role change.',
            });
          }
        },
      },
      schema: {
        organization: {
          additionalFields: {
            type: {
              type: 'string',
              required: true,
              defaultValue: 'personal',
              input: false,
            },
          },
        },
        invitation: {
          additionalFields: {
            cardId: {
              type: 'string',
              required: false,
              input: false,
            },
          },
        },
      },
      sendInvitationEmail: async ({
        email,
        id,
        role,
        organization: invitedOrg,
        inviter,
      }) => {
        const isVolunteer = role === 'volunteer';
        const inviterName = inviter.user.name || 'A community organizer';
        // better-auth's organization object doesn't type our `type` field.
        const sender = (await findOrganizationById(invitedOrg.id)) ?? {
          name: invitedOrg.name,
          type: 'community' as const,
          logo: null,
          brandColor: null,
        };
        await sendEmail({
          to: [email],
          fromName: organizationSender(sender),
          subject: isVolunteer
            ? `${inviterName} invited you to volunteer with ${invitedOrg.name}`
            : `${inviterName} invited you to join ${invitedOrg.name}`,
          html: await renderEmailComponent(
            isVolunteer
              ? 'CommunityVolunteerInvitation'
              : 'CommunityInvitation',
            {
              inviterName,
              organizationName: invitedOrg.name,
              inviteUrl: `${env.BASE_URL}${ROUTES.INVITE.COMMUNITY_ACCEPT(id)}`,
              brand: emailBrand(sender),
              reason: `You received this because ${inviterName} invited this email to ${invitedOrg.name}.`,
            }
          ),
        });
      },
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const hasImage = Boolean(user.image?.trim());
          const hasName = Boolean(user.name?.trim());

          return {
            data: {
              ...user,
              image: hasImage
                ? user.image
                : `https://avatar.vercel.sh/${encodeURIComponent(user.email)}`,
              name: hasName
                ? user.name
                : user.email.split('@')[0]?.trim() || 'User',
            },
          };
        },
        after: async (user) => {
          await provisionPersonalOrganization(user);
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const organization =
            (await findPersonalOrganization(session.userId)) ||
            (await findAnyOrganization(session.userId));
          return {
            data: {
              ...session,
              activeOrganizationId: organization?.id,
            },
          };
        },
      },
    },
  },
});
