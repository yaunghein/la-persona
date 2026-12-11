import { z } from 'zod';
import { StoredImageReference } from '~~/shared/contracts/card';
import {
  FORM_FIELDS_MAX,
  FormFieldInput,
  type FormAnswerSummary,
  type FormAnswers,
  type FormField,
  type FormStats,
} from '~~/shared/contracts/form';

export const OPPORTUNITY_TYPES = [
  'full_time',
  'part_time',
  'contract',
  'freelance',
  'internship',
  'volunteer',
  'other',
] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];
export const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  freelance: 'Freelance',
  internship: 'Internship',
  volunteer: 'Volunteer',
  other: 'Other',
};

export const EXPERIENCE_LEVELS = [
  'entry',
  'junior',
  'mid',
  'senior',
  'lead',
  'any',
] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export const EXPERIENCE_LEVEL_LABELS: Record<ExperienceLevel, string> = {
  entry: 'Entry level',
  junior: 'Junior',
  mid: 'Mid level',
  senior: 'Senior',
  lead: 'Lead',
  any: 'Any level',
};

export const WORK_MODES = ['on_site', 'remote', 'hybrid'] as const;
export type WorkMode = (typeof WORK_MODES)[number];
export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  on_site: 'On-site',
  remote: 'Remote',
  hybrid: 'Hybrid',
};

/** In pipeline order; `not_selected` can follow any step. */
export const APPLICATION_STATUSES = [
  'applied',
  'in_review',
  'shortlisted',
  'interview',
  'selected',
  'not_selected',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: 'Applied',
  in_review: 'In review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  selected: 'Selected',
  not_selected: 'Not selected',
};

export const INTERVIEW_FORMATS = ['online', 'on_site', 'phone'] as const;
export type InterviewFormat = (typeof INTERVIEW_FORMATS)[number];
export const INTERVIEW_FORMAT_LABELS: Record<InterviewFormat, string> = {
  online: 'Online',
  on_site: 'On-site',
  phone: 'Phone',
};

/** Closed by an organizer, or full. The deadline is only shown, never enforced. */
export type OpportunityClosedReason = 'closed' | 'expired' | 'full';

export const OPPORTUNITY_TITLE_MAX = 120;
export const OPPORTUNITY_NOTE_MAX = 1000;

/** Members can be emailed about one opportunity at most once per this many days. */
export const ANNOUNCEMENT_COOLDOWN_DAYS = 14;

/**
 * Starting outline for a new description; organizers fill in or delete each
 * part. Bold paragraphs, since the sanitizer keeps no headings.
 */
export const OPPORTUNITY_DESCRIPTION_OUTLINE =
  '<p><strong>About the opportunity</strong></p><p></p><p><strong>What you’ll do</strong></p><ul><li><p></p></li></ul><p><strong>You may be a fit if</strong></p><ul><li><p></p></li></ul>';

// ── Requests ────────────────────────────────────────────────────────────────

export const OpportunityRouteParams = z.object({
  opportunityId: z.string().trim().min(1),
});
export type OpportunityRouteParams = z.infer<typeof OpportunityRouteParams>;

export const OpportunityApplicationRouteParams = z.object({
  applicationId: z.string().trim().min(1),
});
export type OpportunityApplicationRouteParams = z.infer<
  typeof OpportunityApplicationRouteParams
>;

export const OpportunityApplicationFileRouteParams =
  OpportunityApplicationRouteParams.extend({
    fieldId: z.string().trim().min(1).max(32),
  });
export type OpportunityApplicationFileRouteParams = z.infer<
  typeof OpportunityApplicationFileRouteParams
>;

const HttpsUrl = z
  .url({ protocol: /^https$/, message: 'Enter a link starting with https://' })
  .max(2048);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .transform((value) => value || null)
    .nullable();

const OpportunityDetailsInput = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title.')
    .max(
      OPPORTUNITY_TITLE_MAX,
      `Keep the title under ${OPPORTUNITY_TITLE_MAX} characters.`
    )
    // It becomes part of email subjects.
    .regex(/^[^\r\n]+$/, 'Keep the title on one line.'),
  description: z.string().max(20000),
  /** An organizer of this community; checked on the server. */
  postedByUserId: z.string().trim().min(1).max(64),
  companyName: optionalText(120),
  companyLogoUrl: StoredImageReference.nullable(),
  companyAbout: optionalText(2000),
  type: z.enum(OPPORTUNITY_TYPES),
  experienceLevel: z.enum(EXPERIENCE_LEVELS),
  workMode: z.enum(WORK_MODES),
  location: optionalText(120),
  compensation: optionalText(120),
  openings: z.number().int().min(1).max(1000).nullable(),
  /** Last day to apply (Yangon); applications close when it ends. */
  deadline: z.iso.date().nullable(),
  maxApplications: z.number().int().min(1).max(100_000).nullable(),
});

const OpportunityFieldsInput = z
  .array(FormFieldInput)
  .max(FORM_FIELDS_MAX, `Add up to ${FORM_FIELDS_MAX} questions.`)
  .refine(
    (fields) => fields.every((field) => !field.sendsConfirmation),
    'Applicants get their own emails, so no question sends a copy.'
  );

export const CreateOpportunityRequest = OpportunityDetailsInput.extend({
  /** Copied from a template; edited later on the Questions tab. */
  fields: OpportunityFieldsInput.default([]),
});
export type CreateOpportunityRequest = z.infer<typeof CreateOpportunityRequest>;

export const UpdateOpportunityRequest = OpportunityDetailsInput.partial()
  .extend({
    fields: OpportunityFieldsInput.optional(),
    isOpen: z.boolean().optional(),
    /** Required when closing by hand; members see it. */
    closeNote: optionalText(300).optional(),
    /** The `updatedAt` the editor loaded; a newer save by someone else is a 409. */
    expectedUpdatedAt: z.iso.datetime(),
  })
  .refine((request) => Object.keys(request).length > 1, 'Nothing to update.')
  .refine((request) => request.isOpen !== false || !!request.closeNote, {
    path: ['closeNote'],
    message: 'Tell members why it closed.',
  });
export type UpdateOpportunityRequest = z.infer<typeof UpdateOpportunityRequest>;

export const ApplyToOpportunityRequest = z.object({
  answers: z.record(z.string().max(32), z.unknown()),
  /** The opportunity version the member loaded; a newer one means "please refresh". */
  version: z.iso.datetime(),
});
export type ApplyToOpportunityRequest = z.infer<
  typeof ApplyToOpportunityRequest
>;

export const InterviewDetailsInput = z
  .object({
    format: z.enum(INTERVIEW_FORMATS),
    /** Null means "to be arranged". */
    at: z.iso.datetime().nullable(),
    meetingUrl: HttpsUrl.nullable(),
    address: optionalText(300),
    mapUrl: HttpsUrl.nullable(),
    contactUserId: z.string().trim().min(1).max(64),
  })
  .superRefine((interview, context) => {
    // An hour of slack, so a time entered as the interview starts still saves.
    if (
      interview.at &&
      new Date(interview.at).getTime() < Date.now() - 3_600_000
    ) {
      context.addIssue({
        code: 'custom',
        path: ['at'],
        message: 'Pick a time that hasn’t passed.',
      });
    }
    if (interview.format === 'online' && !interview.meetingUrl) {
      context.addIssue({
        code: 'custom',
        path: ['meetingUrl'],
        message: 'Add the meeting link.',
      });
    }
    if (interview.format === 'on_site' && !interview.address) {
      context.addIssue({
        code: 'custom',
        path: ['address'],
        message: 'Add the address.',
      });
    }
  });
export type InterviewDetailsInput = z.infer<typeof InterviewDetailsInput>;

export const UpdateApplicationStatusRequest = z
  .object({
    status: z.enum(APPLICATION_STATUSES).exclude(['applied']),
    note: optionalText(OPPORTUNITY_NOTE_MAX).optional(),
    interview: InterviewDetailsInput.optional(),
  })
  .refine((request) => request.status !== 'interview' || !!request.interview, {
    path: ['interview'],
    message: 'Add the interview details.',
  });
export type UpdateApplicationStatusRequest = z.infer<
  typeof UpdateApplicationStatusRequest
>;

export const DeclineRemainingRequest = z.object({
  note: optionalText(OPPORTUNITY_NOTE_MAX).optional(),
});
export type DeclineRemainingRequest = z.infer<typeof DeclineRemainingRequest>;

export const ListApplicationsQuery = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});
export type ListApplicationsQuery = z.infer<typeof ListApplicationsQuery>;

// ── Responses ───────────────────────────────────────────────────────────────

/** Someone's community card, as shown to the other side. */
export type OpportunityPerson = {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  position: string | null;
  company: string | null;
  phone: string | null;
  cardSlug: string | null;
};

export type InterviewDetails = {
  format: InterviewFormat;
  at: string | null;
  meetingUrl: string | null;
  address: string | null;
  mapUrl: string | null;
  contact: OpportunityPerson | null;
};

/** The caller's own application, as the member sees it. */
export type MyApplication = {
  id: string;
  status: ApplicationStatus;
  statusNote: string | null;
  statusChangedAt: string | null;
  submittedAt: string;
  /** Their own answers, file keys included, so they can edit and resend them. */
  answers: FormAnswers;
  interview: InterviewDetails | null;
  /** Answers can change until an organizer opens the application. */
  canEdit: boolean;
};

export type OpportunitySummary = {
  id: string;
  title: string;
  companyName: string | null;
  companyLogoUrl: string | null;
  type: OpportunityType;
  experienceLevel: ExperienceLevel;
  workMode: WorkMode;
  location: string | null;
  compensation: string | null;
  deadline: string | null;
  closedReason: OpportunityClosedReason | null;
  closeNote: string | null;
  createdAt: string;
  /** Organizers only. */
  stats: { applications: number; views: number } | null;
  /** Members only: their application, if any. */
  myApplication: { id: string; status: ApplicationStatus } | null;
};

export type OpportunityDetail = Omit<
  OpportunitySummary,
  'myApplication' | 'companyLogoUrl'
> & {
  description: string;
  companyLogoUrl: string | null;
  /** The stored key, so the editor can send it back unchanged. */
  companyLogoKey: string | null;
  companyAbout: string | null;
  openings: number | null;
  maxApplications: number | null;
  fields: FormField[];
  isOpen: boolean;
  postedBy: OpportunityPerson | null;
  /** Organizers only; question kinds lock once someone applied. */
  applicationCount: number | null;
  announcedAt: string | null;
  updatedAt: string;
  myApplication: MyApplication | null;
  /** Why the caller can't apply now (members only). */
  applyBlockedReason: 'closed' | 'no_card' | null;
};

export type OpportunityApplicationRow = {
  id: string;
  status: ApplicationStatus;
  statusNote: string | null;
  statusChangedAt: string | null;
  submittedAt: string;
  applicant: OpportunityPerson;
  answers: Record<string, FormAnswerSummary>;
  interview: InterviewDetails | null;
};

export type OpportunityApplicationsPage = {
  items: OpportunityApplicationRow[];
  total: number;
  limit: number;
  offset: number;
  /** Per-status totals for the tabs, unaffected by the status filter. */
  statusCounts: Record<ApplicationStatus, number>;
};

/** One row of "My applications". */
export type MyApplicationSummary = MyApplication & {
  organizationSlug: string;
  opportunity: OpportunitySummary;
};

export type OpportunityStats = {
  views: number;
  applications: number;
  statusCounts: Record<ApplicationStatus, number>;
  trend: { labels: string[]; applications: number[]; views: number[] };
  choices: FormStats['choices'];
};

export type OpportunityOrganizer = { userId: string; name: string };

export type AdminOpportunityRow = {
  id: string;
  title: string;
  organization: { id: string; name: string; slug: string };
  closedReason: OpportunityClosedReason | null;
  applications: number;
  createdAt: string;
};

export const OPPORTUNITY_DETAIL_TABS = [
  'details',
  'questions',
  'applications',
  'insights',
] as const;
export type OpportunityDetailTab = (typeof OPPORTUNITY_DETAIL_TABS)[number];

// ── Shared rules ────────────────────────────────────────────────────────────

/** `closesAt` is the start of the day after the deadline, so the deadline day still counts. */
export function opportunityClosedReason(
  opportunity: {
    isOpen: boolean;
    closesAt: Date | string | null;
    maxApplications: number | null;
  },
  applicationCount: number,
  now = new Date()
): OpportunityClosedReason | null {
  if (!opportunity.isOpen) return 'closed';
  if (opportunity.closesAt && new Date(opportunity.closesAt) <= now) {
    return 'expired';
  }
  if (
    opportunity.maxApplications !== null &&
    applicationCount >= opportunity.maxApplications
  ) {
    return 'full';
  }
  return null;
}

/** Today in Yangon as YYYY-MM-DD, the calendar deadlines are written in. */
export function yangonToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yangon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** True once the whole deadline day (Yangon) is over. */
export function deadlinePassed(deadline: string | null, now = new Date()) {
  return !!deadline && deadline < yangonToday(now);
}

/** When members can next be emailed about this opportunity; null means now. */
export function nextAnnouncementAt(
  announcedAt: Date | string | null,
  now = new Date()
) {
  if (!announcedAt) return null;
  const next = new Date(
    new Date(announcedAt).getTime() + ANNOUNCEMENT_COOLDOWN_DAYS * 86_400_000
  );
  return next > now ? next : null;
}

// ── Opportunity email preferences ───────────────────────────────────────────

export const OpportunityEmailOptOutRouteParams = z.object({
  token: z.string().min(1).max(512),
});

/** What an unsubscribe link points at; opening it changes nothing. */
export type OpportunityEmailOptOut = {
  organizationName: string;
  email: string;
  isOptedOut: boolean;
};

/** One community on the member's Email preferences page. */
export type CommunityEmailPreference = {
  organization: { id: string; name: string; slug: string };
  opportunityEmails: boolean;
};

export const UpdateCommunityEmailPreferenceRequest = z.object({
  opportunityEmails: z.boolean(),
});

export type UpdateCommunityEmailPreferenceRequest = z.infer<
  typeof UpdateCommunityEmailPreferenceRequest
>;
