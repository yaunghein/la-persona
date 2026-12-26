import { findMembership } from '~~/server/features/organization/community.repository';
import { nanoid } from 'nanoid';
import {
  countAnsweredFields,
  countActiveFormSources,
  countSubmissionsWithFileKeys,
  countChoiceAnswers,
  countFormSubmissions,
  countGridAnswers,
  countScaleAnswers,
  deleteForm,
  deleteFormSourceWithSubmissions,
  deleteFormSubmission,
  findFormSourceContext,
  findFormSubmission,
  insertFormSource,
  insertFormSubmission,
  insertFormWithDefaultSource,
  listFormNotifyRecipients,
  listFormSources,
  listFormSubmissions,
  listOrganizationForms,
  summarizeFormActivity,
  updateFormIfUnchanged,
  updateFormSource,
  type FormRecord,
  type FormSourceRecord,
} from '~~/server/features/form/form.repository';
import {
  toFormDetail,
  toFormSource,
  toFormSummary,
  toPublicForm,
} from '~~/server/features/form/form.mapper';
import { sendFormResponseToOrganizer } from '~~/server/features/form/form.notifications';
import { readImageSizes } from '~~/server/lib/image-dimensions';
import {
  FILE_EXTENSIONS,
  answerCsvColumns,
  fileKeysOf,
  toChoiceStats,
  toGridStats,
  toScaleStats,
  mergeFields,
  resolveFileAnswers,
  submissionSchema,
} from '~~/server/features/form/form-fields.service';
import { toCsv } from '~~/server/lib/csv';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import { verifyTurnstileToken } from '~~/server/lib/turnstile';
import {
  createDownloadUrl,
  createUploadTicket,
  deleteObjects,
  listObjectsUnder,
} from '~~/server/lib/object-storage';
import type { Page } from '~~/shared/contracts/collection';
import {
  FORM_SOURCES_MAX,
  formClosedReason,
  isChoiceField,
  isFormFileAnswer,
  isGridField,
  visibleFieldOptions,
  visibleFieldRows,
  visibleFormFields,
  type CreateFormUploadRequest,
  type FormAnswerSummary,
  type FormDetail,
  type FormStats,
  type FormSubmissionRow,
  type FormSubmissionsQuery,
  type FormUploadTicket,
  type SubmitFormRequest,
  type UpdateFormRequest,
  type UpdateFormSourceRequest,
} from '~~/shared/contracts/form';
import {
  viewerDaysBetween,
  type TimezoneOffset,
} from '~~/shared/utils/datetime';
import { formatEventDateTime } from '~~/server/features/event/event-email-content';

const TREND_MAX_DAYS = 90;

/** Every visitor file for a form lives under this prefix. */
function formFilePrefix(form: Pick<FormRecord, 'id' | 'organizationId'>) {
  return `organizations/${form.organizationId}/forms/${form.id}/`;
}

export async function listForms(organizationId: string, archived: boolean) {
  const rows = await listOrganizationForms(organizationId, archived);
  return { items: rows.map(toFormSummary) };
}

export async function createForm(
  organizationId: string,
  userId: string,
  title: string
) {
  const created = await insertFormWithDefaultSource({
    organizationId,
    title,
    createdByUserId: userId,
  });
  return toFormDetail(created, 0);
}

export async function getFormDetail(record: FormRecord) {
  return toFormDetail(record, await countFormSubmissions(record.id));
}

export async function updateForm(
  record: FormRecord,
  request: UpdateFormRequest
): Promise<FormDetail> {
  const submissionCount = await countFormSubmissions(record.id);

  const fields = request.fields
    ? mergeFields(record.fields, request.fields, submissionCount > 0)
    : record.fields;
  const isOpen = request.isOpen ?? record.isOpen;
  const archivedAt =
    request.archived === undefined
      ? record.archivedAt
      : request.archived
        ? (record.archivedAt ?? new Date())
        : null;
  if (isOpen && !archivedAt && !visibleFormFields(fields).length) {
    throw conflict(
      'Add at least one question before opening the form.',
      'form_has_no_fields'
    );
  }
  if (
    request.notifyUserIds?.length &&
    (
      await listFormNotifyRecipients(
        record.organizationId,
        request.notifyUserIds
      )
    ).length !== request.notifyUserIds.length
  ) {
    throw badRequest('Choose organizers of this workspace.', 'not_organizer');
  }

  const updated = await updateFormIfUnchanged(
    record.id,
    {
      updatedAt: new Date(request.expectedUpdatedAt),
      hasSubmissions: submissionCount > 0,
    },
    {
      title: request.title,
      description:
        request.description === undefined
          ? undefined
          : (sanitizeRichText(request.description) ?? ''),
      submitLabel:
        request.submitLabel === undefined
          ? undefined
          : request.submitLabel || null,
      successButtonLabel:
        request.successButtonLabel === undefined
          ? undefined
          : request.successButtonLabel || null,
      successButtonUrl: request.successButtonUrl,
      imageKey: request.imageUrl,
      themeColor: request.themeColor,
      themeMode: request.themeMode,
      fields: request.fields ? fields : undefined,
      isOpen: request.isOpen,
      closesAt:
        request.closesAt === undefined
          ? undefined
          : request.closesAt
            ? new Date(request.closesAt)
            : null,
      maxSubmissions: request.maxSubmissions,
      notifyUserIds: request.notifyUserIds,
      archivedAt: request.archived === undefined ? undefined : archivedAt,
    }
  );
  if (!updated) {
    throw conflict(
      'Someone else edited this form. Reload to see their changes.',
      'form_changed'
    );
  }
  return toFormDetail(updated, submissionCount);
}

/** A fresh copy for the next event: same questions, new ids, no responses. */
export async function duplicateForm(record: FormRecord, userId: string) {
  const fields = visibleFormFields(record.fields).map((field) => ({
    ...field,
    id: nanoid(10),
    options: field.options
      ? visibleFieldOptions(field).map((option) => ({
          ...option,
          id: nanoid(10),
        }))
      : undefined,
    rows: field.rows
      ? visibleFieldRows(field).map((row) => ({ ...row, id: nanoid(10) }))
      : undefined,
  }));
  const copy = await insertFormWithDefaultSource({
    organizationId: record.organizationId,
    title: `${record.title} (copy)`.slice(0, 120),
    description: record.description,
    submitLabel: record.submitLabel,
    successButtonLabel: record.successButtonLabel,
    successButtonUrl: record.successButtonUrl,
    imageKey: record.imageKey,
    themeColor: record.themeColor,
    themeMode: record.themeMode,
    fields,
    notifyUserIds: record.notifyUserIds,
    createdByUserId: userId,
  });
  return toFormDetail(copy, 0);
}

/** QRs, responses and views cascade with the row. */
export async function deleteFormForever(record: FormRecord) {
  await deleteForm(record.id);
  // Visitors' uploaded files are personal data; nothing points to them now.
  await deleteObjects(
    (await listObjectsUnder(formFilePrefix(record))).map((object) => object.key)
  );
}

export async function listSources(formId: string) {
  const rows = await listFormSources(formId);
  return { items: rows.map(toFormSource) };
}

async function assertSourceLimitNotReached(formId: string) {
  if ((await countActiveFormSources(formId)) >= FORM_SOURCES_MAX) {
    throw conflict(
      `A form can have up to ${FORM_SOURCES_MAX} active QRs. Archive one to add another.`,
      'form_source_limit_reached'
    );
  }
}

export async function createSource(record: FormRecord, name: string) {
  await assertSourceLimitNotReached(record.id);
  const source = await insertFormSource(record.id, name);
  return toFormSource({
    source,
    submissionCount: 0,
    viewCount: 0,
    lastSubmittedAt: null,
  });
}

export async function updateSource(
  source: FormSourceRecord,
  request: UpdateFormSourceRequest
) {
  if (request.archived === false && source.archivedAt) {
    await assertSourceLimitNotReached(source.formId);
  }
  const updated = await updateFormSource(source.id, {
    name: request.name,
    archivedAt:
      request.archived === undefined
        ? undefined
        : request.archived
          ? (source.archivedAt ?? new Date())
          : null,
  });
  const row = (await listFormSources(source.formId)).find(
    (item) => item.source.id === updated.id
  );
  return toFormSource(row!);
}

/** Deletes the QR with every response and open recorded through it. */
export async function deleteSourceForever(source: FormSourceRecord) {
  const submissions = await deleteFormSourceWithSubmissions(source.id);
  await deleteObjects(fileKeysOf(submissions));
  return { deletedResponses: submissions.length };
}

/** One visitor's response and their files, e.g. when they ask to be removed. */
export async function deleteSubmissionForever(
  record: FormRecord,
  submissionId: string
) {
  const submission = await deleteFormSubmission(record.id, submissionId);
  if (!submission) throw notFound('Response');
  await deleteObjects(fileKeysOf([submission]));
}

export async function listSubmissions(
  record: FormRecord,
  query: FormSubmissionsQuery
): Promise<Page<FormSubmissionRow>> {
  const { items, total } = await listFormSubmissions(record.id, query);
  return {
    items: items.map((item) => ({
      ...item,
      submittedAt: item.submittedAt.toISOString(),
      answers: Object.fromEntries(
        Object.entries(item.answers).map(
          ([fieldId, answer]): [string, FormAnswerSummary] => {
            if (!answer || typeof answer !== 'object' || Array.isArray(answer))
              return [fieldId, answer];
            const { key: _key, ...file } = answer;
            return [fieldId, file];
          }
        )
      ),
    })),
    total,
    limit: query.limit,
    offset: query.offset,
  };
}

/** Every response, including answers to questions removed since. */
export async function exportSubmissionsCsv(
  record: FormRecord,
  timeZone: string,
  sourceId?: string
) {
  const { items } = await listFormSubmissions(record.id, { sourceId });
  const columns = answerCsvColumns(record.fields);
  return {
    rows: items.length,
    csv: toCsv([
      ['Submitted at', 'QR', ...columns.map((column) => column.header)],
      ...items.map((item) => [
        formatEventDateTime(item.submittedAt, timeZone),
        item.sourceName,
        ...columns.map((column) => column.value(item.answers)),
      ]),
    ]),
  };
}

export async function summarizeForm(
  record: FormRecord,
  options: { sourceId?: string; timezoneOffset?: TimezoneOffset }
): Promise<FormStats> {
  const now = new Date();
  const earliest = new Date(now.getTime() - (TREND_MAX_DAYS - 1) * 86_400_000);
  const since = record.createdAt > earliest ? record.createdAt : earliest;
  const days = viewerDaysBetween(since, now, options.timezoneOffset);
  const choiceFields = visibleFormFields(record.fields).filter((field) =>
    isChoiceField(field.type)
  );
  const choiceFieldIds = choiceFields.map((field) => field.id);
  const gridFields = visibleFormFields(record.fields).filter((field) =>
    isGridField(field.type)
  );
  const gridFieldIds = gridFields.map((field) => field.id);
  const scaleFieldIds = visibleFormFields(record.fields)
    .filter((field) => field.type === 'scale')
    .map((field) => field.id);

  const [activity, sources, picks, answered, gridPicks, scalePicks] =
    await Promise.all([
      summarizeFormActivity(record.id, {
        sourceId: options.sourceId,
        since: days[0]?.start ?? since,
        timezoneOffset: options.timezoneOffset,
      }),
      listFormSources(record.id),
      countChoiceAnswers(record.id, choiceFieldIds, options.sourceId),
      countAnsweredFields(
        record.id,
        [...choiceFieldIds, ...gridFieldIds],
        options.sourceId
      ),
      countGridAnswers(record.id, gridFieldIds, options.sourceId),
      countScaleAnswers(record.id, scaleFieldIds, options.sourceId),
    ]);
  const byDay = (rows: { date: string; value: number }[]) => {
    const values = new Map(rows.map((row) => [row.date, Number(row.value)]));
    return days.map((day) => values.get(day.key) ?? 0);
  };

  return {
    views: activity.views,
    submissions: activity.submissions,
    conversionRate: activity.views
      ? Math.min(100, Math.round((activity.submissions / activity.views) * 100))
      : null,
    sources: sources.map((row) => ({
      id: row.source.id,
      name: row.source.name,
      archived: !!row.source.archivedAt,
      views: row.viewCount,
      submissions: row.submissionCount,
    })),
    trend: {
      labels: days.map((day) => day.label),
      submissions: byDay(activity.submissionDays),
      views: byDay(activity.viewDays),
    },
    choices: toChoiceStats(record.fields, answered, picks),
    grids: toGridStats(gridFields, answered, gridPicks),
    scales: toScaleStats(record.fields, scalePicks),
  };
}

/** A five-minute link to one uploaded file, opened in a new tab. */
export async function createFileLink(
  record: FormRecord,
  submissionId: string,
  fieldId: string
) {
  const submission = await findFormSubmission(record.id, submissionId);
  const answer = submission?.answers[fieldId];
  if (!isFormFileAnswer(answer)) throw notFound('File');
  return {
    url: await createDownloadUrl({
      key: answer.key,
      contentType: answer.contentType,
      fileName: answer.name,
    }),
  };
}

// ── Public (anonymous visitors) ─────────────────────────────────────────────

async function loadPublicSource(sourceId: string) {
  const context = await findFormSourceContext(sourceId);
  if (!context) throw notFound('Form');
  const submissionCount = await countFormSubmissions(context.form.id);
  return { ...context, submissionCount };
}

export async function getPublicForm(
  sourceId: string,
  viewerUserId: string | null
) {
  const context = await loadPublicSource(sourceId);
  const imageKey = context.form.imageKey;
  const [membership, imageSizes] = await Promise.all([
    viewerUserId
      ? findMembership(viewerUserId, context.form.organizationId)
      : null,
    readImageSizes(imageKey ? [imageKey] : []),
  ]);
  return toPublicForm({
    ...context,
    isViewerMember: !!membership,
    imageSize: (imageKey && imageSizes[imageKey]) || null,
  });
}

function assertAccepting(
  source: FormSourceRecord,
  form: FormRecord,
  submissionCount: number
) {
  if (source.archivedAt || formClosedReason(form, submissionCount)) {
    throw conflict(
      'This form is no longer accepting responses.',
      'form_closed'
    );
  }
}

/** Presigned PUT for one file answer, under the form's private prefix. */
export async function issueFormUploadTicket(
  sourceId: string,
  request: CreateFormUploadRequest
): Promise<FormUploadTicket> {
  const { source, form, submissionCount } = await loadPublicSource(sourceId);
  assertAccepting(source, form, submissionCount);
  const field = visibleFormFields(form.fields).find(
    (item) => item.id === request.fieldId
  );
  if (field?.type !== 'file') {
    throw conflict(
      'This form was just updated. Please refresh.',
      'form_changed'
    );
  }
  return createUploadTicket({
    key: `${formFilePrefix(form)}${crypto.randomUUID()}.${FILE_EXTENSIONS[request.contentType]}`,
    contentType: request.contentType,
    contentLength: request.contentLength,
  });
}

export async function submitForm(sourceId: string, request: SubmitFormRequest) {
  if (!(await verifyTurnstileToken(request.turnstileToken))) {
    throw badRequest(
      "We couldn't confirm you're not a bot. Please try again.",
      'bot_check_failed'
    );
  }
  const { source, form, organization, submissionCount } =
    await loadPublicSource(sourceId);
  assertAccepting(source, form, submissionCount);

  const fields = visibleFormFields(form.fields);
  const parsed = submissionSchema(fields, formFilePrefix(form)).safeParse(
    request.answers
  );
  if (!parsed.success) {
    // Answers that don't fit a form edited since the visitor opened it are a
    // stale page, not a mistake; the client asks them to refresh.
    if (request.formVersion !== form.updatedAt.toISOString()) {
      throw conflict(
        'This form was just updated. Please refresh.',
        'form_changed'
      );
    }
    throw validationFailed(parsed.error);
  }
  const answers = await resolveFileAnswers(fields, parsed.data, (keys) =>
    countSubmissionsWithFileKeys(form.id, keys)
  );

  const submission = await insertFormSubmission({
    formId: form.id,
    sourceId: source.id,
    answers,
    assertAccepting: (locked, count) => assertAccepting(source, locked, count),
  });

  // Checked again at send time: someone removed as organizer stops getting these.
  const recipients = await listFormNotifyRecipients(
    organization.id,
    form.notifyUserIds
  );
  const emails = Promise.all(
    recipients.map((recipient) =>
      sendFormResponseToOrganizer(recipient, {
        form,
        sourceName: source.name,
        fields,
        answers,
        organization,
      })
    )
  );

  return {
    submission,
    form,
    source,
    organization,
    recipients: recipients.map((recipient) => recipient.email),
    emails,
  };
}
