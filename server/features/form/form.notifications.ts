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
import type { OrganizationType } from '~~/shared/utils/constants';
import { emailBrand } from '~~/shared/utils/email-brand';
import { ROUTES } from '~~/shared/utils/routes';

const TEMPLATE = 'form_response_new';

/** Tells an organizer who turned on response emails about one new response. */
export async function sendFormResponseToOrganizer(
  organizer: { email: string },
  params: {
    form: FormRecord;
    sourceName: string;
    fields: FormField[];
    answers: FormAnswers;
    organization: {
      name: string;
      slug: string;
      type: OrganizationType;
      logo: string | null;
      brandColor: string | null;
    };
  }
): Promise<EmailSendResult> {
  const to = [organizer.email];
  try {
    const html = await renderEmailComponent('FormResponseNotification', {
      formTitle: params.form.title,
      sourceName: params.sourceName,
      answers: params.fields
        .map((field) => ({
          label: field.label,
          value: formatFormAnswer(field, params.answers[field.id]),
        }))
        .filter((row) => row.value),
      responsesUrl: `${env.BASE_URL.replace(/\/$/, '')}${ROUTES.FORMS.PLATFORM(params.organization.slug, params.form.id)}?tab=responses`,
      brand: emailBrand(params.organization),
      reason: `You received this because you're set to get response emails for ${params.form.title}.`,
    });
    await sendEmail({
      to,
      fromName: organizationSender(params.organization),
      subject: `New response: ${params.form.title}`,
      html,
    });
    return { ok: true, template: TEMPLATE, to };
  } catch (error) {
    return { ok: false, template: TEMPLATE, to, error: emailErrorLabel(error) };
  }
}
