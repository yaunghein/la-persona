import type { FormTemplateRecord } from '~~/server/features/form/form-template.repository';
import type {
  FormRecord,
  FormSourceRecord,
} from '~~/server/features/form/form.repository';
import {
  formClosedReason,
  visitorFormFields,
  type FormDetail,
  type FormSource,
  type FormSummary,
  type FormTemplate,
  type PublicForm,
} from '~~/shared/contracts/form';
import type {
  BackgroundTheme,
  OrganizationType,
} from '~~/shared/utils/constants';
import { publicFormAbsoluteUrl } from '~~/shared/utils/routes';

const iso = (value: Date | null) => (value ? value.toISOString() : null);

export function toFormSummary(row: {
  form: FormRecord;
  submissionCount: number;
  viewCount: number;
  sourceCount: number;
  lastSubmittedAt: Date | string | null;
}): FormSummary {
  const { form } = row;
  return {
    id: form.id,
    title: form.title,
    closedReason: formClosedReason(form, row.submissionCount),
    archivedAt: iso(form.archivedAt),
    submissionCount: row.submissionCount,
    viewCount: row.viewCount,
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
    submitLabel: form.submitLabel,
    successButtonLabel: form.successButtonLabel,
    successButtonUrl: form.successButtonUrl,
    imageUrl: resolveObjectStorageUrl(form.imageKey) || null,
    imageKey: form.imageKey,
    themeColor: form.themeColor,
    themeMode: form.themeMode,
    fields: form.fields,
    isOpen: form.isOpen,
    closesAt: iso(form.closesAt),
    maxSubmissions: form.maxSubmissions,
    notifyUserIds: form.notifyUserIds,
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
    pageThemeColor: string | null;
    pageThemeMode: BackgroundTheme | null;
  };
  submissionCount: number;
  isViewerMember: boolean;
  imageSize: PublicForm['imageSize'];
}): PublicForm {
  const { source, form, organization } = context;
  const closedReason = source.archivedAt
    ? 'archived'
    : formClosedReason(form, context.submissionCount);
  const fields = visitorFormFields(form.fields);
  return {
    sourceId: source.id,
    title: form.title,
    description: form.description,
    submitLabel: form.submitLabel,
    successButton:
      form.successButtonLabel && form.successButtonUrl
        ? { label: form.successButtonLabel, url: form.successButtonUrl }
        : null,
    imageUrl: resolveObjectStorageUrl(form.imageKey) || null,
    imageSize: context.imageSize,
    fields: closedReason ? [] : fields,
    closedReason,
    version: form.updatedAt.toISOString(),
    viewer: { isMember: context.isViewerMember },
    theme: {
      color: form.themeColor ?? organization.pageThemeColor,
      mode: form.themeMode ?? organization.pageThemeMode,
    },
    organization: {
      name: organization.name,
      type: organization.type,
      slug: organization.slug,
      logoUrl: resolveObjectStorageUrl(organization.logo) || null,
    },
  };
}

export function toFormTemplate(row: FormTemplateRecord): FormTemplate {
  return {
    id: row.id,
    name: row.name,
    fields: row.fields,
    isBuiltIn: false,
    updatedAt: row.updatedAt.toISOString(),
  };
}
