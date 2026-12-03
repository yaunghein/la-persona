import { env } from '~~/env';
import type { FormRecord } from '~~/server/features/form/form.repository';
import { sendEmail } from '~~/server/lib/mailer';
import {
  emailErrorLabel,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import {
  formatFormAnswer,
  type FormAnswers,
  type FormField,
} from '~~/shared/contracts/form';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import { ROUTES } from '~~/shared/utils/routes';

const TEMPLATE = 'form_submission_receipt';

/** The visitor's copy of their answers. File answers show the file name only. */
export async function sendFormSubmissionReceipt(params: {
  to: string;
  form: FormRecord;
  fields: FormField[];
  answers: FormAnswers;
  organization: { name: string; slug: string; type: string };
}): Promise<EmailSendResult> {
  const to = [params.to];
  try {
    const html = await renderEmailComponent('FormSubmissionReceipt', {
      formTitle: params.form.title,
      organizationName: params.organization.name,
      answers: params.fields
        .map((field) => ({
          label: field.label,
          value: formatFormAnswer(field, params.answers[field.id]),
        }))
        .filter((row) => row.value),
      communityUrl:
        params.organization.type === ORGANIZATION_TYPES.COMMUNITY
          ? `${env.BASE_URL.replace(/\/$/, '')}${ROUTES.COMMUNITY.PUBLIC(params.organization.slug)}`
          : null,
    });
    await sendEmail({
      to,
      subject: `Thanks for your response to ${params.form.title}`,
      html,
    });
    return { ok: true, template: TEMPLATE, to };
  } catch (error) {
    return { ok: false, template: TEMPLATE, to, error: emailErrorLabel(error) };
  }
}
