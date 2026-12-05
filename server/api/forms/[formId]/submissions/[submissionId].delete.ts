import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { deleteSubmissionForever } from '~~/server/features/form/form.service';
import { FormSubmissionRouteParams } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { formId, submissionId } = await parseRouteParams(
    event,
    FormSubmissionRouteParams
  );
  const { record } = await authorizeFormAccess(event, formId, 'form:delete');
  enrichLog(event, { form_submission: { id: submissionId } });
  await deleteSubmissionForever(record, submissionId);
  return respondNoContent(event);
});
