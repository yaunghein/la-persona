import { getAnnouncementOptOut } from '~~/server/features/marketing/announcement-opt-out.service';
import { AnnouncementOptOutRouteParams } from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  const { token } = await parseRouteParams(
    event,
    AnnouncementOptOutRouteParams
  );
  return getAnnouncementOptOut(token);
});
