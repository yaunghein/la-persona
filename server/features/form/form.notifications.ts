import { env } from '~~/env';
import type { FormRecord } from '~~/server/features/form/form.repository';
import { organizationSender } from '~~/server/lib/email-sender';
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
import {
  ORGANIZATION_TYPES,
  type OrganizationType,
} from '~~/shared/utils/constants';
import { emailBrand } from '~~/shared/utils/email-brand';
import { ROUTES } from '~~/shared/utils/routes';

const TEMPLATE = 'form_submission_receipt';

/** The visitor's copy of their answers. File answers show the file name only. */
export async function sendFormSubmissionReceipt(params: {
  to: string;
  form: FormRecord;
  fields: FormField[];
  answers: FormAnswers;
  organization: {
    name: string;
    slug: string;
    type: OrganizationType;
    logo: string | null;
    brandColor: string | null;
  };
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
      brand: emailBrand(params.organization),
      recipient: { email: params.to },
      reason: `You received this because you filled in ${params.form.title} with this email.`,
    });
    await sendEmail({
      to,
      fromName: organizationSender(params.organization),
      subject: `Thanks for your response to ${params.form.title}`,
      html,
    });
    return { ok: true, template: TEMPLATE, to };
  } catch (error) {
    return { ok: false, template: TEMPLATE, to, error: emailErrorLabel(error) };
  }
}
