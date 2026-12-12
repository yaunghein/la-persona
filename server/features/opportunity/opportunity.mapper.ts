import type {
  ApplicationRecord,
  OpportunityRecord,
  PersonRow,
} from '~~/server/features/opportunity/opportunity.repository';
import type { FormAnswerSummary, FormAnswers } from '~~/shared/contracts/form';
import {
  APPLICATION_STATUSES,
  opportunityClosedReason,
  type ApplicationStatus,
  type InterviewDetails,
  type MyApplication,
  type OpportunityApplicationRow,
  type OpportunityPerson,
  type OpportunitySummary,
} from '~~/shared/contracts/opportunity';
import { resolveObjectStorageUrl } from '~~/shared/utils/object-storage';
import { internationalPhone } from '~~/shared/utils/phone';
import { zonedDateValue } from '~~/shared/utils/time-zone';

const iso = (value: Date | null) => (value ? value.toISOString() : null);

/** `closesAt` is the start of the day after the deadline, in the organization's zone. */
export function deadlineOf(closesAt: Date | null, timeZone: string) {
  return closesAt
    ? zonedDateValue(new Date(closesAt.getTime() - 1), timeZone)
    : null;
}

export function toPerson(row: PersonRow | undefined): OpportunityPerson | null {
  if (!row) return null;
  const cardName = [row.firstName, row.lastName].filter(Boolean).join(' ');
  return {
    userId: row.userId,
    name: cardName || row.name,
    email: row.email,
    avatarUrl: resolveObjectStorageUrl(row.avatarUrl || row.image) || null,
    position: row.position,
    company: row.company,
    phone: row.phone
      ? internationalPhone(row.phone, row.phoneCountryCode)
      : null,
    cardSlug: row.cardSlug,
  };
}

/** File answers lose their storage key; files open through signed links. */
function toAnswerSummaries(answers: FormAnswers) {
  return Object.fromEntries(
    Object.entries(answers).map(
      ([fieldId, answer]): [string, FormAnswerSummary] => {
        if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
          return [fieldId, answer];
        }
        const { key: _key, ...file } = answer;
        return [fieldId, file];
      }
    )
  );
}

export function toStatusCounts(
  rows: { status: ApplicationStatus; value: number }[]
) {
  return Object.fromEntries(
    APPLICATION_STATUSES.map((status) => [
      status,
      rows.find((row) => row.status === status)?.value ?? 0,
    ])
  ) as Record<ApplicationStatus, number>;
}

function toInterview(
  application: ApplicationRecord,
  people: Map<string, PersonRow>
): InterviewDetails | null {
  if (application.status !== 'interview' || !application.interviewFormat) {
    return null;
  }
  return {
    format: application.interviewFormat,
    at: iso(application.interviewAt),
    meetingUrl: application.interviewMeetingUrl,
    address: application.interviewAddress,
    mapUrl: application.interviewMapUrl,
    contact: application.interviewContactUserId
      ? toPerson(people.get(application.interviewContactUserId))
      : null,
  };
}

/** `isOpen`: answers can change only while the opportunity still takes applications. */
export function toMyApplication(
  application: ApplicationRecord,
  people: Map<string, PersonRow>,
  isOpen: boolean
): MyApplication {
  return {
    id: application.id,
    status: application.status,
    statusNote: application.statusNote,
    statusChangedAt: iso(application.statusChangedAt),
    submittedAt: application.submittedAt.toISOString(),
    answers: application.answers,
    interview: toInterview(application, people),
    canEdit: application.status === 'applied' && isOpen,
  };
}

export function toApplicationRow(
  row: { application: ApplicationRecord; applicant: PersonRow },
  people: Map<string, PersonRow>
): OpportunityApplicationRow {
  return {
    id: row.application.id,
    status: row.application.status,
    statusNote: row.application.statusNote,
    statusChangedAt: iso(row.application.statusChangedAt),
    submittedAt: row.application.submittedAt.toISOString(),
    applicant: toPerson(row.applicant)!,
    answers: toAnswerSummaries(row.application.answers),
    interview: toInterview(row.application, people),
  };
}

export function toOpportunitySummary(
  record: OpportunityRecord,
  options: {
    applicationCount: number;
    stats: OpportunitySummary['stats'];
    myApplication: OpportunitySummary['myApplication'];
    timeZone: string;
  }
): OpportunitySummary {
  return {
    id: record.id,
    title: record.title,
    companyName: record.companyName,
    companyLogoUrl: resolveObjectStorageUrl(record.companyLogoKey) || null,
    type: record.type,
    experienceLevel: record.experienceLevel,
    workMode: record.workMode,
    location: record.location,
    compensation: record.compensation,
    deadline: deadlineOf(record.closesAt, options.timeZone),
    closedReason: opportunityClosedReason(record, options.applicationCount),
    closeNote: record.isOpen ? null : record.closeNote,
    createdAt: record.createdAt.toISOString(),
    stats: options.stats,
    myApplication: options.myApplication,
  };
}
