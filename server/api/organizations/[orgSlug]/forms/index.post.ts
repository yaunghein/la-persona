import { authorizeFormsAccess } from '~~/server/features/form/form.policy';
import { createForm } from '~~/server/features/form/form.service';
import { CreateFormRequest } from '~~/shared/contracts/form';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const { organization, principal } = await authorizeFormsAccess(
    event,
    orgSlug,
    'form:create'
  );
  const { title } = await parseRequestBody(event, CreateFormRequest);

  const created = await createForm(organization.id, principal.user.id, title);
  enrichLog(event, { form: { id: created.id, title: created.title } });
  return respondCreated(event, `/api/forms/${created.id}`, created);
});
