import { and, asc, eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import {
  member,
  opportunityEmailOptOut,
  organization,
  user,
} from '~~/server/db/schema';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';

export async function insertOpportunityEmailOptOut(
  userId: string,
  organizationId: string
) {
  await db
    .insert(opportunityEmailOptOut)
    .values({ userId, organizationId })
    .onConflictDoNothing();
}

export async function deleteOpportunityEmailOptOut(
  userId: string,
  organizationId: string
) {
  await db
    .delete(opportunityEmailOptOut)
    .where(
      and(
        eq(opportunityEmailOptOut.userId, userId),
        eq(opportunityEmailOptOut.organizationId, organizationId)
      )
    );
}

/** The person and community a token names, with their current choice; null if either is gone. */
export async function findOpportunityEmailOptOutTarget(
  userId: string,
  organizationId: string
) {
  const [row] = await db
    .select({
      email: user.email,
      organizationName: organization.name,
      optedOutAt: opportunityEmailOptOut.createdAt,
    })
    .from(user)
    .innerJoin(organization, eq(organization.id, organizationId))
    .leftJoin(
      opportunityEmailOptOut,
      and(
        eq(opportunityEmailOptOut.userId, user.id),
        eq(opportunityEmailOptOut.organizationId, organizationId)
      )
    )
    .where(eq(user.id, userId))
    .limit(1);
  return row ?? null;
}

/** Every community the user belongs to, with whether its opportunity emails are on. */
export function listCommunityEmailPreferences(userId: string) {
  return db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      optedOutAt: opportunityEmailOptOut.createdAt,
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .leftJoin(
      opportunityEmailOptOut,
      and(
        eq(opportunityEmailOptOut.userId, member.userId),
        eq(opportunityEmailOptOut.organizationId, member.organizationId)
      )
    )
    .where(
      and(
        eq(member.userId, userId),
        eq(organization.type, ORGANIZATION_TYPES.COMMUNITY)
      )
    )
    .orderBy(asc(organization.name));
}
