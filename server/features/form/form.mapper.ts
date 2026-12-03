import type {
  FormRecord,
  FormSourceRecord,
} from '~~/server/features/form/form.repository';
import {
  formClosedReason,
  visibleFieldOptions,
  visibleFormFields,
  type FormDetail,
  type FormField,
  type FormSource,
  type FormSummary,
  type PublicForm,
} from '~~/shared/contracts/form';
import type { OrganizationType } from '~~/shared/utils/constants';
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';
import { publicFormAbsoluteUrl } from '~~/shared/utils/routes';

const iso = (value: Date | null) => (value ? value.toISOString() : null);

export function toFormSummary(row: {
  form: FormRecord;
  submissionCount: number;
  sourceCount: number;
  lastSubmittedAt: Date | string | null;
}): FormSummary {
  const { form } = row;
  return {
    id: form.id,
    title: form.title,
    imageUrl: resolveObjectStorageUrl(form.imageKey) || null,
    closedReason: formClosedReason(form, row.submissionCount),
    archivedAt: iso(form.archivedAt),
    submissionCount: row.submissionCount,
    sourceCount: row.sourceCount,
    // Aggregates over a subquery come back from the driver as strings.
    lastSubmittedAt: row.lastSubmittedAt
      ? new Date(row.lastSubmittedAt).toISOString()
      : null,
    createdAt: form.createdAt.toISOString(),
    updatedAt: form.updatedAt.toISOString(),
  };
}

export function toFormDetail(
  form: FormRecord,
  submissionCount: number
): FormDetail {
  return {
    id: form.id,
    title: form.title,
    description: form.description,
    imageKey: form.imageKey,
    imageUrl: resolveObjectStorageUrl(form.imageKey) || null,
    fields: form.fields,
    isOpen: form.isOpen,
    closesAt: iso(form.closesAt),
    maxSubmissions: form.maxSubmissions,
    archivedAt: iso(form.archivedAt),
    closedReason: formClosedReason(form, submissionCount),
    submissionCount,
    createdAt: form.createdAt.toISOString(),
    updatedAt: form.updatedAt.toISOString(),
  };
}

export function toFormSource(row: {
  source: FormSourceRecord;
  submissionCount: number;
  viewCount: number;
  lastSubmittedAt: Date | string | null;
}): FormSource {
  return {
    id: row.source.id,
    name: row.source.name,
    url: publicFormAbsoluteUrl(row.source.id),
    archivedAt: iso(row.source.archivedAt),
    submissionCount: row.submissionCount,
    viewCount: row.viewCount,
    lastSubmittedAt: row.lastSubmittedAt
      ? new Date(row.lastSubmittedAt).toISOString()
      : null,
    createdAt: row.source.createdAt.toISOString(),
  };
}

/** Visitors see only visible fields and options, and nothing about other QRs. */
export function toPublicForm(context: {
  source: FormSourceRecord;
  form: FormRecord;
  organization: {
    name: string;
    type: OrganizationType;
    slug: string;
    logo: string | null;
  };
  submissionCount: number;
}): PublicForm {
  const { source, form, organization } = context;
  const closedReason = source.archivedAt
    ? 'archived'
    : formClosedReason(form, context.submissionCount);
  const fields: FormField[] = visibleFormFields(form.fields).map((field) => ({
    ...field,
    options: field.options ? visibleFieldOptions(field) : undefined,
  }));
  return {
    sourceId: source.id,
    title: form.title,
    description: form.description,
    imageUrl: resolveObjectStorageUrl(form.imageKey) || null,
    fields: closedReason ? [] : fields,
    closedReason,
    version: form.updatedAt.toISOString(),
    organization: {
      name: organization.name,
      type: organization.type,
      slug: organization.slug,
      logoUrl: resolveObjectStorageUrl(organization.logo) || null,
    },
  };
}
