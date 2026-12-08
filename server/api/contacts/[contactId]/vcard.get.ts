import { authorizeContactAccess } from '~~/server/features/contact/contact.policy';
import { contactVcard } from '~~/server/features/contact/contact.service';
import { ContactRouteParams } from '~~/shared/contracts/contact';

export default defineEventHandler(async (event) => {
  const { contactId } = await parseRouteParams(event, ContactRouteParams);
  await authorizeContactAccess(event, contactId, 'contactExchange:read');

  const { vcard, fileName, photoSource } = await contactVcard(contactId);
  enrichLog(event, { vcard: { photo_source: photoSource } });
  setResponseHeaders(event, {
    'content-type': 'text/vcard; charset=utf-8',
    'content-disposition': `attachment; filename="${fileName}"`,
    'cache-control': 'no-store',
  });
  return vcard;
});
