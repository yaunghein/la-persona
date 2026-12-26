import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  max,
  sql,
} from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { db } from '~~/server/db';
import {
  form,
  formSource,
  formSubmission,
  formView,
  member,
  organization,
  user,
} from '~~/server/db/schema';
import type { FormAnswers, FormField } from '~~/shared/contracts/form';
import type { TimezoneOffset } from '~~/shared/utils/datetime';
import { viewerDaySql } from '~~/server/utils/request-timezone';

export type FormRecord = typeof form.$inferSelect;
export type FormSourceRecord = typeof formSource.$inferSelect;

export const DEFAULT_SOURCE_NAME = 'Default';

export async function findFormById(formId: string) {
  const rows = await db.select().from(form).where(eq(form.id, formId));
  return rows[0] ?? null;
}

export async function listOrganizationForms(
  organizationId: string,
  archived: boolean
) {
  const submissions = db
    .select({
      formId: formSubmission.formId,
      submissionCount: count().as('submission_count'),
      lastSubmittedAt: max(formSubmission.submittedAt).as('last_submitted_at'),
    })
    .from(formSubmission)
    .groupBy(formSubmission.formId)
    .as('submissions');
  const views = db
    .select({
      formId: formView.formId,
      viewCount: count().as('view_count'),
    })
    .from(formView)
    .groupBy(formView.formId)
    .as('views');
  const sources = db
    .select({
      formId: formSource.formId,
      sourceCount: count().as('source_count'),
    })
    .from(formSource)
    .where(isNull(formSource.archivedAt))
    .groupBy(formSource.formId)
    .as('sources');

  return db
    .select({
      form,
      submissionCount: sql<number>`coalesce(${submissions.submissionCount}, 0)::int`,
      lastSubmittedAt: submissions.lastSubmittedAt,
      viewCount: sql<number>`coalesce(${views.viewCount}, 0)::int`,
      sourceCount: sql<number>`coalesce(${sources.sourceCount}, 0)::int`,
    })
    .from(form)
    .leftJoin(submissions, eq(submissions.formId, form.id))
    .leftJoin(views, eq(views.formId, form.id))
    .leftJoin(sources, eq(sources.formId, form.id))
    .where(
      and(
        eq(form.organizationId, organizationId),
        archived ? isNotNull(form.archivedAt) : isNull(form.archivedAt)
      )
    )
    .orderBy(desc(form.createdAt));
}

/** Every form starts with a "Default" QR so it has a link right away. */
export async function insertFormWithDefaultSource(values: {
  organizationId: string;
  title: string;
  description?: string;
  submitLabel?: string | null;
  successButtonLabel?: string | null;
  successButtonUrl?: string | null;
  imageKey?: string | null;
  themeColor?: string | null;
  themeMode?: FormRecord['themeMode'];
  fields?: FormField[];
  notifyUserIds?: string[];
  createdByUserId: string;
}) {
  return db.transaction(async (tx) => {
    const [created] = await tx.insert(form).values(values).returning();
    await tx
      .insert(formSource)
      .values({ formId: created!.id, name: DEFAULT_SOURCE_NAME });
    return created!;
  });
}

/**
 * Saves only if nobody else saved since `expectedUpdatedAt`, and new fields
 * were merged knowing whether the form has responses (the first one may land
 * mid-save); returns `null` otherwise. Compared at millisecond precision,
 * which is all JS dates carry.
 */
export async function updateFormIfUnchanged(
  formId: string,
  expected: { updatedAt: Date; hasSubmissions: boolean },
  values: Partial<
    Pick<
      FormRecord,
      | 'title'
      | 'description'
      | 'submitLabel'
      | 'successButtonLabel'
      | 'successButtonUrl'
      | 'imageKey'
      | 'themeColor'
      | 'themeMode'
      | 'fields'
      | 'isOpen'
      | 'closesAt'
      | 'maxSubmissions'
      | 'notifyUserIds'
      | 'archivedAt'
    >
  >
) {
  return db.transaction(async (tx) => {
    // Same lock as `insertFormSubmission`, so no response lands in between.
    await tx
      .select({ id: form.id })
      .from(form)
      .where(eq(form.id, formId))
      .for('update');
    if (values.fields) {
      const [submissions] = await tx
        .select({ value: count() })
        .from(formSubmission)
        .where(eq(formSubmission.formId, formId));
      if ((submissions?.value ?? 0) > 0 !== expected.hasSubmissions)
        return null;
    }
    const rows = await tx
      .update(form)
      .set(values)
      .where(
        and(
          eq(form.id, formId),
          sql`date_trunc('milliseconds', ${form.updatedAt}) = ${expected.updatedAt.toISOString()}::timestamptz`
        )
      )
      .returning();
    return rows[0] ?? null;
  });
}

export async function countFormSubmissions(formId: string) {
  const rows = await db
    .select({ value: count() })
    .from(formSubmission)
    .where(eq(formSubmission.formId, formId));
  return rows[0]?.value ?? 0;
}

export async function listFormSources(formId: string) {
  const submissions = db
    .select({
      sourceId: formSubmission.sourceId,
      submissionCount: count().as('submission_count'),
      lastSubmittedAt: max(formSubmission.submittedAt).as('last_submitted_at'),
    })
    .from(formSubmission)
    .where(eq(formSubmission.formId, formId))
    .groupBy(formSubmission.sourceId)
    .as('submissions');
  const views = db
    .select({
      sourceId: formView.sourceId,
      viewCount: count().as('view_count'),
    })
    .from(formView)
    .where(eq(formView.formId, formId))
    .groupBy(formView.sourceId)
    .as('views');

  return db
    .select({
      source: formSource,
      submissionCount: sql<number>`coalesce(${submissions.submissionCount}, 0)::int`,
      lastSubmittedAt: submissions.lastSubmittedAt,
      viewCount: sql<number>`coalesce(${views.viewCount}, 0)::int`,
    })
    .from(formSource)
    .leftJoin(submissions, eq(submissions.sourceId, formSource.id))
    .leftJoin(views, eq(views.sourceId, formSource.id))
    .where(eq(formSource.formId, formId))
    .orderBy(formSource.createdAt);
}

/** A QR with its form and the organization that owns it. */
export async function findFormSourceContext(sourceId: string) {
  const rows = await db
    .select({ source: formSource, form, organization })
    .from(formSource)
    .innerJoin(form, eq(form.id, formSource.formId))
    .innerJoin(organization, eq(organization.id, form.organizationId))
    .where(eq(formSource.id, sourceId));
  return rows[0] ?? null;
}

export async function countActiveFormSources(formId: string) {
  const rows = await db
    .select({ value: count() })
    .from(formSource)
    .where(and(eq(formSource.formId, formId), isNull(formSource.archivedAt)));
  return rows[0]?.value ?? 0;
}

export async function deleteForm(formId: string) {
  await db.delete(form).where(eq(form.id, formId));
}

export async function insertFormSource(formId: string, name: string) {
  const [created] = await db
    .insert(formSource)
    .values({ formId, name })
    .returning();
  return created!;
}

/** Views cascade; responses don't (see `formSubmission.sourceId`), so they go first. */
export async function deleteFormSourceWithSubmissions(sourceId: string) {
  return db.transaction(async (tx) => {
    const submissions = await tx
      .delete(formSubmission)
      .where(eq(formSubmission.sourceId, sourceId))
      .returning({ answers: formSubmission.answers });
    await tx.delete(formSource).where(eq(formSource.id, sourceId));
    return submissions;
  });
}

export async function updateFormSource(
  sourceId: string,
  values: Partial<Pick<FormSourceRecord, 'name' | 'archivedAt'>>
) {
  const [updated] = await db
    .update(formSource)
    .set(values)
    .where(eq(formSource.id, sourceId))
    .returning();
  return updated!;
}

export async function listFormSubmissions(
  formId: string,
  options: { sourceId?: string; limit?: number; offset?: number }
) {
  const where = and(
    eq(formSubmission.formId, formId),
    options.sourceId ? eq(formSubmission.sourceId, options.sourceId) : undefined
  );
  const query = db
    .select({
      id: formSubmission.id,
      sourceId: formSubmission.sourceId,
      sourceName: formSource.name,
      submittedAt: formSubmission.submittedAt,
      answers: formSubmission.answers,
    })
    .from(formSubmission)
    .innerJoin(formSource, eq(formSource.id, formSubmission.sourceId))
    .where(where)
    .orderBy(desc(formSubmission.submittedAt), desc(formSubmission.id))
    .$dynamic();
  if (options.limit !== undefined) query.limit(options.limit);
  if (options.offset !== undefined) query.offset(options.offset);

  const [items, totals] = await Promise.all([
    query,
    db.select({ value: count() }).from(formSubmission).where(where),
  ]);
  return { items, total: totals[0]?.value ?? 0 };
}

/** The deleted response, or `null` when the form has no such response. */
export async function deleteFormSubmission(
  formId: string,
  submissionId: string
) {
  const rows = await db
    .delete(formSubmission)
    .where(
      and(
        eq(formSubmission.id, submissionId),
        eq(formSubmission.formId, formId)
      )
    )
    .returning({ answers: formSubmission.answers });
  return rows[0] ?? null;
}

export async function findFormSubmission(formId: string, submissionId: string) {
  const rows = await db
    .select()
    .from(formSubmission)
    .where(
      and(
        eq(formSubmission.id, submissionId),
        eq(formSubmission.formId, formId)
      )
    );
  return rows[0] ?? null;
}

/** Responses of a form that already point to one of these files. */
export async function countSubmissionsWithFileKeys(
  formId: string,
  keys: string[]
) {
  const result = await db.execute<{ value: number }>(sql`
    select count(*)::int as value
    from ${formSubmission}, jsonb_each(${formSubmission.answers}) as answer
    where ${formSubmission.formId} = ${formId}
      and jsonb_typeof(answer.value) = 'object'
      and answer.value ->> 'key' in ${keys}
  `);
  return result.rows[0]?.value ?? 0;
}

/**
 * Locks the form row so concurrent submissions see each other's count, then
 * re-checks the form with `assertAccepting` before inserting. That keeps
 * `maxSubmissions` exact when the last spots are taken at the same moment.
 */
export async function insertFormSubmission(params: {
  formId: string;
  sourceId: string;
  answers: FormAnswers;
  assertAccepting: (form: FormRecord, submissionCount: number) => void;
}) {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(form)
      .where(eq(form.id, params.formId))
      .for('update');
    const [submissions] = await tx
      .select({ value: count() })
      .from(formSubmission)
      .where(eq(formSubmission.formId, params.formId));
    params.assertAccepting(locked!, submissions?.value ?? 0);

    const [created] = await tx
      .insert(formSubmission)
      .values({
        formId: params.formId,
        sourceId: params.sourceId,
        answers: params.answers,
      })
      .returning();
    return created!;
  });
}

/** Of these users, the ones who are still organizers (admins) of the organization. */
export async function listFormNotifyRecipients(
  organizationId: string,
  userIds: string[]
) {
  if (!userIds.length) return [];
  return db
    .select({ userId: user.id, name: user.name, email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, organizationId),
        eq(member.role, 'admin'),
        inArray(member.userId, userIds)
      )
    );
}

export async function insertFormView(formId: string, sourceId: string) {
  await db.insert(formView).values({ formId, sourceId });
}

export async function summarizeFormActivity(
  formId: string,
  options: { sourceId?: string; since: Date; timezoneOffset?: TimezoneOffset }
) {
  const bySource = (column: AnyPgColumn) =>
    options.sourceId ? eq(column, options.sourceId) : undefined;
  const submissionWhere = and(
    eq(formSubmission.formId, formId),
    bySource(formSubmission.sourceId)
  );
  const viewWhere = and(
    eq(formView.formId, formId),
    bySource(formView.sourceId)
  );

  const [submissionTotal, viewTotal, submissionDays, viewDays] =
    await Promise.all([
      db.select({ value: count() }).from(formSubmission).where(submissionWhere),
      db.select({ value: count() }).from(formView).where(viewWhere),
      db
        .select({
          date: viewerDaySql(
            formSubmission.submittedAt,
            options.timezoneOffset
          ).as('day'),
          value: count(),
        })
        .from(formSubmission)
        .where(
          and(submissionWhere, gte(formSubmission.submittedAt, options.since))
        )
        .groupBy(sql`day`),
      db
        .select({
          date: viewerDaySql(formView.viewedAt, options.timezoneOffset).as(
            'day'
          ),
          value: count(),
        })
        .from(formView)
        .where(and(viewWhere, gte(formView.viewedAt, options.since)))
        .groupBy(sql`day`),
    ]);

  return {
    submissions: submissionTotal[0]?.value ?? 0,
    views: viewTotal[0]?.value ?? 0,
    submissionDays,
    viewDays,
  };
}

/** How often each option id was picked in a radio or checkbox field. */
export async function countChoiceAnswers(
  formId: string,
  fieldIds: string[],
  sourceId?: string
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{
    field_id: string;
    option_id: string;
    picks: number;
  }>(sql`
    select answer.key as field_id, choice.value as option_id, count(*)::int as picks
    from ${formSubmission},
      jsonb_each(${formSubmission.answers}) as answer,
      jsonb_array_elements_text(
        case jsonb_typeof(answer.value)
          when 'array' then answer.value
          else jsonb_build_array(answer.value)
        end
      ) as choice
    where ${formSubmission.formId} = ${formId}
      and answer.key in ${fieldIds}
      ${sourceId ? sql`and ${formSubmission.sourceId} = ${sourceId}` : sql``}
    group by answer.key, choice.value
  `);
  return result.rows;
}

/**
 * Grid picks per row and column. The `(field, row)` grouping set has no
 * column: its `answered` is how many submissions answered that row.
 */
export async function countGridAnswers(
  formId: string,
  fieldIds: string[],
  sourceId?: string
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
      count(distinct ${formSubmission.id})::int as answered
    from ${formSubmission},
      jsonb_each(${formSubmission.answers}) as answer,
      jsonb_each(
        case jsonb_typeof(answer.value) when 'object' then answer.value else '{}'::jsonb end
      ) as grid_row,
      jsonb_array_elements_text(
        case jsonb_typeof(grid_row.value)
          when 'array' then grid_row.value
          else jsonb_build_array(grid_row.value)
        end
      ) as pick
    where ${formSubmission.formId} = ${formId}
      and answer.key in ${fieldIds}
      ${sourceId ? sql`and ${formSubmission.sourceId} = ${sourceId}` : sql``}
    group by grouping sets ((answer.key, grid_row.key, pick.value), (answer.key, grid_row.key))
  `);
  return result.rows;
}

export async function countScaleAnswers(
  formId: string,
  fieldIds: string[],
  sourceId?: string
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{
    field_id: string;
    value: number;
    picks: number;
  }>(sql`
    select answer.key as field_id, (answer.value)::int as value,
      count(*)::int as picks
    from ${formSubmission}, jsonb_each(${formSubmission.answers}) as answer
    where ${formSubmission.formId} = ${formId}
      and answer.key in ${fieldIds}
      and jsonb_typeof(answer.value) = 'number'
      ${sourceId ? sql`and ${formSubmission.sourceId} = ${sourceId}` : sql``}
    group by answer.key, answer.value
  `);
  return result.rows;
}

/** How many submissions answered each field at all. */
export async function countAnsweredFields(
  formId: string,
  fieldIds: string[],
  sourceId?: string
) {
  if (!fieldIds.length) return [];
  const result = await db.execute<{ field_id: string; answered: number }>(sql`
    select answer.key as field_id, count(*)::int as answered
    from ${formSubmission}, jsonb_each(${formSubmission.answers}) as answer
    where ${formSubmission.formId} = ${formId}
      and answer.key in ${fieldIds}
      ${sourceId ? sql`and ${formSubmission.sourceId} = ${sourceId}` : sql``}
    group by answer.key
  `);
  return result.rows;
}
