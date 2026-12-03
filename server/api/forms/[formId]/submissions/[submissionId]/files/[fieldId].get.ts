import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { createFileLink } from '~~/server/features/form/form.service';
import { FormFileRouteParams } from '~~/shared/contracts/form';

/** A short-lived link to a visitor's file; the bucket never serves it publicly. */
export default defineEventHandler(async (event) => {
  const { formId, submissionId, fieldId } = await parseRouteParams(
    event,
    FormFileRouteParams
  );
  const { record } = await authorizeFormAccess(event, formId, 'form:read');
  setResponseHeader(event, 'cache-control', 'no-store');
  return createFileLink(record, submissionId, fieldId);
});
