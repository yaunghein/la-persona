import { createHmac, timingSafeEqual } from 'node:crypto';
import sharp from 'sharp';
import { env } from '~~/env';
import {
  isObjectStorageUrl,
  resolveObjectStorageUrl,
} from '~~/shared/utils/object-storage';
import { vcfPhoneLines } from '~~/shared/utils/phone';

export type VcardPhotoCandidate = {
  source: 'card' | 'organization' | 'platform';
  /** Stored object key or absolute URL. */
  image: string | null | undefined;
};

/** The last resort when a contact or card has no photo of its own. */
export const PLATFORM_VCARD_PHOTO: VcardPhotoCandidate = {
  source: 'platform',
  image: '/images/iconmark_light.jpg',
};

export type VcardFields = {
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneCountryCode: string | null;
  email: string | null;
  position: string | null;
  company: string | null;
  website?: string | null;
  links?: { label: string; value: string }[];
};

/**
 * Signs an email's "Save contact" link, which works without signing in like
 * the details already in the email; the signature stops anyone guessing others.
 */
export function vcardLinkSignature(subject: string) {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`vcard:${subject}`)
    .digest('base64url');
}

export function isVcardLinkSignature(subject: string, signature: string) {
  const expected = Buffer.from(vcardLinkSignature(subject));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const PHOTO_SIZE = 512;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_FORMATS = new Set(['jpeg', 'png', 'webp']);

/**
 * Card avatars can hold any URL (older cards copied the sign-in avatar), so
 * only our bucket, our own site and the sign-in providers' avatar hosts are
 * fetched (no SSRF). The sign-up placeholder (avatar.vercel.sh) is left out
 * on purpose: it's a generated gradient.
 */
function isTrustedPhotoUrl(url: string) {
  if (isObjectStorageUrl(url)) return true;
  try {
    const { protocol, host, hostname } = new URL(url);
    if (host === new URL(env.BASE_URL).host) return true;
    return (
      protocol === 'https:' &&
      (hostname.endsWith('.googleusercontent.com') ||
        hostname === 'avatars.githubusercontent.com' ||
        hostname === 'media.licdn.com')
    );
  } catch {
    return false;
  }
}

/** Square JPEG, which every address book accepts (WebP uploads aren't). */
async function fetchPhoto(url: string) {
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!response?.ok) return null;
  if (Number(response.headers.get('content-length')) > MAX_PHOTO_BYTES)
    return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_PHOTO_BYTES) return null;

  try {
    const image = sharp(bytes);
    const { format } = await image.metadata();
    if (!format || !PHOTO_FORMATS.has(format)) return null;
    const jpeg = await image
      .rotate()
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover' })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80 })
      .toBuffer();
    return jpeg.toString('base64');
  } catch {
    return null;
  }
}

/** The first candidate that loads wins; none leaves the contact without a photo. */
export async function loadVcardPhoto(candidates: VcardPhotoCandidate[]) {
  for (const candidate of candidates) {
    // Root-relative images (seeded company logos) are files our site serves.
    const url = candidate.image?.startsWith('/')
      ? new URL(candidate.image, env.BASE_URL).href
      : resolveObjectStorageUrl(candidate.image);
    if (!url || !isTrustedPhotoUrl(url)) continue;
    const base64 = await fetchPhoto(url);
    if (base64) return { source: candidate.source, base64 };
  }
  return null;
}

function escapeValue(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function urlKey(value: string) {
  return value.trim().replace(/\/+$/, '').toLowerCase();
}

/** vCard 3.0 for saving a contact to the phone's address book. */
export function buildVcard(fields: VcardFields, photoBase64: string | null) {
  const fullName = [fields.firstName, fields.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  const website = fields.website?.trim();
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN;CHARSET=UTF-8:${escapeValue(fullName)}`,
    `N;CHARSET=UTF-8:${escapeValue(fields.lastName.trim())};${escapeValue(fields.firstName.trim())};;;`,
    photoBase64 ? `PHOTO;ENCODING=b;TYPE=JPEG:${photoBase64}` : '',
    ...vcfPhoneLines(fields.phone, fields.phoneCountryCode).map(
      (value) => `TEL;TYPE=CELL:${escapeValue(value)}`
    ),
    fields.email
      ? `EMAIL;CHARSET=UTF-8;TYPE=INTERNET:${escapeValue(fields.email)}`
      : '',
    fields.position
      ? `TITLE;CHARSET=UTF-8:${escapeValue(fields.position)}`
      : '',
    fields.company ? `ORG;CHARSET=UTF-8:${escapeValue(fields.company)}` : '',
    website ? `URL;TYPE=WORK:${escapeValue(website)}` : '',
    ...(fields.links ?? [])
      .filter((link) => link.label.trim() && link.value.trim())
      // Email, phone and website already have their own lines above.
      .filter((link) => !/^(mailto|tel):/i.test(link.value.trim()))
      .filter((link) => !website || urlKey(link.value) !== urlKey(website))
      .map(
        (link) =>
          `URL;TYPE=${escapeValue(link.label)}:${escapeValue(link.value)}`
      ),
    `REV:${new Date().toISOString()}`,
    'END:VCARD',
  ].filter(Boolean);
  return `${lines.join('\r\n')}\r\n`;
}

export function vcardFileName(name: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${slug || 'contact'}.vcf`;
}
