import { getPublicForm } from '~~/server/features/form/form.service';
import { FormSourceRouteParams } from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { sourceId } = await parseRouteParams(event, FormSourceRouteParams);
  setResponseHeader(event, 'cache-control', 'no-store');
  return getPublicForm(sourceId, findPrincipal(event)?.user.id ?? null);
});
