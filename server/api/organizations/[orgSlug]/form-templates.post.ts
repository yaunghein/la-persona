import { mergeFields } from '~~/server/features/form/form-fields.service';
import { toFormTemplate } from '~~/server/features/form/form.mapper';
import { authorizeFormsAccess } from '~~/server/features/form/form.policy';
import { insertFormTemplate } from '~~/server/features/form/form-template.repository';
import { CreateFormTemplateRequest } from '~~/shared/contracts/form';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const { organization, principal } = await authorizeFormsAccess(
    event,
    orgSlug,
    'form:create'
  );
  const request = await parseRequestBody(event, CreateFormTemplateRequest);
  const created = await insertFormTemplate({
    organizationId: organization.id,
    name: request.name,
    fields: mergeFields([], request.fields, false),
    createdByUserId: principal.user.id,
  });
  enrichLog(event, { form_template: { id: created.id, name: created.name } });
  return respondCreated(
    event,
    `/api/form-templates/${created.id}`,
    toFormTemplate(created)
  );
});
