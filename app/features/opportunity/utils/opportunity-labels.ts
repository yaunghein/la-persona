import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import {
  EXPERIENCE_LEVEL_LABELS,
  OPPORTUNITY_TYPE_LABELS,
  WORK_MODE_LABELS,
  type ApplicationStatus,
  type OpportunityClosedReason,
  type OpportunitySummary,
} from '~~/shared/contracts/opportunity';

export function opportunityStatusLabel(reason: OpportunityClosedReason | null) {
  if (reason === 'expired') return 'Deadline passed';
  if (reason === 'full') return 'Full';
  if (reason === 'closed') return 'Closed';
  return 'Open';
}

/** Why members can't apply anymore, in their words. */
export function opportunityClosedExplanation(
  opportunity: Pick<OpportunitySummary, 'closedReason' | 'closeNote'>
) {
  if (opportunity.closedReason === 'expired') {
    return 'The application deadline has passed.';
  }
  if (opportunity.closedReason === 'full') {
    return 'This opportunity has all the applications it needs.';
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

export function deadlineLabel(deadline: string | null) {
  return deadline
    ? `Apply by ${format(parseISO(deadline), 'd MMM yyyy')}`
    : null;
}

export function interviewTimeLabel(at: string | null) {
  return at
    ? format(new Date(at), "EEE, d MMM yyyy 'at' h:mm a")
    : 'Time to be arranged';
}
