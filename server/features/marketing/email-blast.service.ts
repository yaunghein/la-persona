import { env } from '~~/env';
import { firstName } from '~~/server/features/event/event-email-content';
import { sendEmailBlastEmails } from '~~/server/features/marketing/email-blast.notifications';
import {
  existsEmailBlastSince,
  insertEmailBlast,
  listEmailBlasts,
  listOrganizationRecipients,
  listUserRecipients,
  updateEmailBlastResult,
} from '~~/server/features/marketing/email-blast.repository';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import type { Collection } from '~~/shared/contracts/collection';
import type {
  CreateEmailBlastRequest,
  CreateEmailBlastTestRequest,
  EmailBlastAudience,
  EmailBlastCandidate,
  EmailBlastSummary,
} from '~~/shared/contracts/marketing';
import type { EmailBlastValues } from '~~/shared/utils/email-blast';
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';
import { ROUTES } from '~~/shared/utils/routes';

export type EmailBlastRecipient = {
  userId: string;
  email: string;
  values: EmailBlastValues;
  candidate: Omit<EmailBlastCandidate, 'recipientCount'>;
};

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

const formatDate = (date: Date | null) =>
  date?.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Yangon',
  }) ?? '';

async function listRecipients(
  audience: EmailBlastAudience
): Promise<EmailBlastRecipient[]> {
  const dashboardUrl = `${env.BASE_URL}${ROUTES.PLATFORM.ROOT}`;
  if (audience === 'users') {
    const rows = await listUserRecipients();
    return rows.map((row) => ({
      userId: row.id,
      email: row.email,
      values: {
        firstName: firstName(row.card?.firstName, row.name),
        name: row.name,
        email: row.email,
        dashboardUrl,
        cardUrl: row.card ? `${env.BASE_URL}/c/${row.card.slug}` : '',
        planName: row.card?.planName ?? '',
        expiryDate: formatDate(
          row.card?.isTrial
            ? row.card.trialEndAt
            : (row.card?.currentPeriodEndAt ?? null)
        ),
      },
      candidate: {
        id: row.id,
        label: row.name || row.email,
        description: row.email,
        ...(row.image ? { avatar: { src: row.image } } : {}),
      },
    }));
  }
  const rows = await listOrganizationRecipients(audience);
  return rows.map(({ organization, ...row }) => ({
    userId: row.userId,
    email: row.email,
    values: {
      firstName: firstName(null, row.name),
      name: row.name,
      email: row.email,
      dashboardUrl,
      organizationName: organization.name,
      organizationUrl:
        organization.type === 'community'
          ? `${env.BASE_URL}${ROUTES.COMMUNITY.PUBLIC(organization.slug)}`
          : `${dashboardUrl}/${organization.slug}`,
      memberCount: String(organization.memberCount),
      cardCount: String(organization.cardCount),
    },
    candidate: {
      id: organization.id,
      label: organization.name,
      description: organization.slug,
      ...(organization.logo
        ? { avatar: { src: resolveObjectStorageUrl(organization.logo) } }
        : {}),
    },
  }));
}

export async function listEmailBlastCandidates(
  audience: EmailBlastAudience
): Promise<Collection<EmailBlastCandidate>> {
  const candidates = new Map<string, EmailBlastCandidate>();
  for (const { candidate } of await listRecipients(audience)) {
    const existing = candidates.get(candidate.id);
    if (existing) existing.recipientCount += 1;
    else candidates.set(candidate.id, { ...candidate, recipientCount: 1 });
  }
  return { items: [...candidates.values()] };
}

function sanitizeBody(body: string) {
  const html = sanitizeRichText(body);
  if (!html) throw badRequest('Write the email.', 'empty_body');
  return html;
}

export async function sendEmailBlast(
  request: CreateEmailBlastRequest & { excludedIds: string[] },
  sentByUserId: string
) {
  const body = sanitizeBody(request.body);
  const excluded = new Set(request.excludedIds);
  const recipients = (await listRecipients(request.audience)).filter(
    (recipient) => !excluded.has(recipient.candidate.id)
  );
  if (!recipients.length) {
    throw conflict('Nobody is left to email.', 'no_recipients');
  }
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS);
  if (await existsEmailBlastSince(request.audience, request.subject, since)) {
    throw conflict(
      'This email was sent a few minutes ago.',
      'duplicate_email_blast'
    );
  }

  const blast = await insertEmailBlast({
    audience: request.audience,
    subject: request.subject,
    body,
    excludedIds: request.excludedIds,
    sentByUserId,
    recipientCount: recipients.length,
  });
  const sending = sendEmailBlastEmails(
    { subject: blast.subject, body },
    recipients
  ).then(async (results) => {
    const failedCount = results
      .filter((result) => !result.ok)
      .reduce((total, result) => total + result.to.length, 0);
    await updateEmailBlastResult(blast.id, failedCount);
    return results;
  });
  return { blast, sending };
}

export async function sendEmailBlastTest(
  request: CreateEmailBlastTestRequest,
  admin: { id: string; email: string }
) {
  const body = sanitizeBody(request.body);
  const recipients = await listRecipients(request.audience);
  const sample =
    recipients.find((recipient) => recipient.userId === admin.id) ??
    recipients[0];
  if (!sample) throw conflict('Nobody is there to email.', 'no_recipients');
  return sendEmailBlastEmails({ subject: `[Test] ${request.subject}`, body }, [
    { ...sample, userId: admin.id, email: admin.email },
  ]);
}

export async function listSentEmailBlasts(): Promise<
  Collection<EmailBlastSummary>
> {
  const rows = await listEmailBlasts();
  return {
    items: rows.map((row) => ({
      id: row.id,
      audience: row.audience,
      subject: row.subject,
      sentBy:
        row.sentById && row.sentByName
          ? { id: row.sentById, name: row.sentByName }
          : null,
      recipientCount: row.recipientCount,
      excludedCount: row.excludedIds.length,
      failedCount: row.failedCount,
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    })),
  };
}
