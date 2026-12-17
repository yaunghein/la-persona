import { sendOnlineReminderEmails } from '~~/server/features/event/broadcast.notifications';
import { claimDueOnlineReminders } from '~~/server/features/event/event.repository';
import { logger } from '~~/server/utils/logger';

/** Sends the 1-day and 15-minute reminders of online events. Runs every 5 minutes. */
export default defineTask({
  meta: {
    name: 'events:send-online-reminders',
    description:
      'Email online event attendees their join link before it starts',
  },
  async run() {
    const now = new Date();
    let sent = 0;
    for (const kind of ['day', 'start'] as const) {
      for (const event of await claimDueOnlineReminders(kind, now)) {
        const results = await sendOnlineReminderEmails({ event, kind });
        sent += results
          .filter((result) => result.ok)
          .flatMap((result) => result.to).length;
        const failed = results.filter((result) => !result.ok);
        if (failed.length > 0) {
          logger.error({
            task: 'events:send-online-reminders',
            event_id: event.id,
            kind,
            email: { failed },
          });
        }
      }
    }
    if (sent > 0) logger.info({ task: 'events:send-online-reminders', sent });
    return { result: { sent } };
  },
});
