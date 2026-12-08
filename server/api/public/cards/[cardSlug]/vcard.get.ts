import { recordEmailVcardDownload } from '~~/server/features/analytics/card-analytics.service';
import { findCardWithContextBySlug } from '~~/server/features/card/card.repository';
import { cardActivity, cardVcard } from '~~/server/features/card/card.service';
import { isVcardLinkSignature } from '~~/server/lib/vcard';
import { CardRouteParams, CardVcardQuery } from '~~/shared/contracts/card';

// The card page's "Save contact" button, and the signed one in the exchange
// visitor's email. Same visibility as the card page: a paused card can be saved.
export default defineEventHandler(async (event) => {
  const { cardSlug } = await parseRouteParams(event, CardRouteParams);
  const { signature } = await parseRequestQuery(event, CardVcardQuery);
  const row = await findCardWithContextBySlug(cardSlug);
  if (!row || cardActivity(row) === 'vacant') throw notFound('Card');

  if (signature) {
    // Signed for the holder at the exchange; a new holder looks like a missing card.
    if (
      !isVcardLinkSignature(`card:${row.card.id}:${row.card.userId}`, signature)
    )
      throw notFound('Card');
  } else if (row.card.visibility === 'members' && !event.context.principal) {
    throw unauthorized('Sign in to view this card.');
  }

  const { vcard, fileName, photoSource } = await cardVcard(row);
  if (signature) await recordEmailVcardDownload(row);
  enrichLog(event, {
    card: { id: row.card.id, slug: row.card.slug },
    vcard: { photo_source: photoSource, from_email: !!signature },
  });
  setResponseHeaders(event, {
    'content-type': 'text/vcard; charset=utf-8',
    'content-disposition': `attachment; filename="${fileName}"`,
    'cache-control': 'no-store',
  });
  return vcard;
});
