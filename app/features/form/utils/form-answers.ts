import type { FormField } from '~~/shared/contracts/form';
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
  | undefined;

export function emptyFormAnswer(field: FormField): FormAnswerValue {
  if (field.type === 'checkboxes') return [];
  if (field.type === 'input' && field.inputType === 'phone') {
    return { number: '', countryCode: DEFAULT_PHONE_COUNTRY_CODE };
  }
  if (field.type === 'input' && field.inputType === 'time') {
    return { hour: '', minute: '', period: '' };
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
  if ('hour' in value) return !value.hour.trim() && !value.minute.trim();
  return false;
}

// Same rules as the server's answer schemas, so the form can't be sent until
// they pass. The server still checks everything.
function invalidAnswerMessage(field: FormField, value: FormAnswerValue) {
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
