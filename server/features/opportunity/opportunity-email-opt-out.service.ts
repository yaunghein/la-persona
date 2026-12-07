import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '~~/env';
import { z } from 'zod';
import {
  deleteOpportunityEmailOptOut,
  findOpportunityEmailOptOutTarget,
  insertOpportunityEmailOptOut,
} from '~~/server/features/opportunity/opportunity-email-opt-out.repository';
import type { OpportunityEmailOptOut } from '~~/shared/contracts/opportunity';
import { ROUTES } from '~~/shared/utils/routes';

/*
 * Unsubscribe links carry `base64url(payload).signature`. Signed, not stored:
 * they never expire, so an old email's link keeps working, and a token can
 * only switch off one community's opportunity emails for one person.
 */
const TokenPayload = z.object({ u: z.string(), o: z.string() });

function sign(payload: string) {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`opportunity-email-opt-out:${payload}`)
    .digest('base64url');
}

function createOptOutToken(userId: string, organizationId: string) {
  const payload = Buffer.from(
    JSON.stringify({ u: userId, o: organizationId })
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Page for people (footer link) and one-click endpoint for mail apps (List-Unsubscribe). */
export function opportunityEmailOptOutUrls(
  userId: string,
  organizationId: string
) {
  const token = createOptOutToken(userId, organizationId);
  return {
    pageUrl: `${env.BASE_URL}${ROUTES.UNSUBSCRIBE(token)}`,
    oneClickUrl: `${env.BASE_URL}/api/public/opportunity-email-opt-outs/${token}`,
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
  const parsed = TokenPayload.safeParse(
    JSON.parse(Buffer.from(payload, 'base64url').toString())
  );
  if (!parsed.success) throw notFound('Unsubscribe link');

  const { u: userId, o: organizationId } = parsed.data;
  const target = await findOpportunityEmailOptOutTarget(userId, organizationId);
  if (!target) throw notFound('Unsubscribe link');
  return { userId, organizationId, target };
}

export async function getOpportunityEmailOptOut(
  token: string
): Promise<OpportunityEmailOptOut> {
  const { target } = await readOptOutToken(token);
  return {
    organizationName: target.organizationName,
    email: target.email,
    isOptedOut: !!target.optedOutAt,
  };
}

export async function optOutOfOpportunityEmails(token: string) {
  const { userId, organizationId } = await readOptOutToken(token);
  await insertOpportunityEmailOptOut(userId, organizationId);
  return { userId, organizationId };
}

export async function optBackIntoOpportunityEmails(token: string) {
  const { userId, organizationId } = await readOptOutToken(token);
  await deleteOpportunityEmailOptOut(userId, organizationId);
  return { userId, organizationId };
}
