import { sendEmailBlast } from '~~/server/features/marketing/email-blast.service';
import {
  CreateEmailBlastRequest,
  type EmailBlastAccepted,
} from '~~/shared/contracts/marketing';

export default defineEventHandler(
  async (event): Promise<EmailBlastAccepted> => {
    const principal = authorizePlatformAccess(event, 'emailBlast:send');
    const request = await parseRequestBody(event, CreateEmailBlastRequest);
    enrichLog(event, {
      email_blast: {
        audience: request.audience,
        excluded_count: request.excludedIds.length,
        subject_length: request.subject.length,
      },
    });
    const { blast, sending } = await sendEmailBlast(request, principal.user.id);
    enrichLog(event, {
      email_blast: { id: blast.id, recipient_count: blast.recipientCount },
      email: {
        attempted: true,
        template: 'email_blast',
        to_count: blast.recipientCount,
      },
    });
    trackEmailSends(event, sending);
    return respondAccepted(event, {
      id: blast.id,
      recipientCount: blast.recipientCount,
    });
  }
);
