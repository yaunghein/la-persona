import { findCardRequest } from '~~/server/features/card/card-request.repository';
import { createDownloadUrl } from '~~/server/lib/object-storage';
import type { ReceiptLink } from '~~/shared/contracts/billing';
import { CardRequestRouteParams } from '~~/shared/contracts/card';

/** A short-lived link to the requester's receipt; the bucket never serves it publicly. */
export default defineEventHandler(async (event): Promise<ReceiptLink> => {
  authorizePlatformAccess(event, 'cardRequest:read');
  const { cardRequestId } = await parseRouteParams(
    event,
    CardRequestRouteParams
  );
  enrichLog(event, {
    audit: 'card_request_receipt_read',
    card_request: { id: cardRequestId },
  });

  const key = (await findCardRequest(cardRequestId))?.paymentReceiptUrl;
  if (!key) throw notFound('Receipt');
  setResponseHeader(event, 'cache-control', 'no-store');
  return {
    url: await createDownloadUrl({
      key,
      fileName: `receipt-${cardRequestId}`,
    }),
  };
});
