import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { deleteFormForever } from '~~/server/features/form/form.service';
import { FormRouteParams } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record } = await authorizeFormAccess(event, formId, 'form:delete');
  await deleteFormForever(record);
  return respondNoContent(event);
});
