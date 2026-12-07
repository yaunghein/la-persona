import type { OrganizationType } from './constants';
import { resolveObjectStorageUrl } from './object-storage';

/**
 * Who an email speaks for. Platform emails carry the LA PERSONA wordmark;
 * company and community emails carry their own logo (or no header at all)
 * and color their buttons with the brand color.
 */
export type EmailBrand =
  | { type: 'platform' }
  | {
      type: 'community' | 'company';
      logoUrl: string | null;
      brandColor: string | null;
    };

export type EmailRecipient = { email: string; name?: string | null };

export function emailBrand(
  organization?: {
    type: OrganizationType;
    logo: string | null;
    brandColor: string | null;
  } | null
): EmailBrand {
  if (!organization || organization.type === 'personal') {
    return { type: 'platform' };
  }
  return {
    type: organization.type,
    logoUrl: resolveObjectStorageUrl(organization.logo) || null,
    brandColor: organization.brandColor,
  };
}
