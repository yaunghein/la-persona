import { listMyApplications } from '~~/server/features/opportunity/opportunity.service';

/** The caller's applications in every community, newest first. */
export default defineEventHandler(async (event) => {
  const principal = requirePrincipal(event);
  return listMyApplications(principal.user.id);
});
