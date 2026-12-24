import { nanoid } from 'nanoid';
import { z } from 'zod';
import {
  deleteObject,
  findObjectMetadata,
  readObjectRange,
} from '~~/server/lib/object-storage';
import {
  FORM_FILE_CONTENT_TYPES,
  FORM_FILE_MAX_BYTES,
  FORM_TEXTAREA_ANSWER_MAX,
  FORM_TEXT_ANSWER_MAX,
  isChoiceField,
  formatFormAnswer,
  isFormFileAnswer,
  isGridField,
  visibleFieldOptions,
  visibleFieldRows,
  visibleFormFields,
  type FormAnswerSummary,
  type FormAnswers,
  type FormChoiceFieldType,
  type FormField,
  type FormGridAnswer,
  type FormGridFieldType,
  type FormStats,
  type FormFieldInput,
  type FormFieldOption,
  type FormFileAnswer,
  type FormFileContentType,
} from '~~/shared/contracts/form';
import { internationalPhone } from '~~/shared/utils/phone';

// Question lists and answer checks shared by forms, opportunities and templates.

export const FILE_EXTENSIONS: Record<FormFileContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

/**
 * Applies the builder's field list. Ids stay stable so stored answers keep
 * their question. Once a form has responses, removed fields and options are
 * hidden instead of dropped, and a field's kind can no longer change.
 */
export function mergeFields(
  current: FormField[],
  input: FormFieldInput[],
  hasSubmissions: boolean
): FormField[] {
  const now = new Date().toISOString();
  const currentById = new Map(current.map((field) => [field.id, field]));
  const keptIds = new Set<string>();

  const next = input.map((field): FormField => {
    const existing = field.id ? currentById.get(field.id) : undefined;
    if (field.id && (!existing || keptIds.has(field.id))) {
      throw conflict(
        'These questions were changed somewhere else. Reload to see the changes.',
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

    // Same rule as fields: removed options and rows keep their id once answered.
    const mergeOptions = (
      currentList: FormFieldOption[] = [],
      inputList: FormFieldInput['options'] = []
    ) => {
      const currentOptions = new Map(
        currentList.map((option) => [option.id, option])
      );
      const keptOptionIds = new Set<string>();
      const visible = inputList.map((option) => {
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
      return [...visible, ...hidden];
    };
    const isGrid = isGridField(field.type);
    const options =
      isChoiceField(field.type) || isGrid
        ? mergeOptions(existing?.options, field.options)
        : undefined;
    const rows = isGrid ? mergeOptions(existing?.rows, field.rows) : undefined;

    return {
      id: existing?.id ?? nanoid(10),
      type: field.type,
      label: field.label,
      required: field.required,
      helpText: field.helpText ?? '',
      placeholder: field.placeholder ?? '',
      ...(inputType ? { inputType } : {}),
      ...(field.imageKey ? { imageKey: field.imageKey } : {}),
      ...(options ? { options } : {}),
      ...(rows ? { rows } : {}),
      ...(field.type === 'scale' && field.scale
        ? {
            scale: {
              min: field.scale.min,
              max: field.scale.max,
              minLabel: field.scale.minLabel ?? '',
              maxLabel: field.scale.maxLabel ?? '',
            },
          }
        : {}),
      ...(field.section
        ? {
            section: {
              title: field.section.title ?? '',
              description: field.section.description ?? '',
            },
          }
        : {}),
      hiddenAt: null,
    };
  });

  const hidden = hasSubmissions
    ? current
        .filter((field) => !keptIds.has(field.id))
        .map((field) => ({ ...field, hiddenAt: field.hiddenAt ?? now }))
    : [];
  return [...next, ...hidden];
}

/**
 * Answer columns for a CSV export: current questions, then removed ones,
 * which still have answers. A grid gets a column per row, like Google Forms,
 * so each row sorts and filters on its own.
 */
export function answerCsvColumns(fields: FormField[]) {
  const ordered = [
    ...visibleFormFields(fields),
    ...fields.filter((field) => field.hiddenAt),
  ];
  const deleted = (label: string, hiddenAt?: string | null) =>
    hiddenAt ? `${label} (deleted)` : label;
  return ordered.flatMap((field) => {
    if (!isGridField(field.type)) {
      return [
        {
          header: deleted(field.label, field.hiddenAt),
          value: (answers: Record<string, FormAnswerSummary>) =>
            formatFormAnswer(field, answers[field.id]),
        },
      ];
    }
    const rows = [
      ...visibleFieldRows(field),
      ...(field.rows ?? []).filter((row) => row.hiddenAt),
    ];
    return rows.map((row) => ({
      header: deleted(
        `${field.label} [${row.label}]`,
        field.hiddenAt ?? row.hiddenAt
      ),
      value: (answers: Record<string, FormAnswerSummary>) =>
        [(answers[field.id] as FormGridAnswer | undefined)?.[row.id] ?? []]
          .flat()
          .map((id) => field.options?.find((option) => option.id === id)?.label)
          .filter(Boolean)
          .join(', '),
    }));
  });
}

/** Insights for grid questions, from the per-row counts of `countGridAnswers`. */
export function toGridStats(
  fields: FormField[],
  answered: { field_id: string; answered: number }[],
  picks: {
    field_id: string;
    row_id: string;
    column_id: string | null;
    picks: number;
    answered: number;
  }[]
): FormStats['grids'] {
  const count = (fieldId: string, rowId: string, columnId: string | null) =>
    picks.find(
      (row) =>
        row.field_id === fieldId &&
        row.row_id === rowId &&
        row.column_id === columnId
    );
  return visibleFormFields(fields)
    .filter((field) => isGridField(field.type))
    .map((field) => {
      const columns = visibleFieldOptions(field).map(({ id, label }) => ({
        id,
        label,
      }));
      return {
        fieldId: field.id,
        label: field.label,
        type: field.type as FormGridFieldType,
        answered:
          answered.find((row) => row.field_id === field.id)?.answered ?? 0,
        columns,
        rows: visibleFieldRows(field).map((row) => ({
          id: row.id,
          label: row.label,
          answered: count(field.id, row.id, null)?.answered ?? 0,
          counts: columns.map(
            (column) => count(field.id, row.id, column.id)?.picks ?? 0
          ),
        })),
      };
    });
}

export function toChoiceStats(
  fields: FormField[],
  answered: { field_id: string; answered: number }[],
  picks: { field_id: string; option_id: string; picks: number }[]
): FormStats['choices'] {
  return visibleFormFields(fields)
    .filter((field) => isChoiceField(field.type))
    .map((field) => ({
      fieldId: field.id,
      label: field.label,
      type: field.type as FormChoiceFieldType,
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
    }));
}

export function toScaleStats(
  fields: FormField[],
  picks: { field_id: string; value: number; picks: number }[]
): FormStats['scales'] {
  return visibleFormFields(fields).flatMap((field) => {
    if (field.type !== 'scale' || !field.scale) return [];
    const { min, max } = field.scale;
    const counts = Array.from({ length: max - min + 1 }, (_, index) => {
      const value = min + index;
      return (
        picks.find((row) => row.field_id === field.id && row.value === value)
          ?.picks ?? 0
      );
    });
    const answered = counts.reduce((sum, count) => sum + count, 0);
    const total = counts.reduce(
      (sum, count, index) => sum + count * (min + index),
      0
    );
    return [
      {
        fieldId: field.id,
        label: field.label,
        ...field.scale,
        answered,
        counts,
        average: answered ? Math.round((total / answered) * 10) / 10 : null,
      },
    ];
  });
}

export function fileKeysOf(submissions: { answers: FormAnswers }[]) {
  return submissions.flatMap((submission) =>
    Object.values(submission.answers).flatMap((answer) =>
      isFormFileAnswer(answer) ? [answer.key] : []
    )
  );
}

const blankToUndefined = (value: unknown) =>
  value === null ||
  value === '' ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && !value.length) ||
  (typeof value === 'object' && !Object.keys(value).length)
    ? undefined
    : value;

/** The schema one field's answer must match, before the required check. */
function answerSchema(field: FormField, prefix: string): z.ZodType {
  const options = new Set(visibleFieldOptions(field).map((item) => item.id));
  switch (field.type) {
    case 'textarea':
      return z.string().trim().max(FORM_TEXTAREA_ANSWER_MAX);
    case 'radio':
    case 'dropdown':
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
    case 'radio_grid':
    case 'checkbox_grid': {
      const rows = visibleFieldRows(field);
      const rowIds = new Set(rows.map((row) => row.id));
      const pick =
        field.type === 'radio_grid'
          ? z.string().refine((id) => options.has(id))
          : z
              .array(z.string())
              .min(1)
              .max(options.size)
              .refine(
                (ids) =>
                  ids.every((id) => options.has(id)) &&
                  new Set(ids).size === ids.length
              );
      return z
        .record(z.string(), pick, 'Choose from the options.')
        .refine(
          (picks) => Object.keys(picks).every((id) => rowIds.has(id)),
          'Choose from the options.'
        )
        .refine(
          (picks) => !field.required || rows.every((row) => row.id in picks),
          'Please choose an answer for each row.'
        );
    }
    case 'scale':
      return z
        .number('Choose a number.')
        .int('Choose a number.')
        .min(field.scale?.min ?? 0, 'Choose a number on the scale.')
        .max(field.scale?.max ?? 0, 'Choose a number on the scale.');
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
        case 'date':
          return z.iso.date('Enter a valid date.');
        case 'time':
          // Visitors pick a 12-hour time; it's stored as 24-hour `HH:mm`.
          return z
            .object({
              hour: z
                .string()
                .trim()
                .regex(/^(0?[1-9]|1[0-2])$/, 'Enter an hour from 1 to 12.'),
              minute: z
                .string()
                .trim()
                .regex(/^[0-5]?\d$/, 'Enter minutes from 00 to 59.'),
              period: z.enum(['AM', 'PM'], 'Choose AM or PM.'),
            })
            .transform(({ hour, minute, period }) => {
              const hours = (Number(hour) % 12) + (period === 'PM' ? 12 : 0);
              return `${String(hours).padStart(2, '0')}:${minute.padStart(2, '0')}`;
            });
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

export function submissionSchema(fields: FormField[], prefix: string) {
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
 * Each file must exist under the owner's prefix with an allowed type, size and
 * matching content, and belong to no other response. `countKeysInUse` counts
 * stored answers that already hold any of the keys.
 */
export async function resolveFileAnswers(
  fields: FormField[],
  answers: Record<string, unknown>,
  countKeysInUse: (keys: string[]) => Promise<number>
) {
  // A key in two answers would let one response's delete remove the other's file.
  const keys = fields
    .filter((field) => field.type === 'file' && answers[field.id])
    .map((field) => (answers[field.id] as { key: string }).key);
  if (
    new Set(keys).size !== keys.length ||
    (keys.length && (await countKeysInUse(keys)) > 0)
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
