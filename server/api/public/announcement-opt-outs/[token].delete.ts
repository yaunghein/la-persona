import { optBackIntoAnnouncements } from '~~/server/features/marketing/announcement-opt-out.service';
import { AnnouncementOptOutRouteParams } from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  const { token } = await parseRouteParams(
    event,
    AnnouncementOptOutRouteParams
  );
  const userId = await optBackIntoAnnouncements(token);
  enrichLog(event, {
    announcement_opt_out: { user_id: userId, action: 'opt_in' },
  });
  return respondNoContent(event);
});
