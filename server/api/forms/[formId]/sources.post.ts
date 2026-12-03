import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { createSource } from '~~/server/features/form/form.service';
import {
  CreateFormSourceRequest,
  FormRouteParams,
} from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record } = await authorizeFormAccess(event, formId, 'form:update');
  const { name } = await parseRequestBody(event, CreateFormSourceRequest);

  const source = await createSource(record, name);
  enrichLog(event, { form_source: { id: source.id, name: source.name } });
  return respondCreated(event, `/api/form-sources/${source.id}`, source);
});
