import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { getFormDetail } from '~~/server/features/form/form.service';
import { FormRouteParams } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record } = await authorizeFormAccess(event, formId, 'form:read');
  return getFormDetail(record);
});
