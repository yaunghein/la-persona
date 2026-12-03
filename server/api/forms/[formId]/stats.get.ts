import { authorizeFormAccess } from '~~/server/features/form/form.policy';
import { summarizeForm } from '~~/server/features/form/form.service';
import { FormRouteParams, FormStatsQuery } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { formId } = await parseRouteParams(event, FormRouteParams);
  const { record } = await authorizeFormAccess(event, formId, 'form:read');
  const { sourceId } = await parseRequestQuery(event, FormStatsQuery);
  return summarizeForm(record, {
    sourceId,
    timezoneOffset: requestTimezoneOffset(event),
  });
});
