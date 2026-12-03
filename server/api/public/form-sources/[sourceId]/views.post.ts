import {
  findFormSourceContext,
  insertFormView,
} from '~~/server/features/form/form.repository';
import { FormSourceRouteParams } from '~~/shared/contracts/form';

// One open per visitor per QR per day, so refreshes don't inflate the count.
const VIEW_COOKIE_MAX_AGE = 60 * 60 * 24;

/** Counts a public form being opened, for the per-QR conversion rate. */
export default defineEventHandler(async (event) => {
  const { sourceId } = await parseRouteParams(event, FormSourceRouteParams);
  const cookieName = `lp_form_viewed_${sourceId}`;
  if (getCookie(event, cookieName)) return respondNoContent(event);

  const context = await findFormSourceContext(sourceId);
  if (!context) throw notFound('Form');

  setCookie(event, cookieName, '1', {
    httpOnly: true,
    secure: !import.meta.dev,
    sameSite: 'lax',
    path: '/',
    maxAge: VIEW_COOKIE_MAX_AGE,
  });
  await insertFormView(context.form.id, sourceId);
  return respondNoContent(event);
});
