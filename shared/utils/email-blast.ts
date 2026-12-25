import type { EmailBlastAudience } from '~~/shared/contracts/marketing';

const EVERYONE: readonly EmailBlastAudience[] = [
  'users',
  'communities',
  'companies',
];
const ORGANIZATIONS: readonly EmailBlastAudience[] = [
  'communities',
  'companies',
];

export const EMAIL_BLAST_VARIABLES = [
  { key: 'firstName', label: 'First name', audiences: EVERYONE },
  { key: 'name', label: 'Full name', audiences: EVERYONE },
  { key: 'email', label: 'Email', audiences: EVERYONE },
  { key: 'dashboardUrl', label: 'Dashboard link', audiences: EVERYONE },
  { key: 'cardUrl', label: 'Card link', audiences: ['users'] },
  { key: 'planName', label: 'Plan', audiences: ['users'] },
  { key: 'expiryDate', label: 'Plan end date', audiences: ['users'] },
  {
    key: 'organizationName',
    label: 'Organization name',
    audiences: ORGANIZATIONS,
  },
  {
    key: 'organizationUrl',
    label: 'Organization link',
    audiences: ORGANIZATIONS,
  },
  { key: 'memberCount', label: 'Member count', audiences: ORGANIZATIONS },
  { key: 'cardCount', label: 'Card count', audiences: ORGANIZATIONS },
] as const satisfies readonly {
  key: string;
  label: string;
  audiences: readonly EmailBlastAudience[];
}[];

export type EmailBlastVariableKey =
  (typeof EMAIL_BLAST_VARIABLES)[number]['key'];

export type EmailBlastValues = Partial<Record<EmailBlastVariableKey, string>>;

const PLACEHOLDER = /\{\{\s*([\w.]+)\s*\}\}/g;

export function invalidEmailBlastVariables(
  text: string,
  audience: EmailBlastAudience
) {
  const allowed = new Set<string>(
    EMAIL_BLAST_VARIABLES.filter((variable) =>
      (variable.audiences as readonly string[]).includes(audience)
    ).map((variable) => variable.key)
  );
  const keys = [...text.matchAll(PLACEHOLDER)].map((match) => match[1]!);
  return [...new Set(keys)].filter((key) => !allowed.has(key));
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function fillEmailBlastTemplate(
  text: string,
  values: EmailBlastValues,
  format: 'html' | 'text'
) {
  return text.replace(PLACEHOLDER, (_, key: string) => {
    const value = values[key as EmailBlastVariableKey] ?? '';
    if (format === 'text') return value;
    const escaped = escapeHtml(value);
    return key.endsWith('Url') && value
      ? `<a href="${escaped}" target="_blank" rel="noopener noreferrer">${escaped}</a>`
      : escaped;
  });
}
