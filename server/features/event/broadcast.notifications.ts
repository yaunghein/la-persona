import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { H3Event } from 'h3';
import { db } from '~~/server/db';
import {
  card,
  event as eventTable,
  eventRegistration,
  user,
} from '~~/server/db/schema';
import {
  cardContactInfoUrl,
  eventJoinUrl,
  personalContactsUrl,
  firstName,
  loadEventEmailContent,
  publicCardUrl,
  qrTicketImageUrl,
  type EventEmailContent,
} from '~~/server/features/event/event-email-content';
import { sendBatchEmails, sendEmail } from '~~/server/lib/mailer';
import { renderQrTicketPng } from '~~/server/lib/qr-ticket-renderer';
import {
  emailErrorLabel,
  enrichLog,
  trackEmailSends,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import type {
  EventBroadcastKind,
  EventFormat,
  EventRegistrationStatus,
} from '~~/shared/contracts/event';

const BROADCASTS: Record<
  EventBroadcastKind,
  {
    template: 'EventReminder' | 'EventAfterEvent';
    logTemplate: string;
    statuses: EventRegistrationStatus[];
    sentAtColumn: 'reminderEmailSentAt' | 'afterEventEmailSentAt';
    subject: (eventTitle: string) => string;
  }
> = {
  reminder: {
    template: 'EventReminder',
    logTemplate: 'event_reminder',
    statuses: ['registered', 'checked_in'],
    sentAtColumn: 'reminderEmailSentAt',
    subject: (title) => `Reminder: ${title} is coming up`,
  },
  after_event: {
    template: 'EventAfterEvent',
    logTemplate: 'event_after_event',
    statuses: ['checked_in'],
    sentAtColumn: 'afterEventEmailSentAt',
    subject: (title) => `Thanks for being part of ${title}`,
  },
};

// Reminders go one by one to carry the QR. SES allows ~14/s in production;
// the mailer's adaptive retry covers lower quotas such as the sandbox.
const SINGLE_SEND_INTERVAL_MS = 100;

type Recipient = {
  email: string;
  name: string | null;
  cardSlug: string | null;
  cardFirstName: string | null;
  joinToken: string | null;
};

function listRecipients(params: {
  eventId: string;
  organizationId: string;
  statuses: EventRegistrationStatus[];
}): Promise<Recipient[]> {
  return db
    .select({
      email: user.email,
      name: user.name,
      cardSlug: card.slug,
      cardFirstName: card.firstName,
      joinToken: eventRegistration.joinToken,
    })
    .from(eventRegistration)
    .innerJoin(user, eq(user.id, eventRegistration.userId))
    .leftJoin(
      card,
      and(
        eq(card.userId, eventRegistration.userId),
        eq(card.organizationId, params.organizationId),
        // A rejoined member also has their old, removed card.
        isNull(card.removedAt)
      )
    )
    .where(
      and(
        eq(eventRegistration.eventId, params.eventId),
        inArray(eventRegistration.status, params.statuses)
      )
    );
}

function buildProps(
  kind: EventBroadcastKind,
  recipient: Recipient,
  content: EventEmailContent,
  params: { eventTitle: string; orgSlug: string }
) {
  const shared = {
    recipientName: firstName(recipient.cardFirstName, recipient.name),
    eventTitle: params.eventTitle,
    brand: content.brand,
    reason:
      kind === 'after_event' && !content.isOnline
        ? `You received this because you checked in to ${params.eventTitle}.`
        : `You received this because you registered for ${params.eventTitle}.`,
  };

  if (kind === 'after_event') {
    return {
      ...shared,
      afterEventImageUrl: content.images.afterEventUrl,
      contactsUrl: personalContactsUrl(),
      isOnline: content.isOnline,
      recordingUrl: content.recordingUrl,
    };
  }

  // Reminder recipients without a card are filtered out before this.
  const cardSlug = recipient.cardSlug!;
  return {
    ...content.details,
    ...shared,
    qrImageUrl: qrTicketImageUrl(cardSlug, content.images.version),
    contactExchangeImageUrl: content.images.contactExchangeUrl,
    contactInfoUrl: cardContactInfoUrl(params.orgSlug, cardSlug),
  };
}

/** Reminders carry each attendee's QR as an attachment, which batch sends can't. */
async function sendRemindersWithQr(
  sendable: Recipient[],
  content: EventEmailContent,
  params: { subject: string; eventTitle: string; orgSlug: string }
): Promise<EmailSendResult[]> {
  const results: EmailSendResult[] = [];
  for (const [index, recipient] of sendable.entries()) {
    if (index > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, SINGLE_SEND_INTERVAL_MS)
      );
    }
    const to = [recipient.email];
    const cardSlug = recipient.cardSlug!;
    try {
      const [html, qrPng] = await Promise.all([
        renderEmailComponent(
          BROADCASTS.reminder.template,
          buildProps('reminder', recipient, content, params)
        ),
        renderQrTicketPng(
          publicCardUrl(cardSlug),
          content.images.qrBackgroundUrl || undefined
        ),
      ]);
      await sendEmail({
        to,
        fromName: content.fromName,
        subject: params.subject,
        html,
        attachments: [{ filename: `${cardSlug}-qr.png`, content: qrPng }],
      });
      results.push({ ok: true, template: BROADCASTS.reminder.logTemplate, to });
    } catch (error) {
      results.push({
        ok: false,
        template: BROADCASTS.reminder.logTemplate,
        to,
        error: emailErrorLabel(error),
      });
    }
  }
  return results;
}

/**
 * Sends one email per attendee (never CC: each carries their own name and QR).
 * Rendering and sending finish after the response; failures are logged per
 * batch on the request's wide event.
 */
export async function sendEventBroadcastEmail(
  h3Event: H3Event,
  params: {
    kind: EventBroadcastKind;
    event: { id: string; title: string; format: EventFormat };
    organization: { id: string; slug: string };
  }
) {
  const config = BROADCASTS[params.kind];
  // Online attendees who missed it also get the recording.
  const statuses: EventRegistrationStatus[] =
    params.kind === 'after_event' && params.event.format === 'online'
      ? ['registered', 'checked_in']
      : config.statuses;
  const [content, recipients] = await Promise.all([
    loadEventEmailContent({
      eventId: params.event.id,
      organizationId: params.organization.id,
    }),
    listRecipients({
      eventId: params.event.id,
      organizationId: params.organization.id,
      statuses,
    }),
  ]);
  if (!content) {
    throw createError({ statusCode: 404, statusMessage: 'Event not found' });
  }

  // Reminders need the attendee's card for their QR ticket.
  const sendable = recipients.filter(
    (recipient) => params.kind === 'after_event' || Boolean(recipient.cardSlug)
  );
  const skipped = recipients.length - sendable.length;

  enrichLog(h3Event, {
    broadcast: {
      kind: params.kind,
      event_id: params.event.id,
      recipient_count: sendable.length,
      skipped_no_card: skipped,
    },
  });

  if (sendable.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage:
        params.kind === 'reminder' || params.event.format === 'online'
          ? 'No registered attendees to email'
          : 'No checked-in attendees to email',
    });
  }

  // Claimed before any email goes out, so a double click or a second
  // organizer can't send the same broadcast twice.
  const sentAt = new Date();
  const [claimed] = await db
    .update(eventTable)
    .set({ [config.sentAtColumn]: sentAt })
    .where(
      and(
        eq(eventTable.id, params.event.id),
        isNull(eventTable[config.sentAtColumn])
      )
    )
    .returning({ id: eventTable.id });
  if (!claimed) {
    throw conflict(
      'This email was already sent for this event.',
      'broadcast_sent'
    );
  }

  const to = sendable.map((recipient) => recipient.email);
  enrichLog(h3Event, { email: { attempted: true, to } });

  const subject = config.subject(params.event.title);
  trackEmailSends(
    h3Event,
    (async (): Promise<EmailSendResult[]> => {
      try {
        if (params.kind === 'reminder') {
          return await sendRemindersWithQr(sendable, content, {
            subject,
            eventTitle: params.event.title,
            orgSlug: params.organization.slug,
          });
        }
        const emails = await Promise.all(
          sendable.map(async (recipient) => ({
            to: recipient.email,
            fromName: content.fromName,
            subject,
            html: await renderEmailComponent(
              config.template,
              buildProps(params.kind, recipient, content, {
                eventTitle: params.event.title,
                orgSlug: params.organization.slug,
              })
            ),
          }))
        );
        const chunks = await sendBatchEmails(emails);
        return chunks.map((chunk) => ({
          ok: !chunk.error,
          template: config.logTemplate,
          to: chunk.to,
          ...(chunk.error ? { error: emailErrorLabel(chunk.error) } : {}),
        }));
      } catch (error) {
        return [
          {
            ok: false,
            template: config.logTemplate,
            to,
            error: emailErrorLabel(error),
          },
        ];
      }
    })()
  );

  return {
    recipientCount: sendable.length,
    skipped,
    sentAt: sentAt.toISOString(),
  };
}

const ONLINE_REMINDER_TEMPLATE = {
  day: 'event_online_reminder_day',
  start: 'event_online_reminder_start',
} as const;

/**
 * The scheduled 1-day or 15-minute reminder of an online event, with each
 * attendee's personal join link. Called by a task, not a request, so it
 * returns the results for the task to log.
 */
export async function sendOnlineReminderEmails(params: {
  event: { id: string; title: string; organizationId: string };
  kind: 'day' | 'start';
}): Promise<EmailSendResult[]> {
  const template = ONLINE_REMINDER_TEMPLATE[params.kind];
  const [content, recipients] = await Promise.all([
    loadEventEmailContent({
      eventId: params.event.id,
      organizationId: params.event.organizationId,
    }),
    listRecipients({
      eventId: params.event.id,
      organizationId: params.event.organizationId,
      statuses: ['registered'],
    }),
  ]);
  const sendable = recipients.filter((recipient) => recipient.joinToken);
  if (!content || sendable.length === 0) return [];

  const to = sendable.map((recipient) => recipient.email);
  try {
    const emails = await Promise.all(
      sendable.map(async (recipient) => ({
        to: recipient.email,
        fromName: content.fromName,
        subject:
          params.kind === 'start'
            ? `${params.event.title} starts in 15 minutes`
            : `Reminder: ${params.event.title} is tomorrow`,
        html: await renderEmailComponent('EventOnlineReminder', {
          ...content.details,
          kind: params.kind,
          brand: content.brand,
          reason: `You received this because you registered for ${params.event.title}.`,
          recipientName: firstName(recipient.cardFirstName, recipient.name),
          eventTitle: params.event.title,
          joinUrl: eventJoinUrl(params.event.id, recipient.joinToken!),
        }),
      }))
    );
    const chunks = await sendBatchEmails(emails);
    return chunks.map((chunk) => ({
      ok: !chunk.error,
      template,
      to: chunk.to,
      ...(chunk.error ? { error: emailErrorLabel(chunk.error) } : {}),
    }));
  } catch (error) {
    return [{ ok: false, template, to, error: emailErrorLabel(error) }];
  }
}
