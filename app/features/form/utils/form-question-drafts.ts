import {
  FORM_GRID_COLUMNS_MAX,
  FORM_GRID_ROWS_MAX,
  FORM_OPTIONS_MAX,
  visibleFieldOptions,
  visibleFieldRows,
  visibleFormFields,
  type FormField,
  type FormFieldType,
  type FormInputType,
  type FormScale,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';

/** `section` is a builder-only item: on save it becomes the next question's `section`. */
export type FormFieldKind =
  | `input:${FormInputType}`
  | Exclude<FormFieldType, 'input'>
  | 'section';

type FormDraftOption = { id?: string; key: string; label: string };
/** One question, or a section (`label` is its title, `helpText` its description), while it's being edited in the builder. */
export type FormDraftField = {
  id?: string;
  key: string;
  kind: FormFieldKind;
  label: string;
  required: boolean;
  helpText: string;
  placeholder: string;
  imageKey: string | null;
  /** A grid's columns. */
  options: FormDraftOption[];
  /** A grid's rows. */
  rows: FormDraftOption[];
  scale: FormScale;
};

export const defaultFormScale = (): FormScale => ({
  min: 1,
  max: 5,
  minLabel: '',
  maxLabel: '',
});

export const isSectionDraft = (field: FormDraftField) =>
  field.kind === 'section';

export function newSectionDraft(): FormDraftField {
  return {
    key: crypto.randomUUID(),
    kind: 'section',
    label: '',
    required: false,
    helpText: '',
    placeholder: '',
    imageKey: null,
    options: [],
    rows: [],
    scale: defaultFormScale(),
  };
}

export const FORM_FIELD_KINDS: {
  value: FormFieldKind;
  label: string;
  icon: string;
}[] = [
  { value: 'input:text', label: 'Short answer', icon: 'i-lucide-type' },
  { value: 'input:email', label: 'Email', icon: 'i-lucide-mail' },
  { value: 'input:phone', label: 'Phone', icon: 'i-lucide-phone' },
  { value: 'input:number', label: 'Number', icon: 'i-lucide-hash' },
  { value: 'textarea', label: 'Paragraph', icon: 'i-lucide-align-left' },
  { value: 'radio', label: 'Multiple choice', icon: 'i-lucide-circle-dot' },
  { value: 'checkboxes', label: 'Checkboxes', icon: 'i-lucide-square-check' },
  {
    value: 'dropdown',
    label: 'Dropdown',
    icon: 'i-lucide-circle-chevron-down',
  },
  { value: 'input:date', label: 'Date', icon: 'i-lucide-calendar' },
  { value: 'input:time', label: 'Time', icon: 'i-lucide-clock' },
  { value: 'file', label: 'File upload', icon: 'i-lucide-paperclip' },
  {
    value: 'radio_grid',
    label: 'Multiple choice grid',
    icon: 'i-lucide-grid-3x3',
  },
  {
    value: 'checkbox_grid',
    label: 'Checkbox grid',
    icon: 'i-lucide-grid-2x2-check',
  },
  { value: 'scale', label: 'Linear scale', icon: 'i-lucide-gauge' },
];

export const hasFieldRows = (kind: FormFieldKind) =>
  kind === 'radio_grid' || kind === 'checkbox_grid';
export const hasFieldOptions = (kind: FormFieldKind) =>
  kind === 'radio' ||
  kind === 'checkboxes' ||
  kind === 'dropdown' ||
  hasFieldRows(kind);
// Date and time use pickers, which have no free-text placeholder.
export const hasFieldPlaceholder = (kind: FormFieldKind) =>
  (kind.startsWith('input:') &&
    kind !== 'input:date' &&
    kind !== 'input:time') ||
  kind === 'textarea';

/**
 * Saved questions as drafts. `asCopy` drops the ids, so a template's
 * questions become new questions instead of pointing back at the template.
 */
export function toQuestionDrafts(
  fields: FormField[],
  options: { asCopy?: boolean } = {}
): FormDraftField[] {
  return visibleFormFields(fields).flatMap((field, index) => {
    const section =
      index > 0 && field.section
        ? [
            {
              ...newSectionDraft(),
              label: field.section.title,
              helpText: field.section.description,
            },
          ]
        : [];
    return [...section, toQuestionDraft(field, options)];
  });
}

function toQuestionDraft(
  field: FormField,
  options: { asCopy?: boolean }
): FormDraftField {
  return {
    id: options.asCopy ? undefined : field.id,
    key: options.asCopy ? crypto.randomUUID() : field.id,
    kind:
      field.type === 'input'
        ? (`input:${field.inputType ?? 'text'}` as FormFieldKind)
        : (field.type as FormFieldKind),
    label: field.label,
    required: field.required,
    helpText: field.helpText,
    placeholder: field.placeholder,
    imageKey: field.imageKey ?? null,
    options: visibleFieldOptions(field).map((option) => ({
      id: options.asCopy ? undefined : option.id,
      key: options.asCopy ? crypto.randomUUID() : option.id,
      label: option.label,
    })),
    rows: visibleFieldRows(field).map((row) => ({
      id: options.asCopy ? undefined : row.id,
      key: options.asCopy ? crypto.randomUUID() : row.id,
      label: row.label,
    })),
    scale: { ...(field.scale ?? defaultFormScale()) },
  };
}

/** Questions as the API takes them; new questions and options have no id yet. */
export type FormFieldInputs = NonNullable<UpdateFormRequest['fields']>;

export function toFieldInputs(drafts: FormDraftField[]): FormFieldInputs {
  const filled = (items: FormDraftOption[]) =>
    items
      .filter((item) => item.label.trim())
      .map((item) => ({ id: item.id, label: item.label.trim() }));
  return drafts.flatMap((field, index) => {
    if (isSectionDraft(field)) return [];
    const previous = drafts[index - 1];
    const section =
      previous && isSectionDraft(previous)
        ? {
            title: previous.label.trim(),
            description: previous.helpText.trim(),
          }
        : null;
    const [type, inputType] = field.kind.split(':') as [
      FormFieldType,
      FormInputType | undefined,
    ];
    return {
      id: field.id,
      type,
      inputType,
      label: field.label.trim(),
      required: field.required,
      helpText: field.helpText.trim(),
      placeholder: hasFieldPlaceholder(field.kind)
        ? field.placeholder.trim()
        : '',
      imageKey: field.imageKey,
      options: hasFieldOptions(field.kind) ? filled(field.options) : undefined,
      rows: hasFieldRows(field.kind) ? filled(field.rows) : undefined,
      scale:
        field.kind === 'scale'
          ? {
              ...field.scale,
              minLabel: field.scale.minLabel.trim(),
              maxLabel: field.scale.maxLabel.trim(),
            }
          : undefined,
      section,
    };
  });
}

/** The first problem that stops the questions from saving, if any. */
export function questionDraftsError(items: FormDraftField[]) {
  let sectionNumber = 1;
  for (const [index, item] of items.entries()) {
    if (!isSectionDraft(item)) continue;
    sectionNumber += 1;
    const next = items[index + 1];
    if (!next || isSectionDraft(next) || index === 0) {
      return index === 0
        ? 'Add a question before the first section.'
        : `Section ${sectionNumber} needs at least one question.`;
    }
  }
  const drafts = items.filter((item) => !isSectionDraft(item));
  const blank = drafts.findIndex((field) => !field.label.trim());
  if (blank >= 0) return `Question ${blank + 1} needs a question.`;
  const isEmpty = (items: FormDraftOption[]) =>
    !items.some((item) => item.label.trim());
  // Switching a long choice question to a grid keeps every option as a column.
  const filledCount = (items: FormDraftOption[]) =>
    items.filter((item) => item.label.trim()).length;
  for (const [index, field] of drafts.entries()) {
    if (hasFieldRows(field.kind)) {
      if (filledCount(field.rows) > FORM_GRID_ROWS_MAX) {
        return `Question ${index + 1} can have up to ${FORM_GRID_ROWS_MAX} rows.`;
      }
      if (filledCount(field.options) > FORM_GRID_COLUMNS_MAX) {
        return `Question ${index + 1} can have up to ${FORM_GRID_COLUMNS_MAX} columns.`;
      }
    }
    if (
      hasFieldOptions(field.kind) &&
      !hasFieldRows(field.kind) &&
      filledCount(field.options) > FORM_OPTIONS_MAX
    ) {
      return `Question ${index + 1} can have up to ${FORM_OPTIONS_MAX} options.`;
    }
    if (hasFieldRows(field.kind) && isEmpty(field.rows)) {
      return `Question ${index + 1} needs at least one row.`;
    }
    if (hasFieldOptions(field.kind) && isEmpty(field.options)) {
      return hasFieldRows(field.kind)
        ? `Question ${index + 1} needs at least one column.`
        : `Question ${index + 1} needs at least one option.`;
    }
  }
  return null;
}
