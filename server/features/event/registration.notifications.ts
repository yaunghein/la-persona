import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { H3Event } from 'h3';
import { db } from '~~/server/db';
import { countCountedRegistrations } from '~~/server/features/event/registration.repository';
import {
  card,
  event as eventTable,
  eventRegistration,
  member,
  user,
} from '~~/server/db/schema';
import { findOrganizationById } from '~~/server/features/organization/community.repository';
import { organizationSender, personSender } from '~~/server/lib/email-sender';
import { sendEmail } from '~~/server/lib/mailer';
import { env } from '~~/env';
import { renderQrTicketPng } from '~~/server/lib/qr-ticket-renderer';
import {
  cardContactInfoUrl,
  eventJoinUrl,
  firstName,
  loadEventEmailContent,
  publicCardUrl,
  qrTicketImageUrl,
} from '~~/server/features/event/event-email-content';
import {
  emailErrorLabel,
  enrichLog,
  trackEmailSends,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import { emailBrand } from '~~/shared/utils/email-brand';
import { ROUTES } from '~~/shared/utils/routes';

const TEMPLATE = 'event_registration';
const OWNER_TEMPLATE = 'event_registration_owner';
const SPOT_OPENED_TEMPLATE = 'event_spot_opened';

type AwaitingStatus = 'pending' | 'waitlisted';

type EventRegistrationEmailParams = {
  userId: string;
  registrationId: string;
  organization: { id: string; name: string; slug: string };
  event: { id: string; title: string };
  /** Only `registered` gets the attendee QR email; the others wait for the organizer. */
  status: 'registered' | AwaitingStatus;
  notifyOwner: boolean;
};

async function buildEventRegistrationEmail(
  params: EventRegistrationEmailParams
) {
  const [account, communityCard, content, registration] = await Promise.all([
    db.query.user.findFirst({
      where: eq(user.id, params.userId),
      columns: { name: true, email: true },
    }),
    db
      .select({ slug: card.slug, firstName: card.firstName })
      .from(card)
      .where(
        and(
          eq(card.userId, params.userId),
          eq(card.organizationId, params.organization.id),
          isNull(card.removedAt)
        )
      )
      .orderBy(desc(card.createdAt))
      .limit(1)
      .then((rows) => rows[0]),
    loadEventEmailContent({
      eventId: params.event.id,
      organizationId: params.organization.id,
    }),
    db.query.eventRegistration.findFirst({
      where: eq(eventRegistration.id, params.registrationId),
      columns: { joinToken: true },
    }),
  ]);

  if (!account?.email || !communityCard || !content) return null;

  // Online events send the personal join link in place of the QR ticket.
  const joinUrl =
    content.isOnline && registration?.joinToken
      ? eventJoinUrl(params.event.id, registration.joinToken)
      : null;
  return {
    to: account.email,
    fromName: content.fromName,
    cardSlug: communityCard.slug,
    qrBackgroundUrl: content.images.qrBackgroundUrl,
    props: {
      joinUrl,
      ...content.details,
      brand: content.brand,
      reason: `You received this because you registered for ${params.event.title}.`,
      recipientName: firstName(communityCard.firstName, account.name),
      eventTitle: params.event.title,
      qrImageUrl: qrTicketImageUrl(communityCard.slug, content.images.version),
      contactInfoUrl: cardContactInfoUrl(
        params.organization.slug,
        communityCard.slug
      ),
    },
  };
}

async function sendAttendeeEmail(
  email: NonNullable<Awaited<ReturnType<typeof buildEventRegistrationEmail>>>
): Promise<EmailSendResult> {
  const to = [email.to];
  try {
    const [html, qrPng] = await Promise.all([
      renderEmailComponent('EventRegistration', email.props),
      email.props.joinUrl
        ? null
        : renderQrTicketPng(
            publicCardUrl(email.cardSlug),
            email.qrBackgroundUrl || undefined
          ),
    ]);
    await sendEmail({
      to,
      fromName: email.fromName,
      subject: `You're registered for ${email.props.eventTitle}`,
      html,
      attachments: qrPng
        ? [{ filename: `${email.cardSlug}-qr.png`, content: qrPng }]
        : undefined,
    });
    return { ok: true, template: TEMPLATE, to };
  } catch (error) {
    return { ok: false, template: TEMPLATE, to, error: emailErrorLabel(error) };
  }
}

/** The community's first organizer, who gets the registration heads-ups. */
async function findEventOwner(organizationId: string) {
  const [owner] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(eq(member.organizationId, organizationId), eq(member.role, 'admin'))
    )
    .orderBy(asc(member.createdAt))
    .limit(1);
  return owner ?? null;
}

async function buildOwnerEmail(params: EventRegistrationEmailParams) {
  const [owner, attendee, eventRow, registeredCount, organization] =
    await Promise.all([
      findEventOwner(params.organization.id),
      db.query.user.findFirst({
        where: eq(user.id, params.userId),
        columns: { name: true, email: true },
      }),
      db.query.event.findFirst({
        where: eq(eventTable.id, params.event.id),
        columns: { capacity: true },
      }),
      countCountedRegistrations(params.event.id),
      findOrganizationById(params.organization.id),
    ]);

  // Owners registering for their own event don't need to hear about it.
  if (!owner?.email || owner.id === params.userId || !attendee?.email) {
    return null;
  }

  const attendeeName = attendee.name || attendee.email;
  return {
    to: owner.email,
    fromName: personSender(attendeeName),
    props: {
      brand: emailBrand(organization),
      reason: `You received this because you organize ${params.organization.name}.`,
      ownerName: owner.name?.split(' ')[0] || 'there',
      attendeeName,
      attendeeEmail: attendee.email,
      eventTitle: params.event.title,
      status: params.status,
      registeredCount,
      capacity: eventRow?.capacity ?? null,
      attendeesUrl: `${env.BASE_URL}${ROUTES.EVENTS.PLATFORM(
        params.organization.slug,
        params.event.id
      )}?tab=attendees${params.status === 'registered' ? '' : `&attendee=${params.registrationId}`}`,
    },
  };
}

async function sendOwnerEmail(
  email: NonNullable<Awaited<ReturnType<typeof buildOwnerEmail>>>
): Promise<EmailSendResult> {
  const to = [email.to];
  try {
    const html = await renderEmailComponent(
      'EventRegistrationOwner',
      email.props
    );
    await sendEmail({
      to,
      fromName: email.fromName,
      subject: {
        registered: `${email.props.attendeeName} registered for ${email.props.eventTitle}`,
        pending: `${email.props.attendeeName} is waiting for approval to join ${email.props.eventTitle}`,
        waitlisted: `${email.props.attendeeName} joined the waitlist for ${email.props.eventTitle}`,
      }[email.props.status],
      html,
    });
    return { ok: true, template: OWNER_TEMPLATE, to };
  } catch (error) {
    return {
      ok: false,
      template: OWNER_TEMPLATE,
      to,
      error: emailErrorLabel(error),
    };
  }
}

/**
 * Attendee QR email when registered, "request received" or "on the waitlist"
 * while it waits, plus the community owner's heads-up.
 */
export async function sendEventRegistrationEmails(
  event: H3Event,
  params: EventRegistrationEmailParams
) {
  const [attendeeEmail, pendingEmail, ownerEmail] = await Promise.all([
    params.status === 'registered' ? buildEventRegistrationEmail(params) : null,
    params.status === 'registered'
      ? null
      : buildRequestUpdateEmail({ ...params, kind: params.status }),
    params.notifyOwner ? buildOwnerEmail(params) : null,
  ]);

  const sends: Promise<EmailSendResult>[] = [];
  if (attendeeEmail) sends.push(sendAttendeeEmail(attendeeEmail));
  if (pendingEmail) sends.push(pendingEmail.send());
  if (ownerEmail) sends.push(sendOwnerEmail(ownerEmail));

  enrichLog(event, {
    email: {
      attempted: sends.length > 0,
      to: [attendeeEmail?.to, pendingEmail?.to, ownerEmail?.to].filter(Boolean),
      // No community card means no QR to send.
      ...(params.status === 'registered' && !attendeeEmail
        ? { skipped: `${TEMPLATE}:no_card` }
        : {}),
    },
  });
  if (sends.length > 0) trackEmailSends(event, Promise.all(sends));
}

const REQUEST_UPDATES = {
  pending: {
    template: 'event_registration_pending',
    component: 'EventRegistrationPending',
    subject: (title: string) => `We got your request to join ${title}`,
  },
  waitlisted: {
    template: 'event_registration_waitlisted',
    component: 'EventRegistrationWaitlisted',
    subject: (title: string) => `You're on the waitlist for ${title}`,
  },
  declined: {
    template: 'event_registration_declined',
    component: 'EventRegistrationDeclined',
    subject: (title: string) => `Your request to join ${title}`,
  },
} as const;

/**
 * The person's side of an approval: "request received" or "on the waitlist"
 * while it waits, or the decline with the organizer's reason. `null` when
 * they have no email.
 */
async function buildRequestUpdateEmail(params: {
  userId: string;
  organization: { id: string; name: string; slug: string };
  event: { id: string; title: string };
  kind: keyof typeof REQUEST_UPDATES;
  /** The organizer's words, for `declined`. */
  declineReason?: string;
}) {
  const [account, communityCard, organization] = await Promise.all([
    db.query.user.findFirst({
      where: eq(user.id, params.userId),
      columns: { name: true, email: true },
    }),
    db
      .select({ firstName: card.firstName })
      .from(card)
      .where(
        and(
          eq(card.userId, params.userId),
          eq(card.organizationId, params.organization.id),
          isNull(card.removedAt)
        )
      )
      .limit(1)
      .then((rows) => rows[0]),
    findOrganizationById(params.organization.id),
  ]);
  if (!account?.email) return null;

  const to = [account.email];
  const { template, component, subject } = REQUEST_UPDATES[params.kind];
  const shared = {
    brand: emailBrand(organization),
    reason: `You received this because you asked to join ${params.event.title}.`,
    recipientName: firstName(communityCard?.firstName, account.name),
    eventTitle: params.event.title,
    organizationName: params.organization.name,
    eventUrl: `${env.BASE_URL}${ROUTES.EVENTS.PUBLIC(params.event.id)}`,
  };
  const send = async (): Promise<EmailSendResult> => {
    try {
      const html = await renderEmailComponent(
        component,
        params.kind === 'declined'
          ? { ...shared, note: params.declineReason }
          : shared
      );
      await sendEmail({
        to,
        // Events belong to communities.
        fromName: organizationSender({
          name: params.organization.name,
          type: 'community',
        }),
        subject: subject(params.event.title),
        html,
      });
      return { ok: true, template, to };
    } catch (error) {
      return { ok: false, template, to, error: emailErrorLabel(error) };
    }
  };
  return { to: account.email, send };
}

/** Tells the person their request was declined, with the organizer's reason. */
export async function sendEventRegistrationDeclinedEmail(
  event: H3Event,
  params: {
    userId: string;
    organization: { id: string; name: string; slug: string };
    event: { id: string; title: string };
    reason: string;
  }
) {
  const email = await buildRequestUpdateEmail({
    ...params,
    kind: 'declined',
    declineReason: params.reason,
  });
  enrichLog(event, {
    email: { attempted: !!email, to: email ? [email.to] : [] },
  });
  if (email) {
    trackEmailSends(
      event,
      email.send().then((result) => [result])
    );
  }
}

/**
 * Tells the organizer a seat freed up while people wait. Nobody is promoted
 * automatically; the organizer picks who gets it.
 */
export async function sendSpotOpenedEmail(
  event: H3Event,
  params: {
    organization: { id: string; name: string; slug: string };
    event: { id: string; title: string };
    /** Pending requests and the waitlist together. */
    waitingCount: number;
  }
) {
  const [owner, eventRow, registeredCount, organization] = await Promise.all([
    findEventOwner(params.organization.id),
    db.query.event.findFirst({
      where: eq(eventTable.id, params.event.id),
      columns: { capacity: true },
    }),
    countCountedRegistrations(params.event.id),
    findOrganizationById(params.organization.id),
  ]);
  enrichLog(event, {
    email: { attempted: !!owner?.email, to: owner?.email ? [owner.email] : [] },
  });
  if (!owner?.email) return;

  const to = [owner.email];
  const send = async (): Promise<EmailSendResult> => {
    try {
      const html = await renderEmailComponent('EventSpotOpened', {
        brand: emailBrand(organization),
        reason: `You received this because you organize ${params.organization.name}.`,
        ownerName: owner.name?.split(' ')[0] || 'there',
        eventTitle: params.event.title,
        waitingCount: params.waitingCount,
        registeredCount,
        capacity: eventRow?.capacity ?? null,
        attendeesUrl: `${env.BASE_URL}${ROUTES.EVENTS.PLATFORM(
          params.organization.slug,
          params.event.id
        )}?tab=attendees`,
      });
      await sendEmail({
        to,
        fromName: organizationSender({
          name: params.organization.name,
          type: 'community',
        }),
        subject: `A spot opened at ${params.event.title}`,
        html,
      });
      return { ok: true, template: SPOT_OPENED_TEMPLATE, to };
    } catch (error) {
      return {
        ok: false,
        template: SPOT_OPENED_TEMPLATE,
        to,
        error: emailErrorLabel(error),
      };
    }
  };
  trackEmailSends(
    event,
    send().then((result) => [result])
  );
}
