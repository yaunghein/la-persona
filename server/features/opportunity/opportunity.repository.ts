import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '~~/server/db';
import {
  card,
  member,
  opportunity,
  opportunityApplication,
  opportunityEmailOptOut,
  opportunityView,
  organization,
  user,
} from '~~/server/db/schema';
import { viewerDaySql } from '~~/server/utils/request-timezone';
import type { FormAnswers } from '~~/shared/contracts/form';
import type { ApplicationStatus } from '~~/shared/contracts/opportunity';
import type { TimezoneOffset } from '~~/shared/utils/datetime';

export type OpportunityRecord = typeof opportunity.$inferSelect;
export type ApplicationRecord = typeof opportunityApplication.$inferSelect;
export type OpportunityInsert = typeof opportunity.$inferInsert;

const applicationCount = sql<number>`(
  select count(*)::int from ${opportunityApplication}
  where ${opportunityApplication.opportunityId} = ${opportunity.id}
)`;
const viewCount = sql<number>`(
  select count(*)::int from ${opportunityView}
  where ${opportunityView.opportunityId} = ${opportunity.id}
)`;

export async function findOpportunityById(opportunityId: string) {
  const [row] = await db
    .select()
    .from(opportunity)
    .where(eq(opportunity.id, opportunityId))
    .limit(1);
  return row ?? null;
}

/** Newest first, each with its application count; `userId` adds that member's application. */
export function listOrganizationOpportunities(
  organizationId: string,
  userId: string
) {
  return db
    .select({
      opportunity,
      applicationCount,
      viewCount,
      myApplication: {
        id: opportunityApplication.id,
        status: opportunityApplication.status,
      },
    })
    .from(opportunity)
    .leftJoin(
      opportunityApplication,
      and(
        eq(opportunityApplication.opportunityId, opportunity.id),
        eq(opportunityApplication.userId, userId)
      )
    )
    .where(eq(opportunity.organizationId, organizationId))
    .orderBy(desc(opportunity.createdAt));
}

export async function insertOpportunity(values: OpportunityInsert) {
  const [row] = await db.insert(opportunity).values(values).returning();
  return row!;
}

export async function updateOpportunityIfUnchanged(
  opportunityId: string,
  expected: { updatedAt: Date; hasApplications: boolean },
  values: Partial<OpportunityInsert>
) {
  return db.transaction(async (tx) => {
    // Same lock as `insertApplication`, so no application lands in between.
    await tx
      .select({ id: opportunity.id })
      .from(opportunity)
      .where(eq(opportunity.id, opportunityId))
      .for('update');
    if (values.fields) {
      const [applications] = await tx
        .select({ value: count() })
        .from(opportunityApplication)
        .where(eq(opportunityApplication.opportunityId, opportunityId));
      if ((applications?.value ?? 0) > 0 !== expected.hasApplications) {
        return null;
      }
    }
    const rows = await tx
      .update(opportunity)
      .set(values)
      .where(
        and(
          eq(opportunity.id, opportunityId),
          sql`date_trunc('milliseconds', ${opportunity.updatedAt}) = ${expected.updatedAt.toISOString()}::timestamptz`
        )
      )
      .returning();
    return rows[0] ?? null;
  });
}

/**
 * Records an announcement unless one went out within the cooldown; false when
 * it's too soon. Checked in the update itself, so two clicks can't both send.
 */
export async function claimOpportunityAnnouncement(
  opportunityId: string,
  cooldownDays: number
) {
  const rows = await db
    .update(opportunity)
    .set({ announcedAt: new Date() })
    .where(
      and(
        eq(opportunity.id, opportunityId),
        or(
          isNull(opportunity.announcedAt),
          lte(
            opportunity.announcedAt,
            sql`now() - make_interval(days => ${cooldownDays})`
          )
        )
      )
    )
    .returning({ id: opportunity.id });
  return rows.length > 0;
}

/** Deletes only while nobody has applied; false otherwise. */
export async function deleteOpportunityWithoutApplications(
  opportunityId: string
) {
  const rows = await db
    .delete(opportunity)
    .where(
      and(
        eq(opportunity.id, opportunityId),
        sql`not exists (select 1 from ${opportunityApplication} where ${opportunityApplication.opportunityId} = ${opportunityId})`
      )
    )
    .returning({ id: opportunity.id });
  return rows.length > 0;
}

export async function countApplications(opportunityId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(opportunityApplication)
    .where(eq(opportunityApplication.opportunityId, opportunityId));
  return row?.value ?? 0;
}

export async function insertOpportunityView(opportunityId: string) {
  await db.insert(opportunityView).values({ opportunityId });
}

/** The member's live community card; the oldest one if there are several. */
export async function findCommunityCard(
  userId: string,
  organizationId: string
) {
  const [row] = await db
    .select({ id: card.id })
    .from(card)
    .where(
      and(
        eq(card.userId, userId),
        eq(card.organizationId, organizationId),
        isNull(card.removedAt)
      )
    )
    .orderBy(asc(card.createdAt))
    .limit(1);
  return row ?? null;
}

export async function listOrganizers(organizationId: string) {
  return db
    .select({ userId: user.id, name: user.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(eq(member.organizationId, organizationId), eq(member.role, 'admin'))
    )
    .orderBy(asc(user.name));
}

export async function isOrganizer(userId: string, organizationId: string) {
  const [row] = await db
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, organizationId),
        eq(member.userId, userId),
        eq(member.role, 'admin')
      )
    )
    .limit(1);
  return !!row;
}

const personColumns = {
  userId: user.id,
  name: user.name,
  email: user.email,
  image: user.image,
  cardSlug: card.slug,
  firstName: card.firstName,
  lastName: card.lastName,
  avatarUrl: card.avatarUrl,
  position: card.position,
  company: card.company,
  phone: card.phone,
  phoneCountryCode: card.phoneCountryCode,
};
export type PersonRow = {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  cardSlug: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  position: string | null;
  company: string | null;
  phone: string | null;
  phoneCountryCode: string | null;
};

/** People with their live card in this organization (oldest card wins). */
export async function listPeople(organizationId: string, userIds: string[]) {
  if (!userIds.length) return new Map<string, PersonRow>();
  const rows = await db
    .select(personColumns)
    .from(user)
    .leftJoin(
      card,
      and(
        eq(card.userId, user.id),
        eq(card.organizationId, organizationId),
        isNull(card.removedAt)
      )
    )
    .where(inArray(user.id, userIds))
    .orderBy(asc(card.createdAt));
  const people = new Map<string, PersonRow>();
  for (const row of rows) {
    if (!people.has(row.userId)) people.set(row.userId, row);
  }
  return people;
}

/** Members to email about an opportunity, minus banned users and anyone who already applied or turned these emails off. */
export function listMemberRecipients(
  organizationId: string,
  opportunityId: string
) {
  return db
    .select({ userId: user.id, email: user.email, name: user.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, organizationId),
        or(isNull(user.banned), eq(user.banned, false)),
        sql`not exists (select 1 from ${opportunityApplication} where ${opportunityApplication.opportunityId} = ${opportunityId} and ${opportunityApplication.userId} = ${member.userId})`,
        sql`not exists (select 1 from ${opportunityEmailOptOut} where ${opportunityEmailOptOut.organizationId} = ${organizationId} and ${opportunityEmailOptOut.userId} = ${member.userId})`
      )
    );
}

export async function insertApplication(params: {
  opportunityId: string;
  userId: string;
  cardId: string;
  answers: FormAnswers;
  assertAccepting: (locked: OpportunityRecord, count: number) => void;
}) {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(opportunity)
      .where(eq(opportunity.id, params.opportunityId))
      .for('update');
    const [applications] = await tx
      .select({ value: count() })
      .from(opportunityApplication)
      .where(eq(opportunityApplication.opportunityId, params.opportunityId));
    params.assertAccepting(locked!, applications?.value ?? 0);

    const [created] = await tx
      .insert(opportunityApplication)
      .values({
        opportunityId: params.opportunityId,
        userId: params.userId,
        cardId: params.cardId,
        answers: params.answers,
      })
      .onConflictDoNothing()
      .returning();
    return created ?? null;
  });
}

export async function findApplicationById(applicationId: string) {
  const [row] = await db
    .select({ application: opportunityApplication, opportunity })
    .from(opportunityApplication)
    .innerJoin(
      opportunity,
      eq(opportunity.id, opportunityApplication.opportunityId)
    )
    .where(eq(opportunityApplication.id, applicationId))
    .limit(1);
  return row ?? null;
}

export async function findUserApplication(
  opportunityId: string,
  userId: string
) {
  const [row] = await db
    .select()
    .from(opportunityApplication)
    .where(
      and(
        eq(opportunityApplication.opportunityId, opportunityId),
        eq(opportunityApplication.userId, userId)
      )
    )
    .limit(1);
  return row ?? null;
}

/**
 * Moves every undecided application (not Selected, not already Not selected)
 * to Not selected with the same note, in one statement, so someone selected
 * at the same moment is never caught. Returns the applicants it moved.
 */
export async function declineRemainingApplications(
  opportunityId: string,
  values: { note: string | null; reviewerId: string }
) {
  const moved = await db
    .update(opportunityApplication)
    .set({
      status: 'not_selected',
      statusNote: values.note,
      statusChangedAt: new Date(),
      statusChangedByUserId: values.reviewerId,
    })
    .where(
      and(
        eq(opportunityApplication.opportunityId, opportunityId),
        notInArray(opportunityApplication.status, ['selected', 'not_selected'])
      )
    )
    .returning({ userId: opportunityApplication.userId });
  if (!moved.length) return [];
  return db
    .select({ email: user.email, name: user.name })
    .from(user)
    .where(
      inArray(
        user.id,
        moved.map((row) => row.userId)
      )
    );
}

/** Saves new answers only while the application is still `applied`. */
export async function updateApplicationAnswersWhileApplied(
  applicationId: string,
  answers: FormAnswers
) {
  const [row] = await db
    .update(opportunityApplication)
    .set({ answers })
    .where(
      and(
        eq(opportunityApplication.id, applicationId),
        eq(opportunityApplication.status, 'applied')
      )
    )
    .returning();
  return row ?? null;
}

export async function updateApplication(
  applicationId: string,
  values: Partial<typeof opportunityApplication.$inferInsert>,
  onlyFromStatus?: ApplicationStatus
) {
  const [row] = await db
    .update(opportunityApplication)
    .set(values)
    .where(
      and(
        eq(opportunityApplication.id, applicationId),
        onlyFromStatus
          ? eq(opportunityApplication.status, onlyFromStatus)
          : undefined
      )
    )
    .returning();
  return row ?? null;
}

const applicantColumns = {
  application: opportunityApplication,
  applicant: personColumns,
};

/** Applicants with the card they applied with. */
function selectApplications() {
  return db
    .select(applicantColumns)
    .from(opportunityApplication)
    .innerJoin(user, eq(user.id, opportunityApplication.userId))
    .leftJoin(card, eq(card.id, opportunityApplication.cardId));
}

export async function listApplications(
  opportunityId: string,
  options: { status?: ApplicationStatus; limit?: number; offset?: number }
) {
  const where = and(
    eq(opportunityApplication.opportunityId, opportunityId),
    options.status
      ? eq(opportunityApplication.status, options.status)
      : undefined
  );
  let query = selectApplications()
    .where(where)
    .orderBy(desc(opportunityApplication.submittedAt))
    .$dynamic();
  if (options.limit !== undefined) query = query.limit(options.limit);
  if (options.offset !== undefined) query = query.offset(options.offset);

  const [items, statusRows] = await Promise.all([
    query,
    db
      .select({ status: opportunityApplication.status, value: count() })
      .from(opportunityApplication)
      .where(eq(opportunityApplication.opportunityId, opportunityId))
      .groupBy(opportunityApplication.status),
  ]);
  return { items, statusRows };
}

export async function findApplicationWithApplicant(applicationId: string) {
  const [row] = await selectApplications()
    .where(eq(opportunityApplication.id, applicationId))
    .limit(1);
  return row ?? null;
}

/** The member's applications in communities they still belong to, newest first. */
export function listUserApplications(userId: string) {
  return db
    .select({
      application: opportunityApplication,
      opportunity,
      applicationCount,
      organizationSlug: organization.slug,
      organizationTimeZone: organization.timeZone,
    })
    .from(opportunityApplication)
    .innerJoin(
      opportunity,
      eq(opportunity.id, opportunityApplication.opportunityId)
    )
    .innerJoin(organization, eq(organization.id, opportunity.organizationId))
    .innerJoin(
      member,
      and(
        eq(member.organizationId, opportunity.organizationId),
        eq(member.userId, userId)
      )
    )
    .where(eq(opportunityApplication.userId, userId))
    .orderBy(desc(opportunityApplication.submittedAt));
}

export async function countApplicationsWithFileKeys(
  opportunityId: string,
  keys: string[],
  exceptApplicationId?: string
) {
  const result = await db.execute<{ value: number }>(sql`
    select count(*)::int as value
    from ${opportunityApplication}, jsonb_each(${opportunityApplication.answers}) as answer
    where ${opportunityApplication.opportunityId} = ${opportunityId}
      ${exceptApplicationId ? sql`and ${opportunityApplication.id} <> ${exceptApplicationId}` : sql``}
      and jsonb_typeof(answer.value) = 'object'
      and answer.value ->> 'key' in ${keys}
  `);
  return result.rows[0]?.value ?? 0;
}

export async function summarizeOpportunityActivity(
  opportunityId: string,
  options: { since: Date; timezoneOffset?: TimezoneOffset }
) {
  const [applications, views, applicationDays, viewDays, statusRows] =
    await Promise.all([
      countApplications(opportunityId),
      db
        .select({ value: count() })
        .from(opportunityView)
        .where(eq(opportunityView.opportunityId, opportunityId)),
      db
        .select({
          date: viewerDaySql(
            opportunityApplication.submittedAt,
            options.timezoneOffset
          ).as('day'),
          value: count(),
        })
        .from(opportunityApplication)
        .where(
          and(
            eq(opportunityApplication.opportunityId, opportunityId),
            gte(opportunityApplication.submittedAt, options.since)
          )
        )
        .groupBy(sql`day`),
      db
        .select({
          date: viewerDaySql(
            opportunityView.viewedAt,
            options.timezoneOffset
          ).as('day'),
          value: count(),
        })
        .from(opportunityView)
        .where(
          and(
            eq(opportunityView.opportunityId, opportunityId),
            gte(opportunityView.viewedAt, options.since)
          )
        )
        .groupBy(sql`day`),
      db
        .select({ status: opportunityApplication.status, value: count() })
        .from(opportunityApplication)
        .where(eq(opportunityApplication.opportunityId, opportunityId))
        .groupBy(opportunityApplication.status),
    ]);
  return {
    applications,
    views: views[0]?.value ?? 0,
    applicationDays,
    viewDays,
    statusRows,
  };
}

export async function countChoiceAnswers(
  opportunityId: string,
  fieldIds: string[]
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{
    field_id: string;
    option_id: string;
    picks: number;
  }>(sql`
    select answer.key as field_id, choice.value as option_id, count(*)::int as picks
    from ${opportunityApplication},
      jsonb_each(${opportunityApplication.answers}) as answer,
      jsonb_array_elements_text(
        case jsonb_typeof(answer.value)
          when 'array' then answer.value
          else jsonb_build_array(answer.value)
        end
      ) as choice
    where ${opportunityApplication.opportunityId} = ${opportunityId}
      and answer.key in ${fieldIds}
    group by answer.key, choice.value
  `);
  return result.rows;
}

/** Grid picks per row and column; see the forms version for the grouping sets. */
export async function countGridAnswers(
  opportunityId: string,
  fieldIds: string[]
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{
    field_id: string;
    row_id: string;
    column_id: string | null;
    picks: number;
    answered: number;
  }>(sql`
    select answer.key as field_id, grid_row.key as row_id,
      pick.value as column_id, count(*)::int as picks,
      count(distinct ${opportunityApplication.id})::int as answered
    from ${opportunityApplication},
      jsonb_each(${opportunityApplication.answers}) as answer,
      jsonb_each(
        case jsonb_typeof(answer.value) when 'object' then answer.value else '{}'::jsonb end
      ) as grid_row,
      jsonb_array_elements_text(
        case jsonb_typeof(grid_row.value)
          when 'array' then grid_row.value
          else jsonb_build_array(grid_row.value)
        end
      ) as pick
    where ${opportunityApplication.opportunityId} = ${opportunityId}
      and answer.key in ${fieldIds}
    group by grouping sets ((answer.key, grid_row.key, pick.value), (answer.key, grid_row.key))
  `);
  return result.rows;
}

export async function countScaleAnswers(
  opportunityId: string,
  fieldIds: string[]
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{
    field_id: string;
    value: number;
    picks: number;
  }>(sql`
    select answer.key as field_id, (answer.value)::int as value,
      count(*)::int as picks
    from ${opportunityApplication}, jsonb_each(${opportunityApplication.answers}) as answer
    where ${opportunityApplication.opportunityId} = ${opportunityId}
      and answer.key in ${fieldIds}
      and jsonb_typeof(answer.value) = 'number'
    group by answer.key, answer.value
  `);
  return result.rows;
}

export async function countAnsweredFields(
  opportunityId: string,
  fieldIds: string[]
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{ field_id: string; answered: number }>(sql`
    select answer.key as field_id, count(*)::int as answered
    from ${opportunityApplication}, jsonb_each(${opportunityApplication.answers}) as answer
    where ${opportunityApplication.opportunityId} = ${opportunityId}
      and answer.key in ${fieldIds}
    group by answer.key
  `);
  return result.rows;
}

/** Back office: every community's opportunities, newest first. */
export async function listAllOpportunities(limit: number, offset: number) {
  const [items, total] = await Promise.all([
    db
      .select({
        opportunity,
        organization: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
        },
        applicationCount,
      })
      .from(opportunity)
      .innerJoin(organization, eq(organization.id, opportunity.organizationId))
      .orderBy(desc(opportunity.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(opportunity),
  ]);
  return { items, total: total[0]?.value ?? 0 };
}
