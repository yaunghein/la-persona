import { createUploadTicket } from '~~/server/lib/object-storage';
import type {
  CreateOrganizationUploadRequest,
  CreateUploadRequest,
  UploadContentType,
} from '~~/shared/contracts/media';

export const FILE_EXTENSIONS: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Bank transfer screenshots. The bucket policy keeps this folder off public
 * URLs; Thakhin opens them through short-lived signed links.
 */
export function receiptKeyPrefix(organizationId: string) {
  return `organizations/${organizationId}/receipts/`;
}

/** Uploads are namespaced by organization so keys never collide across tenants. */
export function issueOrganizationUploadTicket(
  organizationId: string,
  request: CreateUploadRequest,
  purpose: CreateOrganizationUploadRequest['purpose'] = 'image'
) {
  const folder =
    purpose === 'receipt'
      ? receiptKeyPrefix(organizationId)
      : `organizations/${organizationId}/`;
  return createUploadTicket({
    key: `${folder}${crypto.randomUUID()}.${FILE_EXTENSIONS[request.contentType]}`,
    contentType: request.contentType,
    contentLength: request.contentLength,
  });
}
