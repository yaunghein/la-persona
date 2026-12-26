import { z } from 'zod';
import { StoredImageReference } from '~~/shared/contracts/card';
import type { ImageDimensions } from '~~/shared/contracts/event';
import {
  BrandColor,
  PageThemeMode,
  type PageTheme,
} from '~~/shared/contracts/organization';
import type {
  BackgroundTheme,
  OrganizationType,
} from '~~/shared/utils/constants';

export const FORM_FIELD_TYPES = [
  'input',
  'textarea',
  'radio',
  'checkboxes',
  'dropdown',
  'file',
  'radio_grid',
  'checkbox_grid',
  'scale',
] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

/** Questions answered by picking from their options. */
export type FormChoiceFieldType = 'radio' | 'checkboxes' | 'dropdown';
export function isChoiceField(
  type: FormFieldType
): type is FormChoiceFieldType {
  return type === 'radio' || type === 'checkboxes' || type === 'dropdown';
}

/** Rows each answered by picking from the same columns (stored as `options`). */
export type FormGridFieldType = 'radio_grid' | 'checkbox_grid';
export function isGridField(type: FormFieldType): type is FormGridFieldType {
  return type === 'radio_grid' || type === 'checkbox_grid';
}

/** Date answers are `YYYY-MM-DD` and time answers `HH:mm`, with no time zone. */
export const FORM_INPUT_TYPES = [
  'text',
  'email',
  'phone',
  'number',
  'date',
  'time',
] as const;
export type FormInputType = (typeof FORM_INPUT_TYPES)[number];

export const FORM_TITLE_MAX = 120;
export const FORM_SUBMIT_LABEL_MAX = 40;
export const FORM_FIELDS_MAX = 50;
/** Multiple choice options are lettered A to Z. */
export const FORM_OPTIONS_MAX = 26;
export const FORM_GRID_ROWS_MAX = 30;
/** More columns than this won't fit across a phone screen. */
export const FORM_GRID_COLUMNS_MAX = 10;
export const FORM_SCALE_MAX = 10;
export const FORM_SCALE_LABEL_MAX = 40;
export const FORM_SECTION_TITLE_MAX = 120;
export const FORM_SECTION_DESCRIPTION_MAX = 1000;
/** Active QR codes per form; archived ones don't count, since they can't be deleted. */
export const FORM_SOURCES_MAX = 50;
/** Organizers one form can email about each new response. */
export const FORM_NOTIFY_MAX = 3;
export const FORM_TEXT_ANSWER_MAX = 500;
export const FORM_TEXTAREA_ANSWER_MAX = 5000;

/** Visitors attach CVs and photos; PDFs open in the browser's own viewer. */
export const FORM_FILE_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export type FormFileContentType = (typeof FORM_FILE_CONTENT_TYPES)[number];
export const FORM_FILE_MAX_BYTES = 10 * 1024 * 1024;

export type FormScale = {
  min: 0 | 1;
  max: number;
  minLabel: string;
  maxLabel: string;
};

/** Removed fields and options keep their id and answers; `hiddenAt` hides them. */
export type FormFieldOption = {
  id: string;
  label: string;
  hiddenAt?: string | null;
};

export type FormField = {
  id: string;
  type: FormFieldType;
  label: string;
  required: boolean;
  helpText: string;
  placeholder: string;
  inputType?: FormInputType;
  /** Object key of the picture shown under the question. */
  imageKey?: string | null;
  /** A grid's columns. */
  options?: FormFieldOption[];
  /** A grid's rows. */
  rows?: FormFieldOption[];
  scale?: FormScale;
  /** A new section (page) starts at this question; ignored on the first visible question. */
  section?: FormSection | null;
  hiddenAt?: string | null;
};

export type FormSection = { title: string; description: string };

export type FormFileAnswer = {
  key: string;
  name: string;
  contentType: FormFileContentType;
  size: number;
};

/** Column ids keyed by row id: one per row for `radio_grid`, a list for `checkbox_grid`. */
export type FormGridAnswer = Record<string, string | string[]>;

/** Phone answers are stored in international form (`+959…`). */
export type FormAnswer =
  | string
  | number
  | string[]
  | FormFileAnswer
  | FormGridAnswer;
export type FormAnswers = Record<string, FormAnswer>;

/** A file answer as the API shows it: no storage key, so files open only through the short-lived file link. */
export type FormFileAnswerSummary = Omit<FormFileAnswer, 'key'>;
export type FormAnswerSummary =
  | Exclude<FormAnswer, FormFileAnswer>
  | FormFileAnswerSummary;

/** Why a form refuses submissions; `null` means it is accepting. */
export type FormClosedReason = 'archived' | 'closed' | 'expired' | 'full';

// ── Requests ────────────────────────────────────────────────────────────────

export const FormRouteParams = z.object({
  formId: z.string().trim().min(1),
});
export type FormRouteParams = z.infer<typeof FormRouteParams>;

export const FormSourceRouteParams = z.object({
  sourceId: z.string().trim().min(1).max(32),
});
export type FormSourceRouteParams = z.infer<typeof FormSourceRouteParams>;

export const FormSubmissionRouteParams = z.object({
  formId: z.string().trim().min(1),
  submissionId: z.string().trim().min(1),
});
export type FormSubmissionRouteParams = z.infer<
  typeof FormSubmissionRouteParams
>;

export const FormFileRouteParams = z.object({
  formId: z.string().trim().min(1),
  submissionId: z.string().trim().min(1),
  fieldId: z.string().trim().min(1),
});
export type FormFileRouteParams = z.infer<typeof FormFileRouteParams>;

const FormTitle = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(FORM_TITLE_MAX, `Keep the title under ${FORM_TITLE_MAX} characters.`)
  // It becomes part of email subjects.
  .regex(/^[^\r\n]+$/, 'Keep the title on one line.');

export const CreateFormRequest = z.object({ title: FormTitle });
export type CreateFormRequest = z.infer<typeof CreateFormRequest>;

const FieldOptionInput = z.object({
  id: z.string().trim().min(1).max(32).optional(),
  label: z.string().trim().min(1, 'Enter an option.').max(200),
});

/** New fields and options have no id yet; the server assigns one. */
export const FormFieldInput = z
  .object({
    id: z.string().trim().min(1).max(32).optional(),
    type: z.enum(FORM_FIELD_TYPES),
    label: z.string().trim().min(1, 'Enter a question.').max(200),
    required: z.boolean(),
    helpText: z.string().trim().max(500).default(''),
    placeholder: z.string().trim().max(200).default(''),
    inputType: z.enum(FORM_INPUT_TYPES).optional(),
    imageKey: StoredImageReference.nullish(),
    options: z
      .array(FieldOptionInput)
      .max(FORM_OPTIONS_MAX, `Add up to ${FORM_OPTIONS_MAX} options.`)
      .optional(),
    rows: z.array(FieldOptionInput).max(FORM_GRID_ROWS_MAX).optional(),
    scale: z
      .object({
        min: z.union([z.literal(0), z.literal(1)]),
        max: z.number().int().min(2).max(FORM_SCALE_MAX),
        minLabel: z.string().trim().max(FORM_SCALE_LABEL_MAX).default(''),
        maxLabel: z.string().trim().max(FORM_SCALE_LABEL_MAX).default(''),
      })
      .optional(),
    section: z
      .object({
        title: z.string().trim().max(FORM_SECTION_TITLE_MAX).default(''),
        description: z
          .string()
          .trim()
          .max(FORM_SECTION_DESCRIPTION_MAX)
          .default(''),
      })
      .nullish(),
  })
  .superRefine((field, context) => {
    if (field.type === 'input' && !field.inputType) {
      context.addIssue({
        code: 'custom',
        path: ['inputType'],
        message: 'Choose an input type.',
      });
    }
    if (isChoiceField(field.type) && !field.options?.length) {
      context.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Add at least one option.',
      });
    }
    if (field.type === 'scale' && !field.scale) {
      context.addIssue({
        code: 'custom',
        path: ['scale'],
        message: 'Choose the scale range.',
      });
    }
    if (isGridField(field.type)) {
      if (!field.rows?.length) {
        context.addIssue({
          code: 'custom',
          path: ['rows'],
          message: 'Add at least one row.',
        });
      }
      if (!field.options?.length) {
        context.addIssue({
          code: 'custom',
          path: ['options'],
          message: 'Add at least one column.',
        });
      }
      if ((field.options?.length ?? 0) > FORM_GRID_COLUMNS_MAX) {
        context.addIssue({
          code: 'custom',
          path: ['options'],
          message: `Add up to ${FORM_GRID_COLUMNS_MAX} columns.`,
        });
      }
    }
  });
export type FormFieldInput = z.input<typeof FormFieldInput>;

export const UpdateFormRequest = z
  .object({
    title: FormTitle.optional(),
    description: z.string().max(20000).optional(),
    /** Empty or null falls back to "Submit". */
    submitLabel: z
      .string()
      .trim()
      .max(
        FORM_SUBMIT_LABEL_MAX,
        `Keep the button text under ${FORM_SUBMIT_LABEL_MAX} characters.`
      )
      .nullish(),
    /** Shown after submitting instead of the community's Join button; null removes it. */
    successButtonLabel: z
      .string()
      .trim()
      .max(
        FORM_SUBMIT_LABEL_MAX,
        `Keep the button text under ${FORM_SUBMIT_LABEL_MAX} characters.`
      )
      .nullish(),
    successButtonUrl: z
      .url({
        protocol: /^https$/,
        message: 'Enter a link that starts with https://.',
      })
      .max(2048)
      .nullish(),
    /** Null removes the banner. */
    imageUrl: StoredImageReference.nullable().optional(),
    /** Null uses the organization's page theme. */
    themeColor: BrandColor.optional(),
    themeMode: PageThemeMode.optional(),
    fields: z
      .array(FormFieldInput)
      .max(FORM_FIELDS_MAX, `A form can have up to ${FORM_FIELDS_MAX} fields.`)
      .optional(),
    isOpen: z.boolean().optional(),
    closesAt: z.iso.datetime().nullable().optional(),
    maxSubmissions: z
      .number()
      .int()
      .min(1)
      .max(1_000_000)
      .nullable()
      .optional(),
    archived: z.boolean().optional(),
    /** Organizers emailed about each new response; empty turns it off. */
    notifyUserIds: z
      .array(z.string().trim().min(1).max(64))
      .max(FORM_NOTIFY_MAX, `Choose up to ${FORM_NOTIFY_MAX} organizers.`)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        'Choose each organizer once.'
      )
      .optional(),
    /** The `updatedAt` the editor loaded; a newer save by someone else is a 409. */
    expectedUpdatedAt: z.iso.datetime(),
  })
  .refine((request) => Object.keys(request).length > 1, 'Nothing to update.')
  .superRefine((request, context) => {
    if (
      request.successButtonLabel === undefined &&
      request.successButtonUrl === undefined
    ) {
      return;
    }
    // A button needs both its text and where it goes.
    if (!request.successButtonLabel && request.successButtonUrl) {
      context.addIssue({
        code: 'custom',
        path: ['successButtonLabel'],
        message: 'Add the button text.',
      });
    }
    if (request.successButtonLabel && !request.successButtonUrl) {
      context.addIssue({
        code: 'custom',
        path: ['successButtonUrl'],
        message: 'Add the button link.',
      });
    }
  });
export type UpdateFormRequest = z.infer<typeof UpdateFormRequest>;

export const FormTemplateRouteParams = z.object({
  templateId: z.string().trim().min(1),
});
export type FormTemplateRouteParams = z.infer<typeof FormTemplateRouteParams>;

const TemplateName = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(80, 'Keep the name under 80 characters.')
  .regex(/^[^\r\n]+$/, 'Keep the name on one line.');

const TemplateFields = z
  .array(FormFieldInput)
  .max(
    FORM_FIELDS_MAX,
    `A template can have up to ${FORM_FIELDS_MAX} questions.`
  );

export const CreateFormTemplateRequest = z.object({
  name: TemplateName,
  fields: TemplateFields,
});
export type CreateFormTemplateRequest = z.infer<
  typeof CreateFormTemplateRequest
>;

export const UpdateFormTemplateRequest = z
  .object({ name: TemplateName.optional(), fields: TemplateFields.optional() })
  .refine((request) => Object.keys(request).length > 0, 'Nothing to update.');
export type UpdateFormTemplateRequest = z.infer<
  typeof UpdateFormTemplateRequest
>;

export const ListFormsQuery = z.object({
  archived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});
export type ListFormsQuery = z.infer<typeof ListFormsQuery>;

const SourceName = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(80, 'Keep the name under 80 characters.');

export const CreateFormSourceRequest = z.object({ name: SourceName });
export type CreateFormSourceRequest = z.infer<typeof CreateFormSourceRequest>;

export const UpdateFormSourceRequest = z
  .object({ name: SourceName.optional(), archived: z.boolean().optional() })
  .refine((request) => Object.keys(request).length > 0, 'Nothing to update.');
export type UpdateFormSourceRequest = z.infer<typeof UpdateFormSourceRequest>;

export const FormSubmissionsQuery = z.object({
  sourceId: z.string().trim().min(1).max(32).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FormSubmissionsQuery = z.infer<typeof FormSubmissionsQuery>;

export const FormStatsQuery = z.object({
  sourceId: z.string().trim().min(1).max(32).optional(),
});
export type FormStatsQuery = z.infer<typeof FormStatsQuery>;

export const CreateFormUploadRequest = z.object({
  fieldId: z.string().trim().min(1).max(32),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(FORM_FILE_CONTENT_TYPES, {
    message: 'Upload a JPG, PNG, WebP or PDF file.',
  }),
  contentLength: z
    .number()
    .int()
    .positive()
    .max(FORM_FILE_MAX_BYTES, 'Files must be 10 MB or smaller.'),
});
export type CreateFormUploadRequest = z.infer<typeof CreateFormUploadRequest>;

/** Answers are checked against the form's current fields on the server. */
export const SubmitFormRequest = z.object({
  answers: z.record(z.string().max(32), z.unknown()),
  /** The form version the visitor loaded; a newer one means "please refresh". */
  formVersion: z.iso.datetime(),
  /** One-time Cloudflare Turnstile token from the bot check. */
  turnstileToken: z.string().min(1).max(2048),
});
export type SubmitFormRequest = z.infer<typeof SubmitFormRequest>;

// ── Responses ───────────────────────────────────────────────────────────────

export type FormSummary = {
  id: string;
  title: string;
  closedReason: FormClosedReason | null;
  archivedAt: string | null;
  submissionCount: number;
  viewCount: number;
  sourceCount: number;
  lastSubmittedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type FormDetail = {
  id: string;
  title: string;
  description: string;
  submitLabel: string | null;
  successButtonLabel: string | null;
  successButtonUrl: string | null;
  imageUrl: string | null;
  /** Sent back unchanged on save, so the banner stays. */
  imageKey: string | null;
  themeColor: string | null;
  themeMode: BackgroundTheme | null;
  fields: FormField[];
  isOpen: boolean;
  closesAt: string | null;
  maxSubmissions: number | null;
  notifyUserIds: string[];
  archivedAt: string | null;
  closedReason: FormClosedReason | null;
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
};

export type FormSource = {
  id: string;
  name: string;
  url: string;
  archivedAt: string | null;
  submissionCount: number;
  viewCount: number;
  lastSubmittedAt: string | null;
  createdAt: string;
};

export type FormSubmissionRow = {
  id: string;
  sourceId: string;
  sourceName: string;
  submittedAt: string;
  answers: Record<string, FormAnswerSummary>;
};

export type FormStats = {
  views: number;
  submissions: number;
  /** Submissions per view, as a whole percentage; `null` before any view. */
  conversionRate: number | null;
  sources: {
    id: string;
    name: string;
    archived: boolean;
    views: number;
    submissions: number;
  }[];
  trend: { labels: string[]; submissions: number[]; views: number[] };
  choices: {
    fieldId: string;
    label: string;
    type: FormChoiceFieldType;
    answered: number;
    options: { id: string; label: string; count: number }[];
  }[];
  grids: {
    fieldId: string;
    label: string;
    type: FormGridFieldType;
    answered: number;
    columns: { id: string; label: string }[];
    /** `answered` counts responses that answered the row; `counts` follows `columns`. */
    rows: { id: string; label: string; answered: number; counts: number[] }[];
  }[];
  scales: FormScaleStats[];
};

/** `counts` runs from `min` to `max`. */
export type FormScaleStats = FormScale & {
  fieldId: string;
  label: string;
  answered: number;
  counts: number[];
  /** Rounded to one decimal; `null` before any answer. */
  average: number | null;
};

export type PublicForm = {
  sourceId: string;
  title: string;
  description: string;
  submitLabel: string | null;
  /** The organizer's button after submitting; null shows the community's own. */
  successButton: { label: string; url: string } | null;
  imageUrl: string | null;
  /** Lets the page reserve the banner's height before the file loads. */
  imageSize: ImageDimensions | null;
  fields: FormField[];
  closedReason: FormClosedReason | null;
  /** Sent back on submit so a form edited mid-visit asks for a refresh. */
  version: string;
  /** Signed-in visitors who already belong see "View" instead of "Join". */
  viewer: { isMember: boolean };
  theme: PageTheme;
  organization: {
    name: string;
    type: OrganizationType;
    slug: string;
    logoUrl: string | null;
  };
};

export type FormTemplate = {
  id: string;
  name: string;
  fields: FormField[];
  /** Shipped with the app; can be used but not edited or deleted. */
  isBuiltIn: boolean;
  updatedAt: string | null;
};

export type FormFileLink = { url: string };

export type FormUploadTicket = {
  key: string;
  uploadUrl: string;
  headers: { 'Content-Type': FormFileContentType };
  expiresAt: string;
};

export type FormSubmissionResult = { id: string };

export const FORM_DETAIL_TABS = [
  'questions',
  'responses',
  'qr-codes',
  'insights',
  'settings',
] as const;
export type FormDetailTab = (typeof FORM_DETAIL_TABS)[number];

// ── Shared rules ────────────────────────────────────────────────────────────

export function visibleFormFields(fields: FormField[]) {
  return fields.filter((field) => !field.hiddenAt);
}

export function visibleFieldOptions(field: FormField) {
  return (field.options ?? []).filter((option) => !option.hiddenAt);
}

/** Grid answers are objects too; only a file answer has a content type. */
export function isFormFileAnswer(answer: unknown): answer is FormFileAnswer {
  return !!answer && typeof answer === 'object' && 'contentType' in answer;
}

export function visibleFieldRows(field: FormField) {
  return (field.rows ?? []).filter((row) => !row.hiddenAt);
}

/** Questions as visitors see them: nothing removed, down to options and rows. */
export function visitorFormFields(fields: FormField[]): FormField[] {
  return visibleFormFields(fields).map((field) => ({
    ...field,
    options: field.options ? visibleFieldOptions(field) : undefined,
    rows: field.rows ? visibleFieldRows(field) : undefined,
  }));
}

export function formClosedReason(
  form: {
    isOpen: boolean;
    archivedAt: Date | string | null;
    closesAt: Date | string | null;
    maxSubmissions: number | null;
  },
  submissionCount: number,
  now = new Date()
): FormClosedReason | null {
  if (form.archivedAt) return 'archived';
  if (form.closesAt && new Date(form.closesAt) <= now) return 'expired';
  if (form.maxSubmissions !== null && submissionCount >= form.maxSubmissions) {
    return 'full';
  }
  if (!form.isOpen) return 'closed';
  return null;
}

/** Answer as plain text, for the table, CSV and email. */
export function formatFormAnswer(
  field: FormField,
  answer: FormAnswerSummary | undefined
): string {
  if (answer === undefined || answer === null || answer === '') return '';
  const optionLabel = (id: string) =>
    field.options?.find((option) => option.id === id)?.label ?? '';
  if (isGridField(field.type) && typeof answer === 'object') {
    const picks = answer as FormGridAnswer;
    return (field.rows ?? [])
      .flatMap((row) => {
        const columns = [picks[row.id] ?? []].flat().map(optionLabel);
        const value = columns.filter(Boolean).join(', ');
        return value ? [`${row.label}: ${value}`] : [];
      })
      .join('\n');
  }
  if (typeof answer === 'object' && !Array.isArray(answer)) {
    return (answer as FormFileAnswerSummary).name;
  }
  if (field.type === 'radio' || field.type === 'dropdown') {
    return optionLabel(String(answer));
  }
  if (field.type === 'checkboxes' && Array.isArray(answer)) {
    return answer.map(optionLabel).filter(Boolean).join(', ');
  }
  return String(answer);
}
