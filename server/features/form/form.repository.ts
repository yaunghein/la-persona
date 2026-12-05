import {
  and,
  count,
  desc,
  eq,
  gte,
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
  organization,
} from '~~/server/db/schema';
import type { FormAnswers, FormField } from '~~/shared/contracts/form';
import type { TimezoneOffset } from '~~/shared/utils/datetime';
import { viewerDaySql } from '~~/server/utils/request-timezone';

export type FormRecord = typeof form.$inferSelect;
export type FormSourceRecord = typeof formSource.$inferSelect;

export const DEFAULT_SOURCE_NAME = 'Default';

/**
 * Confirmation copies one form may send per hour. Well above a busy booth, but
 * it stops a script from using the form to email strangers at scale.
 */
const FORM_CONFIRMATIONS_PER_HOUR = 200;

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
  fields?: FormField[];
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
      | 'fields'
      | 'isOpen'
      | 'closesAt'
      | 'maxSubmissions'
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
          sql`date_trunc('milliseconds', ${form.updatedAt}) = ${expected.updatedAt.toISOString()}::timestamp`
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
 *
 * `confirmationSkipped` says why no copy should go out: the address already
 * got one from this form today, or the form hit its hourly cap.
 */
export async function insertFormSubmission(params: {
  formId: string;
  sourceId: string;
  answers: FormAnswers;
  assertAccepting: (form: FormRecord, submissionCount: number) => void;
  /** Email answer to look for among this form's last-24h submissions. */
  confirmation?: { fieldId: string; email: string };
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

    let confirmationSkipped: 'daily_limit' | 'hourly_limit' | null = null;
    if (params.confirmation) {
      const { fieldId, email } = params.confirmation;
      const [recent] = await tx
        .select({
          toAddressToday: sql<number>`count(*) filter (where lower(${formSubmission.answers} ->> ${fieldId}) = ${email.toLowerCase()})::int`,
          lastHour: sql<number>`count(*) filter (where ${formSubmission.submittedAt} >= now() - interval '1 hour' and jsonb_exists(${formSubmission.answers}, ${fieldId}))::int`,
        })
        .from(formSubmission)
        .where(
          and(
            eq(formSubmission.formId, params.formId),
            gte(formSubmission.submittedAt, sql`now() - interval '24 hours'`)
          )
        );
      confirmationSkipped = recent?.toAddressToday
        ? 'daily_limit'
        : (recent?.lastHour ?? 0) >= FORM_CONFIRMATIONS_PER_HOUR
          ? 'hourly_limit'
          : null;
    }

    const [created] = await tx
      .insert(formSubmission)
      .values({
        formId: params.formId,
        sourceId: params.sourceId,
        answers: params.answers,
      })
      .returning();
    return { submission: created!, confirmationSkipped };
  });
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

/** Object keys of the files a form's submissions point to. */
export async function listFormFileKeys(formId: string) {
  const result = await db.execute<{ key: string }>(sql`
    select distinct answer.value ->> 'key' as key
    from ${formSubmission}, jsonb_each(${formSubmission.answers}) as answer
    where ${formSubmission.formId} = ${formId}
      and jsonb_typeof(answer.value) = 'object'
  `);
  return result.rows.map((row) => row.key);
}

export async function listFormIds() {
  const rows = await db.select({ id: form.id }).from(form);
  return rows.map((row) => row.id);
}
