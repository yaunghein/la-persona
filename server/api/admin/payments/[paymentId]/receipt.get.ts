import { findPaymentReceiptKey } from '~~/server/features/billing/billing.repository';
import { createDownloadUrl } from '~~/server/lib/object-storage';
import {
  PaymentRouteParams,
  type ReceiptLink,
} from '~~/shared/contracts/billing';

/** A short-lived link to the payer's receipt; the bucket never serves it publicly. */
export default defineEventHandler(async (event): Promise<ReceiptLink> => {
  authorizePlatformAccess(event, 'payment:read');
  const { paymentId } = await parseRouteParams(event, PaymentRouteParams);
  enrichLog(event, {
    audit: 'payment_receipt_read',
    payment: { id: paymentId },
  });

  const key = await findPaymentReceiptKey(paymentId);
  // Onboarding invitations record a `system:` marker instead of a file.
  if (!key || key.startsWith('system:')) throw notFound('Receipt');
  setResponseHeader(event, 'cache-control', 'no-store');
  return {
    url: await createDownloadUrl({ key, fileName: `receipt-${paymentId}` }),
  };
});
