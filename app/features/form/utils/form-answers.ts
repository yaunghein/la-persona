import type { FormField } from '~~/shared/contracts/form';
import { DEFAULT_PHONE_COUNTRY_CODE } from '~~/shared/utils/phone';

export type FormFileAnswerValue = { key: string; name: string };
export type FormPhoneAnswerValue = { number: string; countryCode: string };
/** One answer while it's being filled in. UInput type="number" stores a number. */
export type FormAnswerValue =
  | string
  | number
  | string[]
  | FormPhoneAnswerValue
  | FormFileAnswerValue
  | undefined;

export function emptyFormAnswer(field: FormField): FormAnswerValue {
  if (field.type === 'checkboxes') return [];
  if (field.type === 'input' && field.inputType === 'phone') {
    return { number: '', countryCode: DEFAULT_PHONE_COUNTRY_CODE };
  }
  if (field.type === 'file') return undefined;
  return '';
}

export function isBlankFormAnswer(value: FormAnswerValue) {
  if (value === undefined) return true;
  if (typeof value === 'number') return Number.isNaN(value);
  if (typeof value === 'string') return !value.trim();
  if (Array.isArray(value)) return !value.length;
  if ('number' in value) return !value.number.trim();
  return false;
}

/** Required questions left blank, keyed by field id. */
export function missingRequiredAnswers(
  fields: FormField[],
  answers: Record<string, FormAnswerValue>
) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (field.required && isBlankFormAnswer(answers[field.id])) {
      errors[field.id] = 'This question is required.';
    }
  }
  return errors;
}
