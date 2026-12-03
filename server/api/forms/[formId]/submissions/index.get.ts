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
  const { record } = await authorizeFormAccess(event, formId, 'form:read');
  const query = await parseRequestQuery(event, FormSubmissionsQuery);
  if (!prefersCsv(event)) return listSubmissions(record, query);

  const { csv, rows } = await exportSubmissionsCsv(record, query.sourceId);
  enrichLog(event, {
    export: { kind: 'form_submissions', rows, source_id: query.sourceId },
  });
  return respondCsv(event, `form-${formId}.csv`, csv);
});
