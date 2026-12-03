import { authorizeFormsAccess } from '~~/server/features/form/form.policy';
import { listForms } from '~~/server/features/form/form.service';
import { ListFormsQuery } from '~~/shared/contracts/form';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const { organization } = await authorizeFormsAccess(
    event,
    orgSlug,
    'form:read'
  );
  const { archived } = await parseRequestQuery(event, ListFormsQuery);
  return listForms(organization.id, archived);
});
