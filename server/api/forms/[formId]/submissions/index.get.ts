import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import {
  exportSubmissionsCsv,
  listSubmissions,
} from '~~/server/features/form/form.service';
import {
  FormRouteParams,
  FormSubmissionsQuery,
} from '~~/shared/contracts/form';

/** Responses page by page, or all of them as CSV (`Accept: text/csv`). */
export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record, organization } = await authorizeFormAccess(
    event,
    formId,
    'form:read'
  );
  const query = await parseRequestQuery(event, FormSubmissionsQuery);
  if (!prefersCsv(event)) {
    enrichLog(event, {
      audit: 'form_submissions_read',
      form_submissions: { source_id: query.sourceId, offset: query.offset },
    });
    return listSubmissions(record, query);
  }

  const { csv, rows } = await exportSubmissionsCsv(
    record,
    organization.timeZone,
    query.sourceId
  );
  enrichLog(event, {
    audit: 'form_submissions_export',
    export: { kind: 'form_submissions', rows, source_id: query.sourceId },
  });
  await recordAudit(event, {
    organizationId: organization.id,
    action: 'form_responses.exported',
    target: { type: 'form', id: record.id, label: record.title },
    metadata: { rows },
  });
  return respondCsv(event, `form-${formId}.csv`, csv);
});
