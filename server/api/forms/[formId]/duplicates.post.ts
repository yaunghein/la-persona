import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { duplicateForm } from '~~/server/features/form/form.service';
import { FormRouteParams } from '~~/shared/contracts/form';

/** Copies a form's questions into a new form with a fresh "Default" QR. */
export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record, principal } = await authorizeFormAccess(
    event,
    formId,
    'form:create'
  );
  const copy = await duplicateForm(record, principal.user.id);
  enrichLog(event, { form: { copy_id: copy.id } });
  return respondCreated(event, `/api/forms/${copy.id}`, copy);
});
