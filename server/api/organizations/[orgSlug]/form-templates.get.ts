import { toFormTemplate } from '~~/server/features/form/form.mapper';
import { authorizeFormsAccess } from '~~/server/features/form/form.policy';
import { listFormTemplates } from '~~/server/features/form/form-template.repository';
import { BUILT_IN_FORM_TEMPLATES } from '~~/shared/constants/form-templates';
import type { Collection } from '~~/shared/contracts/collection';
import type { FormTemplate } from '~~/shared/contracts/form';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

/** The organization's templates, then the built-in ones. */
export default defineEventHandler(
  async (event): Promise<Collection<FormTemplate>> => {
    const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
    const { organization } = await authorizeFormsAccess(
      event,
      orgSlug,
      'form:read'
    );
    const rows = await listFormTemplates(organization.id);
    return { items: [...rows.map(toFormTemplate), ...BUILT_IN_FORM_TEMPLATES] };
  }
);
