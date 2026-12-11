import {
  visibleFieldOptions,
  visibleFormFields,
  type FormField,
  type FormFieldType,
  type FormInputType,
  type UpdateFormRequest,
} from '~~/shared/contracts/form';

export type FormFieldKind =
  | `input:${FormInputType}`
  | Exclude<FormFieldType, 'input'>;

type FormDraftOption = { id?: string; key: string; label: string };
/** One question while it's being edited in the builder. */
export type FormDraftField = {
  id?: string;
  key: string;
  kind: FormFieldKind;
  label: string;
  required: boolean;
  helpText: string;
  placeholder: string;
  options: FormDraftOption[];
  sendsConfirmation: boolean;
};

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
];

export const hasFieldOptions = (kind: FormFieldKind) =>
  kind === 'radio' || kind === 'checkboxes' || kind === 'dropdown';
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
  return visibleFormFields(fields).map((field) => ({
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
    options: visibleFieldOptions(field).map((option) => ({
      id: options.asCopy ? undefined : option.id,
      key: options.asCopy ? crypto.randomUUID() : option.id,
      label: option.label,
    })),
    sendsConfirmation: !!field.sendsConfirmation,
  }));
}

/** Questions as the API takes them; new questions and options have no id yet. */
export type FormFieldInputs = NonNullable<UpdateFormRequest['fields']>;

export function toFieldInputs(drafts: FormDraftField[]): FormFieldInputs {
  return drafts.map((field) => {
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
      options: hasFieldOptions(field.kind)
        ? field.options
            .filter((option) => option.label.trim())
            .map((option) => ({ id: option.id, label: option.label.trim() }))
        : undefined,
      sendsConfirmation:
        field.kind === 'input:email' ? field.sendsConfirmation : undefined,
    };
  });
}

/** The first problem that stops the questions from saving, if any. */
export function questionDraftsError(drafts: FormDraftField[]) {
  const blank = drafts.findIndex((field) => !field.label.trim());
  if (blank >= 0) return `Question ${blank + 1} needs a question.`;
  const noOptions = drafts.findIndex(
    (field) =>
      hasFieldOptions(field.kind) &&
      !field.options.some((option) => option.label.trim())
  );
  if (noOptions >= 0) {
    return `Question ${noOptions + 1} needs at least one option.`;
  }
  return null;
}
