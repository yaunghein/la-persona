import { listEmailBlastCandidates } from '~~/server/features/marketing/email-blast.service';
import { EmailBlastAudienceRouteParams } from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'emailBlast:read');
  const { audience } = await parseRouteParams(
    event,
    EmailBlastAudienceRouteParams
  );
  return listEmailBlastCandidates(audience);
});
