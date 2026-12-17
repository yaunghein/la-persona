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

type EventRegistrationEmailParams = {
  userId: string;
  registrationId: string;
  organization: { id: string; name: string; slug: string };
  event: { id: string; title: string };
  /** Only `registered` gets the attendee QR email; `pending` waits for approval. */
  status: 'registered' | 'pending';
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

async function buildOwnerEmail(params: EventRegistrationEmailParams) {
  const [owner, attendee, eventRow, registeredCount, organization] =
    await Promise.all([
      db
        .select({ id: user.id, name: user.name, email: user.email })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(
          and(
            eq(member.organizationId, params.organization.id),
            eq(member.role, 'admin')
          )
        )
        .orderBy(asc(member.createdAt))
        .limit(1)
        .then((rows) => rows[0]),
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
      pending: params.status === 'pending',
      registeredCount,
      capacity: eventRow?.capacity ?? null,
      attendeesUrl: `${env.BASE_URL}${ROUTES.EVENTS.PLATFORM(
        params.organization.slug,
        params.event.id
      )}?tab=attendees${params.status === 'pending' ? `&attendee=${params.registrationId}` : ''}`,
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
      subject: email.props.pending
        ? `${email.props.attendeeName} is waiting for approval to join ${email.props.eventTitle}`
        : `${email.props.attendeeName} registered for ${email.props.eventTitle}`,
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
 * Attendee QR email when registered, "request received" when it waits for
 * approval, plus the community owner's heads-up.
 */
export async function sendEventRegistrationEmails(
  event: H3Event,
  params: EventRegistrationEmailParams
) {
  const [attendeeEmail, pendingEmail, ownerEmail] = await Promise.all([
    params.status === 'registered' ? buildEventRegistrationEmail(params) : null,
    params.status === 'pending' ? buildRequestUpdateEmail(params) : null,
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

const PENDING_TEMPLATE = 'event_registration_pending';
const DECLINED_TEMPLATE = 'event_registration_declined';

/**
 * The person's side of an approval: "request received" while it waits, or
 * the decline with the organizer's reason. `null` when they have no email.
 */
async function buildRequestUpdateEmail(params: {
  userId: string;
  organization: { id: string; name: string; slug: string };
  event: { id: string; title: string };
  /** Set when the organizer declined; left out while the request waits. */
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
  const isDeclined = params.declineReason !== undefined;
  const template = isDeclined ? DECLINED_TEMPLATE : PENDING_TEMPLATE;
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
      const html = isDeclined
        ? await renderEmailComponent('EventRegistrationDeclined', {
            ...shared,
            note: params.declineReason,
          })
        : await renderEmailComponent('EventRegistrationPending', shared);
      await sendEmail({
        to,
        // Events belong to communities.
        fromName: organizationSender({
          name: params.organization.name,
          type: 'community',
        }),
        subject: isDeclined
          ? `Your request to join ${params.event.title}`
          : `We got your request to join ${params.event.title}`,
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
