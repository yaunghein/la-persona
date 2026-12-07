import { env } from '~~/env';
import { organizationSender } from '~~/server/lib/email-sender';
import { sendEmail } from '~~/server/lib/mailer';
import {
  emailErrorLabel,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import type { OrganizationType } from '~~/shared/utils/constants';
import { emailBrand } from '~~/shared/utils/email-brand';
import { ROUTES } from '~~/shared/utils/routes';

export async function sendOrganizerInvitationEmail(params: {
  to: string;
  organization: {
    name: string;
    type: OrganizationType;
    logo: string | null;
    brandColor: string | null;
  };
  invitationId: string;
}): Promise<EmailSendResult[]> {
  const to = [params.to];
  const template = 'community_organizer_invitation';

  try {
    const html = await renderEmailComponent('CommunityOrganizerInvitation', {
      organizationName: params.organization.name,
      inviteUrl: `${env.BASE_URL}${ROUTES.INVITE.COMMUNITY_ACCEPT(params.invitationId)}`,
      brand: emailBrand(params.organization),
      recipient: { email: params.to },
      reason: `You received this because LA PERSONA invited this email to organize ${params.organization.name}.`,
    });
    await sendEmail({
      to,
      fromName: organizationSender(params.organization),
      subject: `You're invited to organize ${params.organization.name}`,
      html,
    });
    return [{ ok: true, template, to }];
  } catch (error) {
    return [{ ok: false, template, to, error: emailErrorLabel(error) }];
  }
}
