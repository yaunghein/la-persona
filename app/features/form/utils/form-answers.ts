import {
  formatFormAnswer,
  isGridField,
  visibleFormFields,
  visibleFieldRows,
  type FormAnswerSummary,
  type FormField,
  type FormFileAnswerSummary,
  type FormGridAnswer,
} from '~~/shared/contracts/form';
import { DEFAULT_PHONE_COUNTRY_CODE } from '~~/shared/utils/phone';

export type FormFileAnswerValue = { key: string; name: string };
export type FormPhoneAnswerValue = { number: string; countryCode: string };
/** A 12-hour time as typed; the server stores it as 24-hour `HH:mm`. */
export type FormTimeAnswerValue = {
  hour: string;
  minute: string;
  period: '' | 'AM' | 'PM';
};
/** One answer while it's being filled in. UInput type="number" stores a number. */
export type FormAnswerValue =
  | string
  | number
  | string[]
  | FormPhoneAnswerValue
  | FormTimeAnswerValue
  | FormFileAnswerValue
  /** Only answered rows are kept, so an untouched grid is `{}`. */
  | FormGridAnswer
  | undefined;

/**
 * An answer short enough for one table cell; the full one opens in a
 * slideover. A grid reads as how many rows got each answer, most common first.
 */
export function formAnswerPreview(
  field: FormField,
  answer: FormAnswerSummary | undefined
) {
  if (!isGridField(field.type)) return formatFormAnswer(field, answer);
  const picks = Object.values((answer ?? {}) as FormGridAnswer).flat();
  return (field.options ?? [])
    .map((option) => ({
      label: option.label,
      count: picks.filter((id) => id === option.id).length,
    }))
    .filter((option) => option.count)
    .sort((a, b) => b.count - a.count)
    .map((option) => `${option.label} (${option.count})`)
    .join(', ');
}

export function emptyFormAnswer(field: FormField): FormAnswerValue {
  if (field.type === 'checkboxes') return [];
  if (field.type === 'input' && field.inputType === 'phone') {
    return { number: '', countryCode: DEFAULT_PHONE_COUNTRY_CODE };
  }
  if (field.type === 'input' && field.inputType === 'time') {
    return { hour: '', minute: '', period: '' };
  }
  if (field.type === 'file' || field.type === 'scale') return undefined;
  if (isGridField(field.type)) return {};
  return '';
}

/**
 * A saved answer minus picks the form no longer has. Without this, a pick
 * on a since-removed option stays in the answer, hidden from the visitor,
 * and every submit fails. An answer saved before the question changed kind
 * starts over.
 */
export function withoutRemovedPicks(
  field: FormField,
  value: FormAnswerValue
): FormAnswerValue {
  if (field.type === 'scale') {
    const { min = 0, max = 0 } = field.scale ?? {};
    return Number.isInteger(value) &&
      (value as number) >= min &&
      (value as number) <= max
      ? value
      : undefined;
  }
  const empty = emptyFormAnswer(field);
  // UInput type="number" stores a number where the empty answer is ''.
  const shape = (answer: FormAnswerValue) =>
    Array.isArray(answer)
      ? 'list'
      : typeof answer === 'number'
        ? 'string'
        : typeof answer;
  if (
    field.type !== 'file' &&
    (shape(value) !== shape(empty) ||
      (typeof empty === 'object' &&
        !Object.keys(empty).every((key) => key in (value as object))))
  ) {
    return empty;
  }
  const optionIds = new Set((field.options ?? []).map((option) => option.id));
  if (field.type === 'radio' || field.type === 'dropdown') {
    return optionIds.has(value as string) ? value : '';
  }
  if (field.type === 'checkboxes') {
    return (value as string[]).filter((id) => optionIds.has(id));
  }
  if (isGridField(field.type)) {
    const picks = value as FormGridAnswer;
    return Object.fromEntries(
      (field.rows ?? []).flatMap((row) => {
        const kept = [picks[row.id] ?? []]
          .flat()
          .filter((id) => optionIds.has(id));
        if (!kept.length) return [];
        return [[row.id, field.type === 'radio_grid' ? kept[0]! : kept]];
      })
    );
  }
  return value;
}

export function isBlankFormAnswer(value: FormAnswerValue) {
  if (value === undefined) return true;
  if (typeof value === 'number') return Number.isNaN(value);
  if (typeof value === 'string') return !value.trim();
  if (Array.isArray(value)) return !value.length;
  if ('number' in value) return !(value as FormPhoneAnswerValue).number.trim();
  if ('hour' in value) {
    const time = value as FormTimeAnswerValue;
    return !time.hour.trim() && !time.minute.trim();
  }
  return !Object.keys(value).length;
}

// Same rules as the server's answer schemas, so the form can't be sent until
// they pass. The server still checks everything.
function invalidAnswerMessage(field: FormField, value: FormAnswerValue) {
  if (isGridField(field.type) && field.required) {
    const picks = value as FormGridAnswer;
    return visibleFieldRows(field).every((row) => row.id in picks)
      ? null
      : 'Please choose an answer for each row.';
  }
  if (field.type !== 'input') return null;
  switch (field.inputType) {
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())
        ? null
        : 'Enter a valid email.';
    case 'phone':
      return /^\+?[\d\s()-]{4,20}$/.test(
        (value as FormPhoneAnswerValue).number.trim()
      )
        ? null
        : 'Enter a valid phone number.';
    case 'number': {
      const number = Number(value);
      if (!Number.isFinite(number)) return 'Enter a number.';
      return number < 0 ? 'Enter 0 or more.' : null;
    }
    case 'time': {
      const time = value as FormTimeAnswerValue;
      if (!/^(0?[1-9]|1[0-2])$/.test(time.hour.trim())) {
        return 'Enter an hour from 1 to 12.';
      }
      if (!/^[0-5]?\d$/.test(time.minute.trim())) {
        return 'Enter minutes from 00 to 59.';
      }
      return time.period ? null : 'Choose AM or PM.';
    }
    default:
      return null;
  }
}

/** Required questions left blank and answers that won't pass, keyed by field id. */
export function formAnswerErrors(
  fields: FormField[],
  answers: Record<string, FormAnswerValue>
) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = answers[field.id];
    const message = isBlankFormAnswer(value)
      ? field.required
        ? 'This question is required.'
        : null
      : invalidAnswerMessage(field, value);
    if (message) errors[field.id] = message;
  }
  return errors;
}

/** A submitted `file` answer, or null for other fields and empty answers. */
export function fileAnswerSummary(
  answers: Record<string, unknown> | undefined,
  field: FormField
) {
  const answer = answers?.[field.id];
  return field.type === 'file' && answer
    ? (answer as FormFileAnswerSummary)
    : null;
}

/**
 * Questions grouped by the section they appear in, for answer views. The
 * first group has no heading; untitled sections read "Section N", numbered
 * as visitors saw them. Removed questions stay where they are in the list.
 */
export function groupBySection<Field extends FormField>(fields: Field[]) {
  const firstVisibleId = visibleFormFields(fields)[0]?.id;
  let number = 1;
  return fields.reduce<{ heading: string | null; fields: Field[] }[]>(
    (groups, field) => {
      if (field.section && !field.hiddenAt && field.id !== firstVisibleId) {
        number += 1;
        groups.push({
          heading: field.section.title || `Section ${number}`,
          fields: [field],
        });
      } else {
        groups.at(-1)!.fields.push(field);
      }
      return groups;
    },
    [{ heading: null, fields: [] }]
  );
}

/** Scrolls a question (`field-<id>`) into view and puts the cursor in its first input. */
export function revealField(id: string) {
  const element = document.getElementById(`field-${id}`);
  if (!element) return;
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  element
    .querySelector<HTMLElement>('input:not([type=hidden]), textarea, button')
    ?.focus({ preventScroll: true });
}
