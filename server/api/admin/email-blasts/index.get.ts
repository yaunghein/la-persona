import { listSentEmailBlasts } from '~~/server/features/marketing/email-blast.service';

export default defineEventHandler((event) => {
  authorizePlatformAccess(event, 'emailBlast:read');
  return listSentEmailBlasts();
});
