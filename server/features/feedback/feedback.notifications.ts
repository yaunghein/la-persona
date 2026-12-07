import {
  FEEDBACK_KIND_LABELS,
  type FeedbackKind,
} from '~~/shared/contracts/feedback';
import { PLATFORM_SENDER } from '~~/server/lib/email-sender';
import { sendEmail } from '~~/server/lib/mailer';
import { env } from '~~/env';
import {
  emailErrorLabel,
  type EmailSendResult,
} from '~~/server/utils/wide-event';

export async function sendFeedbackReceivedEmail(params: {
  kind: FeedbackKind;
  message: string;
  submitterName: string;
  submitterEmail: string;
  organizationName: string;
}): Promise<EmailSendResult[]> {
  const recipients = [...env.ADMIN_EMAILS];
  if (!recipients.length) return [];

  const kindLabel = FEEDBACK_KIND_LABELS[params.kind];
  const submitterName = params.submitterName.trim() || params.submitterEmail;
  const template = 'feedback_team';

  try {
    const html = await renderEmailComponent('FeedbackSubmissionReceivedAdmin', {
      kindLabel,
      message: params.message,
      submitterName,
      submitterEmail: params.submitterEmail,
      organizationName: params.organizationName,
    });

    await sendEmail({
      to: recipients,
      fromName: PLATFORM_SENDER,
      subject: `[LA PERSONA] ${kindLabel} — ${submitterName}`,
      html,
    });
    return [{ ok: true, template, to: recipients }];
  } catch (error) {
    return [
      {
        ok: false,
        template,
        to: recipients,
        error: emailErrorLabel(error),
      },
    ];
  }
}
