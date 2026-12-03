import { authorizeFormSourceAccess } from '~~/server/features/form/form.policy';
import { updateSource } from '~~/server/features/form/form.service';
import {
  FormSourceRouteParams,
  UpdateFormSourceRequest,
} from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { sourceId } = await parseRouteParams(event, FormSourceRouteParams);
  const { source } = await authorizeFormSourceAccess(
    event,
    sourceId,
    'form:update'
  );
  const request = await parseRequestBody(event, UpdateFormSourceRequest);
  enrichLog(event, { form_source: { archived: request.archived } });
  return updateSource(source, request);
});
