import { and, count, desc, eq, gte, isNull, or } from 'drizzle-orm';
import { db } from '~~/server/db';
import {
  announcementOptOut,
  card,
  cardSubscription,
  emailBlast,
  member,
  organization,
  subscriptionPlan,
  user,
} from '~~/server/db/schema';
import type { EmailBlastAudience } from '~~/shared/contracts/marketing';

const reachableUser = and(
  or(isNull(user.banned), eq(user.banned, false)),
  isNull(announcementOptOut.userId)
);

export async function listUserRecipients() {
  const [users, cards] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      })
      .from(user)
      .leftJoin(announcementOptOut, eq(announcementOptOut.userId, user.id))
      .where(reachableUser)
      .orderBy(desc(user.createdAt), desc(user.id)),
    db
      .select({
        userId: card.userId,
        slug: card.slug,
        firstName: card.firstName,
        planName: subscriptionPlan.name,
        isTrial: cardSubscription.isTrial,
        trialEndAt: cardSubscription.trialEndAt,
        currentPeriodEndAt: cardSubscription.currentPeriodEndAt,
      })
      .from(card)
      .leftJoin(cardSubscription, eq(cardSubscription.cardId, card.id))
      .leftJoin(
        subscriptionPlan,
        eq(subscriptionPlan.code, cardSubscription.planCode)
      )
      .where(isNull(card.removedAt))
      .orderBy(desc(card.createdAt), desc(card.id)),
  ]);
  const newestCard = new Map<string, (typeof cards)[number]>();
  for (const row of cards) {
    if (row.userId && !newestCard.has(row.userId)) {
      newestCard.set(row.userId, row);
    }
  }
  return users.map((row) => ({ ...row, card: newestCard.get(row.id) ?? null }));
}

export async function listOrganizationRecipients(
  audience: Exclude<EmailBlastAudience, 'users'>
) {
  const type = audience === 'communities' ? 'community' : 'company';
  const [admins, memberCounts, cardCounts] = await Promise.all([
    db
      .select({
        userId: user.id,
        name: user.name,
        email: user.email,
        organization: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          logo: organization.logo,
        },
      })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .innerJoin(user, eq(user.id, member.userId))
      .leftJoin(announcementOptOut, eq(announcementOptOut.userId, user.id))
      .where(
        and(
          eq(organization.type, type),
          eq(member.role, 'admin'),
          reachableUser
        )
      )
      .orderBy(desc(organization.createdAt), organization.id, member.createdAt),
    db
      .select({
        organizationId: member.organizationId,
        value: count(member.id),
      })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(eq(organization.type, type))
      .groupBy(member.organizationId),
    db
      .select({ organizationId: card.organizationId, value: count(card.id) })
      .from(card)
      .innerJoin(organization, eq(organization.id, card.organizationId))
      .where(and(eq(organization.type, type), isNull(card.removedAt)))
      .groupBy(card.organizationId),
  ]);
  const members = new Map(
    memberCounts.map((row) => [row.organizationId, Number(row.value)])
  );
  const cards = new Map(
    cardCounts.map((row) => [row.organizationId, Number(row.value)])
  );
  return admins.map((row) => ({
    ...row,
    organization: {
      ...row.organization,
      type,
      memberCount: members.get(row.organization.id) ?? 0,
      cardCount: cards.get(row.organization.id) ?? 0,
    },
  }));
}

export async function insertEmailBlast(values: typeof emailBlast.$inferInsert) {
  const [row] = await db.insert(emailBlast).values(values).returning();
  return row!;
}

export async function updateEmailBlastResult(id: string, failedCount: number) {
  await db
    .update(emailBlast)
    .set({ failedCount, completedAt: new Date() })
    .where(eq(emailBlast.id, id));
}

export async function existsEmailBlastSince(
  audience: EmailBlastAudience,
  subject: string,
  since: Date
) {
  const [row] = await db
    .select({ id: emailBlast.id })
    .from(emailBlast)
    .where(
      and(
        eq(emailBlast.audience, audience),
        eq(emailBlast.subject, subject),
        gte(emailBlast.createdAt, since)
      )
    )
    .limit(1);
  return !!row;
}

export function listEmailBlasts() {
  return db
    .select({
      id: emailBlast.id,
      audience: emailBlast.audience,
      subject: emailBlast.subject,
      excludedIds: emailBlast.excludedIds,
      recipientCount: emailBlast.recipientCount,
      failedCount: emailBlast.failedCount,
      createdAt: emailBlast.createdAt,
      completedAt: emailBlast.completedAt,
      sentById: user.id,
      sentByName: user.name,
    })
    .from(emailBlast)
    .leftJoin(user, eq(user.id, emailBlast.sentByUserId))
    .orderBy(desc(emailBlast.createdAt))
    .limit(200);
}

export async function insertAnnouncementOptOut(userId: string) {
  await db.insert(announcementOptOut).values({ userId }).onConflictDoNothing();
}

export async function deleteAnnouncementOptOut(userId: string) {
  await db
    .delete(announcementOptOut)
    .where(eq(announcementOptOut.userId, userId));
}

export async function findAnnouncementOptOutTarget(userId: string) {
  const [row] = await db
    .select({ email: user.email, optedOutAt: announcementOptOut.createdAt })
    .from(user)
    .leftJoin(announcementOptOut, eq(announcementOptOut.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);
  return row ?? null;
}
