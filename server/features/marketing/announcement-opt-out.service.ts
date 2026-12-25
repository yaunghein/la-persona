import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '~~/env';
import {
  deleteAnnouncementOptOut,
  findAnnouncementOptOutTarget,
  insertAnnouncementOptOut,
} from '~~/server/features/marketing/email-blast.repository';
import type { AnnouncementOptOut } from '~~/shared/contracts/marketing';
import { ROUTES } from '~~/shared/utils/routes';

function sign(payload: string) {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`announcement-opt-out:${payload}`)
    .digest('base64url');
}

export function announcementOptOutUrls(userId: string) {
  const payload = Buffer.from(userId).toString('base64url');
  const token = `${payload}.${sign(payload)}`;
  return {
    pageUrl: `${env.BASE_URL}${ROUTES.UNSUBSCRIBE_ANNOUNCEMENTS(token)}`,
    oneClickUrl: `${env.BASE_URL}/api/public/announcement-opt-outs/${token}`,
  };
}

async function readOptOutToken(token: string) {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) throw notFound('Unsubscribe link');
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw notFound('Unsubscribe link');
  }
  const userId = Buffer.from(payload, 'base64url').toString();
  const target = await findAnnouncementOptOutTarget(userId);
  if (!target) throw notFound('Unsubscribe link');
  return { userId, target };
}

export async function getAnnouncementOptOut(
  token: string
): Promise<AnnouncementOptOut> {
  const { target } = await readOptOutToken(token);
  return { email: target.email, isOptedOut: !!target.optedOutAt };
}

export async function optOutOfAnnouncements(token: string) {
  const { userId } = await readOptOutToken(token);
  await insertAnnouncementOptOut(userId);
  return userId;
}

export async function optBackIntoAnnouncements(token: string) {
  const { userId } = await readOptOutToken(token);
  await deleteAnnouncementOptOut(userId);
  return userId;
}
