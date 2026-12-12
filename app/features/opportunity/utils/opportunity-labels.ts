import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import {
  deadlinePassed,
  EXPERIENCE_LEVEL_LABELS,
  OPPORTUNITY_TYPE_LABELS,
  WORK_MODE_LABELS,
  type ApplicationStatus,
  type OpportunityClosedReason,
  type OpportunitySummary,
} from '~~/shared/contracts/opportunity';
import {
  formatZonedTime,
  formatZonedWeekdayDate,
  viewerTimeZoneSuffix,
} from '~~/shared/utils/time-zone';

export function opportunityStatusLabel(reason: OpportunityClosedReason | null) {
  if (reason === 'full') return 'Full';
  if (reason === 'closed') return 'Closed';
  return 'Open';
}

/** Why members can't apply anymore, in their words. */
export function opportunityClosedExplanation(
  opportunity: Pick<OpportunitySummary, 'closedReason' | 'closeNote'>
) {
  if (opportunity.closedReason === 'full') {
    return 'This opportunity has all the applications it needs.';
  }
  if (opportunity.closedReason === 'expired') {
    return 'Applications closed when the deadline passed.';
  }
  return opportunity.closeNote || 'This opportunity is closed.';
}

/** Steps a member's application has reached are shown in green. */
export function isHopefulStatus(status: ApplicationStatus) {
  return (
    status === 'shortlisted' || status === 'interview' || status === 'selected'
  );
}

export function opportunityFacts(opportunity: OpportunitySummary) {
  return [
    OPPORTUNITY_TYPE_LABELS[opportunity.type],
    EXPERIENCE_LEVEL_LABELS[opportunity.experienceLevel],
    opportunity.location
      ? `${WORK_MODE_LABELS[opportunity.workMode]} • ${opportunity.location}`
      : WORK_MODE_LABELS[opportunity.workMode],
  ];
}

export function postedAgoLabel(createdAt: string) {
  return `Posted ${formatDistanceToNowStrict(new Date(createdAt), { addSuffix: true })}`;
}

/** "Apply by 20 Dec 2026", or "Deadline passed" once that day is over in the community's zone (applications close then). */
export function deadlineLabel(deadline: string | null, timeZone: string) {
  if (!deadline) return null;
  return deadlinePassed(deadline, timeZone)
    ? 'Deadline passed'
    : `Apply by ${format(parseISO(deadline), 'd MMM yyyy')}`;
}

/** In the community's zone, named when the viewer's clock differs. */
export function interviewTimeLabel(at: string | null, timeZone: string) {
  return at
    ? `${formatZonedWeekdayDate(at, timeZone)} at ${formatZonedTime(at, timeZone)}${viewerTimeZoneSuffix(at, timeZone)}`
    : 'Time to be arranged';
}
