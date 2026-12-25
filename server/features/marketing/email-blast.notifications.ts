import { announcementOptOutUrls } from '~~/server/features/marketing/announcement-opt-out.service';
import type { EmailBlastRecipient } from '~~/server/features/marketing/email-blast.service';
import { PLATFORM_SENDER } from '~~/server/lib/email-sender';
import { sendBatchEmails } from '~~/server/lib/mailer';
import {
  emailErrorLabel,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import { fillEmailBlastTemplate } from '~~/shared/utils/email-blast';

const TEMPLATE = 'email_blast';

export async function sendEmailBlastEmails(
  content: { subject: string; body: string },
  recipients: Pick<EmailBlastRecipient, 'userId' | 'email' | 'values'>[]
): Promise<EmailSendResult[]> {
  try {
    const emails = await Promise.all(
      recipients.map(async (recipient) => {
        const unsubscribe = announcementOptOutUrls(recipient.userId);
        const subject = fillEmailBlastTemplate(
          content.subject,
          recipient.values,
          'text'
        );
        return {
          to: recipient.email,
          fromName: PLATFORM_SENDER,
          subject,
          unsubscribeUrl: unsubscribe.oneClickUrl,
          html: await renderEmailComponent('EmailBlast', {
            preview: subject,
            bodyHtml: fillEmailBlastTemplate(
              content.body,
              recipient.values,
              'html'
            ),
            reason:
              'You received this because you have an account on LA PERSONA.',
            unsubscribeUrl: unsubscribe.pageUrl,
          }),
        };
      })
    );
    const chunks = await sendBatchEmails(emails);
    return chunks.map((chunk) =>
      chunk.error
        ? {
            ok: false,
            template: TEMPLATE,
            to: chunk.to,
            error: emailErrorLabel(chunk.error),
          }
        : { ok: true, template: TEMPLATE, to: chunk.to }
    );
  } catch (error) {
    return [
      {
        ok: false,
        template: TEMPLATE,
        to: recipients.map((recipient) => recipient.email),
        error: emailErrorLabel(error),
      },
    ];
  }
}
