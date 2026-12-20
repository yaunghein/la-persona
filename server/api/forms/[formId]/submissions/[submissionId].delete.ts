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
  await recordAudit(event, {
    organizationId: record.organizationId,
    action: 'form_response.deleted',
    target: { type: 'form_response', id: submissionId, label: record.title },
  });
  return respondNoContent(event);
});
