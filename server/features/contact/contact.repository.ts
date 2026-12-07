import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '~~/server/db';
import {
  card,
  cardAssignment,
  contactExchange,
  department,
  contactExchangeBeforePlatform,
  contactLabel,
  contactLabelAssignment,
  event,
  organization,
} from '~~/server/db/schema';

const personaCard = alias(card, 'persona_card');

export type ContactScope =
  /** All contacts of an organization's cards, optionally only one owner's cards. */
  | { organizationId: string; cardOwnerUserId?: string }
  /** Contacts of the caller's workspace cards, from their own holding of each. */
  | { cardIds: string[]; holderUserId: string };

export type ContactFilter = {
  cardId?: string;
  departmentId?: string;
  eventId?: string;
  /** Contacts carrying any of these labels; only `labelOwnerUserId`'s labels count. */
  labelIds?: string[];
  labelOwnerUserId: string;
  q?: string;
  /** When set, company-card contacts from other holders stay hidden. */
  assignmentUserId?: string;
  limit: number;
  offset: number;
};

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function holderAssignmentCondition(userId: string) {
  return or(
    isNull(contactExchange.cardAssignmentId),
    inArray(
      contactExchange.cardAssignmentId,
      db
        .select({ id: cardAssignment.id })
        .from(cardAssignment)
        .where(
          and(eq(cardAssignment.userId, userId), isNull(cardAssignment.endedAt))
        )
    )
  );
}

function scopeCondition(scope: ContactScope): SQL | undefined {
  if ('cardIds' in scope) {
    return scope.cardIds.length
      ? and(
          inArray(contactExchange.cardId, scope.cardIds),
          holderAssignmentCondition(scope.holderUserId)
        )
      : undefined;
  }
  return and(
    eq(card.organizationId, scope.organizationId),
    scope.cardOwnerUserId ? eq(card.userId, scope.cardOwnerUserId) : undefined
  );
}

function searchCondition(q: string | undefined): SQL | undefined {
  if (!q) return undefined;
  const pattern = `%${escapeLikePattern(q)}%`;
  return or(
    ilike(contactExchange.name, pattern),
    ilike(contactExchange.phone, pattern),
    ilike(contactExchange.email, pattern),
    ilike(contactExchange.company, pattern),
    ilike(contactExchange.position, pattern),
    ilike(contactExchange.note, pattern),
    ilike(personaCard.firstName, pattern),
    ilike(personaCard.lastName, pattern),
    ilike(personaCard.email, pattern),
    ilike(personaCard.company, pattern),
    ilike(personaCard.position, pattern)
  );
}

function labelCondition(filter: ContactFilter): SQL | undefined {
  if (!filter.labelIds?.length) return undefined;
  return inArray(
    contactExchange.id,
    db
      .select({ id: contactLabelAssignment.contactId })
      .from(contactLabelAssignment)
      .innerJoin(
        contactLabel,
        eq(contactLabel.id, contactLabelAssignment.labelId)
      )
      .where(
        and(
          inArray(contactLabelAssignment.labelId, filter.labelIds),
          eq(contactLabel.userId, filter.labelOwnerUserId)
        )
      )
  );
}

function selectContactRows() {
  return (
    db
      .select({
        contact: contactExchange,
        card: {
          id: card.id,
          slug: card.slug,
          firstName: card.firstName,
          lastName: card.lastName,
        },
        organizationSlug: organization.slug,
        organizationName: organization.name,
        organizationType: organization.type,
        holderName: cardAssignment.holderName,
        holdingEndedAt: cardAssignment.endedAt,
        departmentName: department.name,
        event: { id: event.id, title: event.title, startsAt: event.startsAt },
        personaCard: {
          id: personaCard.id,
          slug: personaCard.slug,
          firstName: personaCard.firstName,
          lastName: personaCard.lastName,
          phone: personaCard.phone,
          phoneCountryCode: personaCard.phoneCountryCode,
          email: personaCard.email,
          company: personaCard.company,
          position: personaCard.position,
          avatarUrl: personaCard.avatarUrl,
        },
      })
      .from(contactExchange)
      .innerJoin(card, eq(contactExchange.cardId, card.id))
      .innerJoin(organization, eq(card.organizationId, organization.id))
      // A removed card no longer feeds live details; the exchange snapshot shows instead.
      .leftJoin(
        personaCard,
        and(
          eq(contactExchange.laPersonaCardId, personaCard.id),
          isNull(personaCard.removedAt)
        )
      )
      .leftJoin(event, eq(contactExchange.eventId, event.id))
      .leftJoin(
        cardAssignment,
        eq(cardAssignment.id, contactExchange.cardAssignmentId)
      )
      .leftJoin(department, eq(department.id, card.departmentId))
  );
}

export async function listContacts(scope: ContactScope, filter: ContactFilter) {
  const scoped = scopeCondition(scope);
  if (!scoped) return { rows: [], total: 0 };

  const where = and(
    scoped,
    filter.cardId ? eq(contactExchange.cardId, filter.cardId) : undefined,
    filter.departmentId
      ? eq(card.departmentId, filter.departmentId)
      : undefined,
    filter.eventId ? eq(contactExchange.eventId, filter.eventId) : undefined,
    labelCondition(filter),
    searchCondition(filter.q),
    filter.assignmentUserId
      ? holderAssignmentCondition(filter.assignmentUserId)
      : undefined
  );

  const [rows, [totals]] = await Promise.all([
    selectContactRows()
      .where(where)
      .orderBy(desc(contactExchange.createdAt))
      .limit(filter.limit)
      .offset(filter.offset),
    db
      .select({ total: count() })
      .from(contactExchange)
      .innerJoin(card, eq(contactExchange.cardId, card.id))
      .leftJoin(
        personaCard,
        eq(contactExchange.laPersonaCardId, personaCard.id)
      )
      .where(where),
  ]);

  return { rows, total: totals?.total ?? 0 };
}

export type ContactRow = Awaited<
  ReturnType<typeof listContacts>
>['rows'][number];

export async function getContactRow(contactId: string) {
  const [row] = await selectContactRows()
    .where(eq(contactExchange.id, contactId))
    .limit(1);
  if (!row) throw notFound('Contact');
  return row;
}

/** The contact with the card that owns it, for authorization. */
export async function findContactOwnership(contactId: string) {
  const [row] = await db
    .select({
      id: contactExchange.id,
      cardId: card.id,
      cardOrganizationId: card.organizationId,
      cardUserId: card.userId,
      cardRemovedAt: card.removedAt,
      cardAssignmentId: contactExchange.cardAssignmentId,
      assignmentUserId: cardAssignment.userId,
      assignmentEndedAt: cardAssignment.endedAt,
      source: contactExchange.source,
      liveCardId: personaCard.id,
    })
    .from(contactExchange)
    .innerJoin(card, eq(contactExchange.cardId, card.id))
    .leftJoin(
      cardAssignment,
      eq(cardAssignment.id, contactExchange.cardAssignmentId)
    )
    .leftJoin(
      personaCard,
      and(
        eq(contactExchange.laPersonaCardId, personaCard.id),
        isNull(personaCard.removedAt)
      )
    )
    .where(eq(contactExchange.id, contactId))
    .limit(1);
  return row ?? null;
}

/** The distinct events on contacts in scope, newest first, for the "where you met" filter. */
export async function listContactEvents(scope: ContactScope) {
  const scoped = scopeCondition(scope);
  if (!scoped) return [];
  return db
    .selectDistinct({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
    })
    .from(contactExchange)
    .innerJoin(card, eq(contactExchange.cardId, card.id))
    .innerJoin(event, eq(contactExchange.eventId, event.id))
    .where(scoped)
    .orderBy(desc(event.startsAt));
}

export async function updateContact(
  contactId: string,
  values: Partial<
    Pick<
      typeof contactExchange.$inferInsert,
      | 'note'
      | 'eventId'
      | 'name'
      | 'position'
      | 'company'
      | 'phone'
      | 'phoneCountryCode'
      | 'email'
    >
  >
) {
  await db
    .update(contactExchange)
    .set(values)
    .where(eq(contactExchange.id, contactId));
}

export async function deleteContact(contactId: string) {
  await db.delete(contactExchange).where(eq(contactExchange.id, contactId));
}

async function assignmentFor(cardId: string | null | undefined) {
  if (!cardId) return null;
  const { openAssignmentId } =
    await import('~~/server/features/organization/company.service');
  return openAssignmentId(cardId);
}

export async function insertContact(
  values: typeof contactExchange.$inferInsert
) {
  const [inserted] = await db
    .insert(contactExchange)
    .values({
      ...values,
      cardAssignmentId:
        values.cardAssignmentId ?? (await assignmentFor(values.cardId)),
    })
    .returning();
  if (!inserted) throw new Error('Contact insert returned no row.');
  return inserted;
}

type SeamlessContactValues = {
  cardId: string;
  name: string;
  phone: string;
  phoneCountryCode: string | null;
  email: string | null;
  company: string | null;
  position: string | null;
  laPersonaUserId: string | null;
  laPersonaCardId: string;
  eventId: string | null;
};

/**
 * Saves both directions of a seamless exchange in one transaction and links
 * them as reciprocal. Re-exchanging updates the existing pair.
 */
export async function upsertSeamlessExchange(
  ownerSide: SeamlessContactValues,
  visitorSide: SeamlessContactValues
) {
  return db.transaction(async (tx) => {
    const upsert = async (values: SeamlessContactValues) => {
      const row = {
        ...values,
        source: 'seamless_exchange' as const,
        cardAssignmentId: await assignmentFor(values.cardId),
      };
      // A re-exchange with the same holder updates their row; a new holder
      // gets a new row. Away from an event it keeps where they first met.
      const { eventId, ...withoutEvent } = row;
      const [saved] = await tx
        .insert(contactExchange)
        .values(row)
        .onConflictDoUpdate({
          ...(row.cardAssignmentId
            ? {
                target: [
                  contactExchange.cardId,
                  contactExchange.laPersonaUserId,
                  contactExchange.cardAssignmentId,
                ],
                targetWhere: sql`${contactExchange.cardAssignmentId} IS NOT NULL`,
              }
            : {
                target: [
                  contactExchange.cardId,
                  contactExchange.laPersonaUserId,
                ],
                targetWhere: sql`${contactExchange.cardAssignmentId} IS NULL`,
              }),
          set: { ...(eventId ? row : withoutEvent), updatedAt: new Date() },
        })
        .returning({ id: contactExchange.id });
      if (!saved) throw new Error('Seamless exchange upsert returned no row.');
      return saved.id;
    };

    const ownerContactId = await upsert(ownerSide);
    const visitorContactId = await upsert(visitorSide);

    await Promise.all([
      tx
        .update(contactExchange)
        .set({ reciprocalExchangeId: visitorContactId, updatedAt: new Date() })
        .where(eq(contactExchange.id, ownerContactId)),
      tx
        .update(contactExchange)
        .set({ reciprocalExchangeId: ownerContactId, updatedAt: new Date() })
        .where(eq(contactExchange.id, visitorContactId)),
    ]);

    return { ownerContactId, visitorContactId };
  });
}

export async function insertLegacyContactExchange(
  values: typeof contactExchangeBeforePlatform.$inferInsert
) {
  const [inserted] = await db
    .insert(contactExchangeBeforePlatform)
    .values(values)
    .returning({ id: contactExchangeBeforePlatform.id });
  if (!inserted) throw new Error('Legacy contact insert returned no row.');
  return inserted;
}

/** Connections made at an event, for the event overview. */
export async function countContactsByEventId(eventId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(contactExchange)
    .where(eq(contactExchange.eventId, eventId));
  return row?.value ?? 0;
}

/** Contacts per card, for member "connections" counts. */
export async function countContactsByCardIds(cardIds: string[]) {
  if (!cardIds.length) return new Map<string, number>();
  const rows = await db
    .select({ cardId: contactExchange.cardId, value: count() })
    .from(contactExchange)
    .where(inArray(contactExchange.cardId, cardIds))
    .groupBy(contactExchange.cardId);
  return new Map(
    rows.flatMap((row) =>
      row.cardId ? [[row.cardId, Number(row.value)] as const] : []
    )
  );
}
