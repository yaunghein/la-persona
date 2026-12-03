import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { updateForm } from '~~/server/features/form/form.service';
import { FormRouteParams, UpdateFormRequest } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record } = await authorizeFormAccess(event, formId, 'form:update');
  const request = await parseRequestBody(event, UpdateFormRequest);
  enrichLog(event, {
    form: {
      changed: Object.keys(request).filter(
        (key) => key !== 'expectedUpdatedAt'
      ),
    },
  });
  return updateForm(record, request);
});
