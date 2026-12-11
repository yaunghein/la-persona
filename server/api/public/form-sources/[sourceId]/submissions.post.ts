import { submitForm } from '~~/server/features/form/form.service';
import {
  FormSourceRouteParams,
  SubmitFormRequest,
  type FormSubmissionResult,
} from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { sourceId } = await parseRouteParams(event, FormSourceRouteParams);
  const request = await parseRequestBody(event, SubmitFormRequest);
  enrichLog(event, { form_source: { id: sourceId } });

  const result = await submitForm(sourceId, request);
  enrichLog(event, {
    organization_id: result.organization.id,
    form: { id: result.form.id, title: result.form.title },
    form_source: { name: result.source.name },
    form_submission: {
      id: result.submission.id,
      notified: result.recipients.length,
    },
    email: {
      attempted: result.recipients.length > 0,
      to: result.recipients,
    },
  });
  trackEmailSends(event, result.emails);
  return respondCreated<FormSubmissionResult>(
    event,
    `/api/forms/${result.form.id}/submissions`,
    { id: result.submission.id }
  );
});
