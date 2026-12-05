import { nanoid } from 'nanoid';
import { z } from 'zod';
import {
  countAnsweredFields,
  countActiveFormSources,
  countSubmissionsWithFileKeys,
  countChoiceAnswers,
  countFormSubmissions,
  deleteForm,
  deleteFormSourceWithSubmissions,
  deleteFormSubmission,
  findFormSourceContext,
  findFormSubmission,
  insertFormSource,
  insertFormSubmission,
  insertFormWithDefaultSource,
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
import { sendFormSubmissionReceipt } from '~~/server/features/form/form.notifications';
import { toCsv } from '~~/server/lib/csv';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import { verifyTurnstileToken } from '~~/server/lib/turnstile';
import {
  createDownloadUrl,
  createUploadTicket,
  deleteObject,
  deleteObjects,
  findObjectMetadata,
  listObjectsUnder,
  readObjectRange,
} from '~~/server/lib/object-storage';
import type { Page } from '~~/shared/contracts/collection';
import {
  FORM_FILE_CONTENT_TYPES,
  FORM_FILE_MAX_BYTES,
  FORM_SOURCES_MAX,
  FORM_TEXTAREA_ANSWER_MAX,
  FORM_TEXT_ANSWER_MAX,
  formClosedReason,
  formatFormAnswer,
  visibleFieldOptions,
  visibleFormFields,
  type CreateFormUploadRequest,
  type FormAnswerSummary,
  type FormAnswers,
  type FormDetail,
  type FormField,
  type FormFileAnswer,
  type FormFileContentType,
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
import { internationalPhone } from '~~/shared/utils/phone';

const FILE_EXTENSIONS: Record<FormFileContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const TREND_MAX_DAYS = 90;
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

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

/**
 * Applies the builder's field list. Ids stay stable so stored answers keep
 * their question. Once a form has responses, removed fields and options are
 * hidden instead of dropped, and a field's kind can no longer change.
 */
function mergeFields(
  current: FormField[],
  input: NonNullable<UpdateFormRequest['fields']>,
  hasSubmissions: boolean
): FormField[] {
  const now = new Date().toISOString();
  const currentById = new Map(current.map((field) => [field.id, field]));
  const keptIds = new Set<string>();

  const next = input.map((field): FormField => {
    const existing = field.id ? currentById.get(field.id) : undefined;
    if (field.id && (!existing || keptIds.has(field.id))) {
      throw conflict(
        'This form was changed somewhere else. Reload to see the changes.',
        'form_changed'
      );
    }
    if (existing) keptIds.add(existing.id);

    const inputType = field.type === 'input' ? field.inputType : undefined;
    if (
      existing &&
      hasSubmissions &&
      (existing.type !== field.type || existing.inputType !== inputType)
    ) {
      throw conflict(
        `"${existing.label}" already has answers, so its type can't change.`,
        'field_type_locked'
      );
    }

    let options: FormField['options'];
    if (field.type === 'radio' || field.type === 'checkboxes') {
      const currentOptions = new Map(
        (existing?.options ?? []).map((option) => [option.id, option])
      );
      const keptOptionIds = new Set<string>();
      const visible = (field.options ?? []).map((option) => {
        if (option.id && currentOptions.has(option.id)) {
          keptOptionIds.add(option.id);
          return { id: option.id, label: option.label, hiddenAt: null };
        }
        return { id: nanoid(10), label: option.label, hiddenAt: null };
      });
      const hidden = hasSubmissions
        ? [...currentOptions.values()]
            .filter((option) => !keptOptionIds.has(option.id))
            .map((option) => ({ ...option, hiddenAt: option.hiddenAt ?? now }))
        : [];
      options = [...visible, ...hidden];
    }

    return {
      id: existing?.id ?? nanoid(10),
      type: field.type,
      label: field.label,
      required: field.required,
      helpText: field.helpText ?? '',
      placeholder: field.placeholder ?? '',
      ...(inputType ? { inputType } : {}),
      ...(options ? { options } : {}),
      ...(inputType === 'email' && field.sendsConfirmation
        ? { sendsConfirmation: true }
        : {}),
      hiddenAt: null,
    };
  });

  const hidden = hasSubmissions
    ? current
        .filter((field) => !keptIds.has(field.id))
        .map((field) => ({
          ...field,
          sendsConfirmation: undefined,
          hiddenAt: field.hiddenAt ?? now,
        }))
    : [];
  return [...next, ...hidden];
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
      fields: request.fields ? fields : undefined,
      isOpen: request.isOpen,
      closesAt:
        request.closesAt === undefined
          ? undefined
          : request.closesAt
            ? new Date(request.closesAt)
            : null,
      maxSubmissions: request.maxSubmissions,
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
  }));
  const copy = await insertFormWithDefaultSource({
    organizationId: record.organizationId,
    title: `${record.title} (copy)`.slice(0, 120),
    description: record.description,
    submitLabel: record.submitLabel,
    fields,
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

function fileKeysOf(submissions: { answers: FormAnswers }[]) {
  return submissions.flatMap((submission) =>
    Object.values(submission.answers).flatMap((answer) =>
      answer && typeof answer === 'object' && 'key' in answer
        ? [answer.key]
        : []
    )
  );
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
  sourceId?: string
) {
  const { items } = await listFormSubmissions(record.id, { sourceId });
  const fields = [
    ...visibleFormFields(record.fields),
    ...record.fields.filter((field) => field.hiddenAt),
  ];
  return {
    rows: items.length,
    csv: toCsv([
      [
        'Submitted at',
        'QR',
        ...fields.map((field) =>
          field.hiddenAt ? `${field.label} (deleted)` : field.label
        ),
      ],
      ...items.map((item) => [
        formatEventDateTime(item.submittedAt, 'Asia/Yangon'),
        item.sourceName,
        ...fields.map((field) =>
          formatFormAnswer(field, item.answers[field.id])
        ),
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
  const choiceFields = visibleFormFields(record.fields).filter(
    (field) => field.type === 'radio' || field.type === 'checkboxes'
  );
  const choiceFieldIds = choiceFields.map((field) => field.id);

  const [activity, sources, picks, answered] = await Promise.all([
    summarizeFormActivity(record.id, {
      sourceId: options.sourceId,
      since: days[0]?.start ?? since,
      timezoneOffset: options.timezoneOffset,
    }),
    listFormSources(record.id),
    countChoiceAnswers(record.id, choiceFieldIds, options.sourceId),
    countAnsweredFields(record.id, choiceFieldIds, options.sourceId),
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
    choices: choiceFields.map((field) => ({
      fieldId: field.id,
      label: field.label,
      type: field.type as 'radio' | 'checkboxes',
      answered:
        answered.find((row) => row.field_id === field.id)?.answered ?? 0,
      options: visibleFieldOptions(field).map((option) => ({
        id: option.id,
        label: option.label,
        count:
          picks.find(
            (row) => row.field_id === field.id && row.option_id === option.id
          )?.picks ?? 0,
      })),
    })),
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
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
    throw notFound('File');
  }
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

export async function getPublicForm(sourceId: string) {
  return toPublicForm(await loadPublicSource(sourceId));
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

const blankToUndefined = (value: unknown) =>
  value === null ||
  value === '' ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && !value.length)
    ? undefined
    : value;

/** The schema one field's answer must match, before the required check. */
function answerSchema(field: FormField, prefix: string): z.ZodType {
  const options = new Set(visibleFieldOptions(field).map((item) => item.id));
  switch (field.type) {
    case 'textarea':
      return z.string().trim().max(FORM_TEXTAREA_ANSWER_MAX);
    case 'radio':
      return z
        .string()
        .refine((id) => options.has(id), 'Choose one of the options.');
    case 'checkboxes':
      return z
        .array(z.string())
        .max(options.size)
        .refine(
          (ids) =>
            ids.every((id) => options.has(id)) &&
            new Set(ids).size === ids.length,
          'Choose from the options.'
        );
    case 'file':
      return z
        .object({
          key: z.string().startsWith(prefix, 'Upload the file again.').max(300),
          name: z.string().trim().min(1).max(200),
        })
        .strict();
    case 'input':
      switch (field.inputType) {
        case 'email':
          return z
            .string()
            .trim()
            .toLowerCase()
            .pipe(z.email('Enter a valid email.'));
        case 'phone':
          return z
            .object({
              number: z
                .string()
                .trim()
                .regex(/^\+?[\d\s()-]{4,20}$/, 'Enter a valid phone number.'),
              countryCode: z.string().trim().max(4).optional(),
            })
            .transform(({ number, countryCode }) =>
              internationalPhone(number, countryCode)
            );
        case 'number':
          return z.coerce
            .number({ message: 'Enter a number.' })
            .refine(Number.isFinite, 'Enter a number.')
            .refine((value) => value >= 0, 'Enter 0 or more.');
        default:
          return z.string().trim().max(FORM_TEXT_ANSWER_MAX);
      }
  }
}

function submissionSchema(fields: FormField[], prefix: string) {
  return z
    .object(
      Object.fromEntries(
        fields.map((field) => {
          const schema = answerSchema(field, prefix);
          return [
            field.id,
            z.preprocess(
              blankToUndefined,
              field.required
                ? z
                    .unknown()
                    .refine((value) => value !== undefined, {
                      message: 'This question is required.',
                    })
                    .pipe(schema)
                : schema.optional()
            ),
          ];
        })
      )
    )
    .strict();
}

/**
 * Whether a file's first bytes match its declared type. The type is only what
 * the visitor's browser claimed, and organizers open these files.
 */
function matchesFileSignature(head: Buffer, contentType: FormFileContentType) {
  switch (contentType) {
    case 'application/pdf':
      return head.toString('ascii', 0, 5) === '%PDF-';
    case 'image/jpeg':
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    case 'image/png':
      return head.subarray(0, 8).equals(PNG_SIGNATURE);
    case 'image/webp':
      return (
        head.toString('ascii', 0, 4) === 'RIFF' &&
        head.toString('ascii', 8, 12) === 'WEBP'
      );
  }
}

/**
 * Each file must exist under the form's prefix with an allowed type, size and
 * matching content, and belong to no other response.
 */
async function resolveFileAnswers(
  formId: string,
  fields: FormField[],
  answers: Record<string, unknown>
) {
  // A key in two answers would let one response's delete remove the other's file.
  const keys = fields
    .filter((field) => field.type === 'file' && answers[field.id])
    .map((field) => (answers[field.id] as { key: string }).key);
  if (
    new Set(keys).size !== keys.length ||
    (keys.length && (await countSubmissionsWithFileKeys(formId, keys)) > 0)
  ) {
    throw badRequest('Upload the file again.', 'invalid_file');
  }

  const resolved: FormAnswers = {};
  for (const field of fields) {
    const answer = answers[field.id];
    if (answer === undefined) continue;
    if (field.type !== 'file') {
      resolved[field.id] = answer as FormAnswers[string];
      continue;
    }
    const { key, name } = answer as { key: string; name: string };
    const metadata = await findObjectMetadata(key);
    const contentType = FORM_FILE_CONTENT_TYPES.find(
      (type) => type === metadata?.contentType
    );
    if (!metadata || !contentType || metadata.size > FORM_FILE_MAX_BYTES) {
      throw badRequest('Upload the file again.', 'invalid_file');
    }
    if (!matchesFileSignature(await readObjectRange(key, 0, 11), contentType)) {
      await deleteObject(key);
      throw badRequest(
        "This file isn't a real JPG, PNG, WebP or PDF.",
        'invalid_file'
      );
    }
    resolved[field.id] = {
      key,
      name,
      contentType,
      size: metadata.size,
    } satisfies FormFileAnswer;
  }
  return resolved;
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
  const answers = await resolveFileAnswers(form.id, fields, parsed.data);

  const confirmationField = fields.find(
    (field) => field.sendsConfirmation && typeof answers[field.id] === 'string'
  );
  const confirmationEmail = confirmationField
    ? String(answers[confirmationField.id])
    : null;

  const { submission, confirmationSkipped } = await insertFormSubmission({
    formId: form.id,
    sourceId: source.id,
    answers,
    assertAccepting: (locked, count) => assertAccepting(source, locked, count),
    confirmation:
      confirmationField && confirmationEmail
        ? { fieldId: confirmationField.id, email: confirmationEmail }
        : undefined,
  });

  const recipient = confirmationSkipped ? null : confirmationEmail;
  const emails = recipient
    ? sendFormSubmissionReceipt({
        to: recipient,
        form,
        fields,
        answers,
        organization,
      }).then((result) => [result])
    : Promise.resolve([]);

  return {
    submission,
    form,
    source,
    organization,
    email: { recipient, skipped: confirmationSkipped },
    emails,
  };
}
