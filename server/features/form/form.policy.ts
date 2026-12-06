import type { H3Event } from 'h3';
import {
  findFormById,
  findFormSourceContext,
} from '~~/server/features/form/form.repository';
import { findFormTemplateById } from '~~/server/features/form/form-template.repository';
import type { OrganizationMembership } from '~~/server/features/organization/membership.repository';
import type { OrganizationPermissionKey } from '~~/shared/permissions/organization';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';

/** Forms exist for communities and companies; other workspaces see "not found". */
export function assertFormsOrganization(
  organization: OrganizationMembership['organization']
) {
  if (
    organization.type !== ORGANIZATION_TYPES.COMMUNITY &&
    organization.type !== ORGANIZATION_TYPES.COMPANY
  ) {
    throw notFound();
  }
}

/** Org-scoped form collections: `/api/organizations/{orgSlug}/forms`. */
export async function authorizeFormsAccess(
  event: H3Event,
  orgSlug: string,
  permission: OrganizationPermissionKey
) {
  const access = await authorizeOrganizationAccess(event, orgSlug, permission);
  assertFormsOrganization(access.organization);
  return access;
}

export async function authorizeFormAccess(
  event: H3Event,
  formId: string,
  permission: OrganizationPermissionKey
) {
  const record = await findFormById(formId);
  if (!record) throw notFound('Form');

  const access = await authorizeOrganizationAccessById(
    event,
    record.organizationId,
    permission
  );
  assertFormsOrganization(access.organization);
  enrichLog(event, { form: { id: record.id, title: record.title } });
  return { record, ...access };
}

export async function authorizeFormSourceAccess(
  event: H3Event,
  sourceId: string,
  permission: OrganizationPermissionKey
) {
  const context = await findFormSourceContext(sourceId);
  if (!context) throw notFound('QR');

  const access = await authorizeOrganizationAccessById(
    event,
    context.form.organizationId,
    permission
  );
  assertFormsOrganization(access.organization);
  enrichLog(event, {
    form: { id: context.form.id, title: context.form.title },
    form_source: { id: context.source.id, name: context.source.name },
  });
  return { source: context.source, record: context.form, ...access };
}

export async function authorizeFormTemplateAccess(
  event: H3Event,
  templateId: string,
  permission: OrganizationPermissionKey
) {
  const template = await findFormTemplateById(templateId);
  if (!template) throw notFound('Template');

  const access = await authorizeOrganizationAccessById(
    event,
    template.organizationId,
    permission
  );
  assertFormsOrganization(access.organization);
  enrichLog(event, { form_template: { id: template.id, name: template.name } });
  return { template, ...access };
}
