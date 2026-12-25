import { sendEmailBlastTest } from '~~/server/features/marketing/email-blast.service';
import { CreateEmailBlastTestRequest } from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  const principal = authorizePlatformAccess(event, 'emailBlast:send');
  const request = await parseRequestBody(event, CreateEmailBlastTestRequest);
  const [result] = await sendEmailBlastTest(request, principal.user);
  enrichLog(event, {
    email_blast_test: { audience: request.audience },
    email: { attempted: true, ...result },
  });
  if (!result?.ok) throw upstreamFailed('The test email could not be sent.');
  return respondAccepted(event, { to: principal.user.email });
});
