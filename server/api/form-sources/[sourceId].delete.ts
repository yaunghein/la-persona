import { authorizeFormSourceAccess } from '~~/server/features/form/form.policy';
import { deleteSourceForever } from '~~/server/features/form/form.service';
import { FormSourceRouteParams } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { sourceId } = await parseRouteParams(event, FormSourceRouteParams);
  const { source } = await authorizeFormSourceAccess(
    event,
    sourceId,
    'form:delete'
  );
  const { deletedResponses } = await deleteSourceForever(source);
  enrichLog(event, { form_source: { deleted_responses: deletedResponses } });
  return respondNoContent(event);
});
