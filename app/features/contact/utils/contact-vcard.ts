import type { ContactSummary } from '~~/shared/contracts/contact';

export function contactVcardFileName(contact: Pick<ContactSummary, 'name'>) {
  const slug = contact.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${slug || 'contact'}.vcf`;
}
