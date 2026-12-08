import { recordEmailVcardDownload } from '~~/server/features/analytics/card-analytics.service';
import { contactVcard } from '~~/server/features/contact/contact.service';
import { isVcardLinkSignature } from '~~/server/lib/vcard';
import {
  ContactRouteParams,
  ContactVcardQuery,
} from '~~/shared/contracts/contact';

// The "Save contact" link in contact exchange emails. A wrong signature looks
// like a missing contact, so ids can't be probed.
export default defineEventHandler(async (event) => {
  const { contactId } = await parseRouteParams(event, ContactRouteParams);
  const { signature } = await parseRequestQuery(event, ContactVcardQuery);
  if (!isVcardLinkSignature(`contact:${contactId}`, signature))
    throw notFound('Contact');

  const { vcard, fileName, photoSource, card } = await contactVcard(contactId);
  // A seamless contact mirrors a card, so saving it counts for that card.
  if (card) await recordEmailVcardDownload(card);
  enrichLog(event, {
    contact: { id: contactId },
    vcard: { photo_source: photoSource },
  });
  setResponseHeaders(event, {
    'content-type': 'text/vcard; charset=utf-8',
    'content-disposition': `attachment; filename="${fileName}"`,
    'cache-control': 'no-store',
  });
  return vcard;
});
