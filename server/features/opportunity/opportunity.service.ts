import type { H3Event } from 'h3';
import {
  GoogleCalendarApiError,
  GoogleCalendarConsentRequiredError,
  getGoogleCalendarAccessToken,
  upsertGoogleCalendarEntry,
} from '~~/server/features/event/google-calendar.service';
import {
  FILE_EXTENSIONS,
  fileKeysOf,
  answerCsvColumns,
  mergeFields,
  toGridStats,
  resolveFileAnswers,
  submissionSchema,
} from '~~/server/features/form/form-fields.service';
import {
  deadlineOf,
  toApplicationRow,
  toMyApplication,
  toOpportunitySummary,
  toPerson,
  toStatusCounts,
} from '~~/server/features/opportunity/opportunity.mapper';
import {
  sendApplicationReceived,
  sendApplicationStatusUpdate,
  sendBulkDecline,
  sendNewApplicationToOrganizer,
  sendOpportunityAnnouncement,
} from '~~/server/features/opportunity/opportunity.notifications';
import {
  claimOpportunityAnnouncement,
  countAnsweredFields,
  countApplications,
  countApplicationsWithFileKeys,
  countChoiceAnswers,
  countGridAnswers,
  declineRemainingApplications,
  deleteOpportunityWithoutApplications,
  findApplicationWithApplicant,
  findCommunityCard,
  findUserApplication,
  insertApplication,
  insertOpportunity,
  isOrganizer,
  listApplications,
  listMemberRecipients,
  listOrganizationOpportunities,
  listPeople,
  listUserApplications,
  summarizeOpportunityActivity,
  updateApplication,
  updateApplicationAnswersWhileApplied,
  updateOpportunityIfUnchanged,
  type ApplicationRecord,
  type OpportunityInsert,
  type OpportunityRecord,
} from '~~/server/features/opportunity/opportunity.repository';
import { toCsv } from '~~/server/lib/csv';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import {
  createDownloadUrl,
  createUploadTicket,
  deleteObjects,
  listObjectsUnder,
} from '~~/server/lib/object-storage';
import {
  isChoiceField,
  isFormFileAnswer,
  isGridField,
  visibleFieldOptions,
  visitorFormFields,
  visibleFormFields,
  type CreateFormUploadRequest,
  type FormChoiceFieldType,
  type FormUploadTicket,
} from '~~/shared/contracts/form';
import {
  ANNOUNCEMENT_COOLDOWN_DAYS,
  APPLICATION_STATUS_LABELS,
  deadlinePassed,
  nextAnnouncementAt,
  opportunityClosedReason,
  type ApplyToOpportunityRequest,
  type CreateOpportunityRequest,
  type ListApplicationsQuery,
  type MyApplicationSummary,
  type OpportunityApplicationsPage,
  type OpportunityDetail,
  type OpportunityStats,
  type UpdateApplicationStatusRequest,
  type UpdateOpportunityRequest,
} from '~~/shared/contracts/opportunity';
import { formatEventDateTime } from '~~/server/features/event/event-email-content';
import type { AddToGoogleCalendarResult } from '~~/shared/contracts/event';
import { opportunityAbsoluteUrl } from '~~/shared/utils/routes';
import {
  nextDateValue,
  timeZoneName,
  zonedDateTime,
} from '~~/shared/utils/time-zone';
import {
  viewerDaysBetween,
  type TimezoneOffset,
} from '~~/shared/utils/datetime';

type Organization = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  brandColor: string | null;
  timeZone: string;
};

const TREND_MAX_DAYS = 90;

/** Every applicant file for an opportunity lives under this prefix. */
function filePrefix(record: Pick<OpportunityRecord, 'id' | 'organizationId'>) {
  return `organizations/${record.organizationId}/opportunities/${record.id}/`;
}

function emailContext(record: OpportunityRecord, organization: Organization) {
  return {
    id: record.id,
    title: record.title,
    companyName: record.companyName,
    organization,
  };
}

/** A new or changed deadline can't be a day that's already over. */
function assertDeadlineAhead(
  deadline: string | null | undefined,
  timeZone: string,
  current: string | null = null
) {
  if (deadline && deadline !== current && deadlinePassed(deadline, timeZone)) {
    throw badRequest('Pick today or a later date.', 'deadline_passed');
  }
}

async function assertOrganizer(userId: string, organizationId: string) {
  if (!(await isOrganizer(userId, organizationId))) {
    throw badRequest('Choose an organizer of this community.', 'not_organizer');
  }
}

/** The deadline day ends at the next midnight in the organization's zone. */
function closesAtFrom(deadline: string | null | undefined, timeZone: string) {
  if (deadline === undefined) return undefined;
  return deadline
    ? zonedDateTime(nextDateValue(deadline), '00:00', timeZone)
    : null;
}

export async function listOpportunities(
  organization: { id: string; timeZone: string },
  viewer: { userId: string; canManage: boolean }
) {
  const rows = await listOrganizationOpportunities(
    organization.id,
    viewer.userId
  );
  return {
    items: rows.map((row) =>
      toOpportunitySummary(row.opportunity, {
        applicationCount: row.applicationCount,
        stats: viewer.canManage
          ? { applications: row.applicationCount, views: row.viewCount }
          : null,
        myApplication: row.myApplication?.id
          ? { id: row.myApplication.id, status: row.myApplication.status }
          : null,
        timeZone: organization.timeZone,
      })
    ),
  };
}

export async function getOpportunityDetail(
  record: OpportunityRecord,
  viewer: { userId: string; canManage: boolean },
  timeZone: string
): Promise<OpportunityDetail> {
  const [applicationCount, myApplication, card] = await Promise.all([
    countApplications(record.id),
    findUserApplication(record.id, viewer.userId),
    viewer.canManage
      ? null
      : findCommunityCard(viewer.userId, record.organizationId),
  ]);
  const people = await listPeople(
    record.organizationId,
    [record.postedByUserId, myApplication?.interviewContactUserId].filter(
      (id): id is string => !!id
    )
  );
  // Someone who stopped organizing is no longer the contact; show the community.
  const postedByIsOrganizer = record.postedByUserId
    ? await isOrganizer(record.postedByUserId, record.organizationId)
    : false;
  const summary = toOpportunitySummary(record, {
    applicationCount,
    stats: null,
    myApplication: null,
    timeZone,
  });
  return {
    ...summary,
    description: record.description,
    companyLogoKey: record.companyLogoKey,
    companyAbout: record.companyAbout,
    openings: record.openings,
    maxApplications: record.maxApplications,
    // Members only see live questions; deleted ones stay for the builder and CSV.
    fields: viewer.canManage ? record.fields : visitorFormFields(record.fields),
    isOpen: record.isOpen,
    postedBy:
      postedByIsOrganizer && record.postedByUserId
        ? toPerson(people.get(record.postedByUserId))
        : null,
    applicationCount: viewer.canManage ? applicationCount : null,
    announcedAt: record.announcedAt?.toISOString() ?? null,
    updatedAt: record.updatedAt.toISOString(),
    myApplication: myApplication
      ? toMyApplication(myApplication, people, !summary.closedReason)
      : null,
    applyBlockedReason:
      viewer.canManage || myApplication
        ? null
        : summary.closedReason
          ? 'closed'
          : !card
            ? 'no_card'
            : null,
  };
}

function detailsValues(
  request: Partial<CreateOpportunityRequest>,
  timeZone: string
): Partial<OpportunityInsert> {
  return {
    title: request.title,
    description:
      request.description === undefined
        ? undefined
        : (sanitizeRichText(request.description) ?? ''),
    postedByUserId: request.postedByUserId,
    companyName: request.companyName,
    companyLogoKey: request.companyLogoUrl,
    companyAbout: request.companyAbout,
    type: request.type,
    experienceLevel: request.experienceLevel,
    workMode: request.workMode,
    location: request.location,
    compensation: request.compensation,
    openings: request.openings,
    closesAt: closesAtFrom(request.deadline, timeZone),
    maxApplications: request.maxApplications,
  };
}

export async function createOpportunity(
  organization: { id: string; timeZone: string },
  userId: string,
  request: CreateOpportunityRequest
) {
  const organizationId = organization.id;
  await assertOrganizer(request.postedByUserId, organizationId);
  assertDeadlineAhead(request.deadline, organization.timeZone);
  const created = await insertOpportunity({
    ...detailsValues(request, organization.timeZone),
    title: request.title,
    type: request.type,
    experienceLevel: request.experienceLevel,
    workMode: request.workMode,
    organizationId,
    createdByUserId: userId,
    fields: mergeFields([], request.fields, false),
  });
  return getOpportunityDetail(
    created,
    { userId, canManage: true },
    organization.timeZone
  );
}

export async function updateOpportunity(
  record: OpportunityRecord,
  request: UpdateOpportunityRequest,
  userId: string,
  timeZone: string
) {
  if (request.postedByUserId) {
    await assertOrganizer(request.postedByUserId, record.organizationId);
  }
  assertDeadlineAhead(
    request.deadline,
    timeZone,
    deadlineOf(record.closesAt, timeZone)
  );
  const applicationCount = await countApplications(record.id);
  const updated = await updateOpportunityIfUnchanged(
    record.id,
    {
      updatedAt: new Date(request.expectedUpdatedAt),
      hasApplications: applicationCount > 0,
    },
    {
      ...detailsValues(request, timeZone),
      fields: request.fields
        ? mergeFields(record.fields, request.fields, applicationCount > 0)
        : undefined,
      isOpen: request.isOpen,
      closeNote:
        request.isOpen === undefined
          ? undefined
          : request.isOpen
            ? null
            : request.closeNote,
    }
  );
  if (!updated) {
    throw conflict(
      'Someone else edited this opportunity. Reload to see their changes.',
      'opportunity_changed'
    );
  }
  return getOpportunityDetail(updated, { userId, canManage: true }, timeZone);
}

export async function deleteOpportunityForever(record: OpportunityRecord) {
  if (!(await deleteOpportunityWithoutApplications(record.id))) {
    throw conflict(
      'People have applied to this opportunity, so it can only be closed.',
      'opportunity_has_applications'
    );
  }
  // Uploads from members who never finished applying.
  await deleteObjects(
    (await listObjectsUnder(filePrefix(record))).map((object) => object.key)
  );
}

export async function announceOpportunity(
  record: OpportunityRecord,
  organization: Organization
) {
  if (opportunityClosedReason(record, await countApplications(record.id))) {
    throw conflict(
      'Reopen this opportunity before emailing members about it.',
      'opportunity_closed'
    );
  }
  const isReminder = !!record.announcedAt;
  if (
    !(await claimOpportunityAnnouncement(record.id, ANNOUNCEMENT_COOLDOWN_DAYS))
  ) {
    const next = nextAnnouncementAt(record.announcedAt);
    throw conflict(
      next
        ? `Members were emailed recently. You can remind them from ${formatEventDateTime(next, organization.timeZone)} (${timeZoneName(organization.timeZone, next)}).`
        : 'Members were emailed recently. Try again later.',
      'announcement_cooldown'
    );
  }
  const recipients = await listMemberRecipients(organization.id, record.id);
  return {
    recipients: recipients.length,
    isReminder,
    emails: sendOpportunityAnnouncement(
      recipients,
      emailContext(record, organization),
      {
        isReminder,
        deadline: deadlineOf(record.closesAt, organization.timeZone),
      }
    ),
  };
}

/** Declines everyone still undecided with one note; each gets the usual email. */
export async function declineRemaining(
  record: OpportunityRecord,
  organization: Organization,
  reviewerId: string,
  note: string | null
) {
  const recipients = await declineRemainingApplications(record.id, {
    note,
    reviewerId,
  });
  return {
    declined: recipients.length,
    emails: recipients.length
      ? sendBulkDecline(recipients, emailContext(record, organization), note)
      : Promise.resolve([]),
  };
}

function assertAccepting(record: OpportunityRecord, applicationCount: number) {
  if (opportunityClosedReason(record, applicationCount)) {
    throw conflict(
      'This opportunity is no longer taking applications.',
      'opportunity_closed'
    );
  }
}

/** Presigned PUT for one file answer, while the member can still apply or edit. */
export async function issueApplicationUploadTicket(
  record: OpportunityRecord,
  userId: string,
  request: CreateFormUploadRequest
): Promise<FormUploadTicket> {
  // Without a card the member can't apply, so the file would never be used.
  if (!(await findCommunityCard(userId, record.organizationId))) {
    throw conflict(
      'You need your community card to apply.',
      'community_card_required'
    );
  }
  const existing = await findUserApplication(record.id, userId);
  if (existing && existing.status !== 'applied') {
    throw conflict(
      'The organizer is already reviewing your application.',
      'application_locked'
    );
  }
  // Closed or full: no new applications, and no more changes to sent ones.
  if (opportunityClosedReason(record, await countApplications(record.id))) {
    throw conflict(
      'This opportunity is no longer taking applications.',
      'opportunity_closed'
    );
  }
  const field = visibleFormFields(record.fields).find(
    (item) => item.id === request.fieldId
  );
  if (field?.type !== 'file') {
    throw conflict(
      'This opportunity was just updated. Please refresh.',
      'opportunity_changed'
    );
  }
  return createUploadTicket({
    key: `${filePrefix(record)}${crypto.randomUUID()}.${FILE_EXTENSIONS[request.contentType]}`,
    contentType: request.contentType,
    contentLength: request.contentLength,
  });
}

async function parseAnswers(
  record: OpportunityRecord,
  request: ApplyToOpportunityRequest,
  exceptApplicationId?: string
) {
  const fields = visibleFormFields(record.fields);
  const parsed = submissionSchema(fields, filePrefix(record)).safeParse(
    request.answers
  );
  if (!parsed.success) {
    if (request.version !== record.updatedAt.toISOString()) {
      throw conflict(
        'This opportunity was just updated. Please refresh.',
        'opportunity_changed'
      );
    }
    throw validationFailed(parsed.error);
  }
  return resolveFileAnswers(fields, parsed.data, (keys) =>
    countApplicationsWithFileKeys(record.id, keys, exceptApplicationId)
  );
}

export async function applyToOpportunity(
  record: OpportunityRecord,
  organization: Organization,
  applicant: { id: string; name: string; email: string },
  request: ApplyToOpportunityRequest
) {
  const card = await findCommunityCard(applicant.id, record.organizationId);
  if (!card) {
    throw conflict(
      'You need your community card to apply.',
      'community_card_required'
    );
  }
  const answers = await parseAnswers(record, request);
  const created = await insertApplication({
    opportunityId: record.id,
    userId: applicant.id,
    cardId: card.id,
    answers,
    assertAccepting,
  });
  if (!created) {
    throw conflict(
      'You already applied to this opportunity.',
      'already_applied'
    );
  }

  const context = emailContext(record, organization);
  const people = await listPeople(record.organizationId, [
    applicant.id,
    ...(record.postedByUserId ? [record.postedByUserId] : []),
  ]);
  const applicantName =
    toPerson(people.get(applicant.id))?.name ?? applicant.name;
  // Someone who stopped organizing doesn't get applicants' names.
  const organizer =
    record.postedByUserId &&
    (await isOrganizer(record.postedByUserId, record.organizationId))
      ? people.get(record.postedByUserId)
      : undefined;
  const emails = Promise.all([
    sendApplicationReceived(applicant, context),
    ...(organizer
      ? [
          sendNewApplicationToOrganizer(
            organizer,
            applicantName,
            created.id,
            context
          ),
        ]
      : []),
  ]);
  return {
    application: created,
    emails,
    recipients: [applicant.email, ...(organizer ? [organizer.email] : [])],
  };
}

export async function updateMyAnswers(
  record: OpportunityRecord,
  application: ApplicationRecord,
  request: ApplyToOpportunityRequest
) {
  if (application.status !== 'applied') {
    throw conflict(
      'The organizer is already reviewing your application, so it can no longer change.',
      'application_locked'
    );
  }
  if (opportunityClosedReason(record, await countApplications(record.id))) {
    throw conflict(
      'Applications are closed, so answers can no longer change.',
      'opportunity_closed'
    );
  }
  const answers = await parseAnswers(record, request, application.id);
  const updated = await updateApplicationAnswersWhileApplied(
    application.id,
    answers
  );
  if (!updated) {
    throw conflict(
      'The organizer is already reviewing your application, so it can no longer change.',
      'application_locked'
    );
  }
  // Files the member replaced are personal data nobody points to anymore.
  const kept = new Set(fileKeysOf([updated]));
  await deleteObjects(
    fileKeysOf([application]).filter((key) => !kept.has(key))
  );
  return toMyApplication(updated, new Map(), true);
}

function sameInterview(
  application: ApplicationRecord,
  interview: NonNullable<UpdateApplicationStatusRequest['interview']>
) {
  return (
    application.interviewFormat === interview.format &&
    (application.interviewAt?.toISOString() ?? null) ===
      (interview.at ? new Date(interview.at).toISOString() : null) &&
    application.interviewMeetingUrl === interview.meetingUrl &&
    application.interviewAddress === interview.address &&
    application.interviewMapUrl === interview.mapUrl &&
    application.interviewContactUserId === interview.contactUserId
  );
}

export async function changeApplicationStatus(
  found: { application: ApplicationRecord; opportunity: OpportunityRecord },
  organization: Organization,
  reviewerId: string,
  request: UpdateApplicationStatusRequest
) {
  const { application, opportunity } = found;
  if (application.userId === reviewerId) {
    throw forbidden(
      'You can’t review your own application.',
      'own_application'
    );
  }
  // Opening an application marks it in review only the first time.
  if (request.status === 'in_review' && application.status !== 'applied') {
    return {
      row: await loadApplicationRow(application.id, opportunity.organizationId),
      emails: null,
    };
  }
  const interview = request.status === 'interview' ? request.interview! : null;
  if (interview) {
    await assertOrganizer(interview.contactUserId, opportunity.organizationId);
  }

  const statusChanged = application.status !== request.status;
  const interviewChanged =
    !!interview && (statusChanged || !sameInterview(application, interview));
  const note =
    request.note === undefined ? application.statusNote : request.note;
  if (!statusChanged && !interviewChanged && note === application.statusNote) {
    return {
      row: await loadApplicationRow(application.id, opportunity.organizationId),
      emails: null,
    };
  }

  const updated = await updateApplication(
    application.id,
    {
      status: request.status,
      statusNote: statusChanged ? (request.note ?? null) : note,
      ...(statusChanged
        ? { statusChangedAt: new Date(), statusChangedByUserId: reviewerId }
        : {}),
      ...(interview
        ? {
            interviewFormat: interview.format,
            interviewAt: interview.at ? new Date(interview.at) : null,
            interviewMeetingUrl: interview.meetingUrl,
            interviewAddress: interview.address,
            interviewMapUrl: interview.mapUrl,
            interviewContactUserId: interview.contactUserId,
          }
        : {}),
    },
    request.status === 'in_review' ? 'applied' : undefined
  );
  if (!updated) {
    return {
      row: await loadApplicationRow(application.id, opportunity.organizationId),
      emails: null,
    };
  }

  const row = await loadApplicationRow(
    application.id,
    opportunity.organizationId
  );
  if (!statusChanged && !interviewChanged) return { row, emails: null };

  const people = await listPeople(opportunity.organizationId, [
    application.userId,
    ...(interview ? [interview.contactUserId] : []),
  ]);
  const applicant = people.get(application.userId)!;
  const contact = interview
    ? toPerson(people.get(interview.contactUserId))
    : null;
  const email = sendApplicationStatusUpdate(
    applicant,
    emailContext(opportunity, organization),
    {
      status: request.status,
      note: updated.statusNote,
      isInterviewUpdate: !statusChanged && interviewChanged,
      interview: interview
        ? {
            format: interview.format,
            at: interview.at ? new Date(interview.at) : null,
            meetingUrl: interview.meetingUrl,
            address: interview.address,
            mapUrl: interview.mapUrl,
            contact: contact
              ? {
                  name: contact.name,
                  email: contact.email,
                  phone: contact.phone,
                }
              : null,
          }
        : null,
    }
  );
  return {
    row,
    emails: email ? email.then((result) => [result]) : null,
    to: applicant.email,
  };
}

export async function loadApplicationRow(
  applicationId: string,
  organizationId: string
) {
  const row = await findApplicationWithApplicant(applicationId);
  if (!row) throw notFound('Application');
  const contactId = row.application.interviewContactUserId;
  const people = await listPeople(organizationId, contactId ? [contactId] : []);
  return toApplicationRow(row, people);
}

export async function listApplicationsPage(
  record: OpportunityRecord,
  query: ListApplicationsQuery
): Promise<OpportunityApplicationsPage> {
  const { items, statusRows } = await listApplications(record.id, query);
  const people = await listPeople(
    record.organizationId,
    items
      .map((item) => item.application.interviewContactUserId)
      .filter((id): id is string => !!id)
  );
  const statusCounts = toStatusCounts(statusRows);
  return {
    items: items.map((item) => toApplicationRow(item, people)),
    total: query.status
      ? statusCounts[query.status]
      : Object.values(statusCounts).reduce((sum, value) => sum + value, 0),
    limit: query.limit,
    offset: query.offset,
    statusCounts,
  };
}

export async function exportApplicationsCsv(
  record: OpportunityRecord,
  timeZone: string
) {
  const { items } = await listApplications(record.id, {});
  const columns = answerCsvColumns(record.fields);
  return {
    rows: items.length,
    csv: toCsv([
      [
        'Applied at',
        'Status',
        'Name',
        'Email',
        'Phone',
        'Position',
        'Company',
        'Card',
        ...columns.map((column) => column.header),
      ],
      ...items.map((item) => {
        const person = toPerson(item.applicant)!;
        return [
          formatEventDateTime(item.application.submittedAt, timeZone),
          APPLICATION_STATUS_LABELS[item.application.status],
          person.name,
          person.email,
          person.phone ?? '',
          person.position ?? '',
          person.company ?? '',
          person.cardSlug ?? '',
          ...columns.map((column) => column.value(item.application.answers)),
        ];
      }),
    ]),
  };
}

/** A five-minute link to one uploaded file, opened in a new tab. */
export async function createApplicationFileLink(
  application: ApplicationRecord,
  fieldId: string
) {
  const answer = application.answers[fieldId];
  if (!isFormFileAnswer(answer)) throw notFound('File');
  return {
    url: await createDownloadUrl({
      key: answer.key,
      contentType: answer.contentType,
      fileName: answer.name,
    }),
  };
}

export async function listMyApplications(
  userId: string
): Promise<{ items: MyApplicationSummary[] }> {
  const rows = await listUserApplications(userId);
  // Interview contacts are organizers of the application's own community.
  const peopleByOrganization = new Map<
    string,
    Awaited<ReturnType<typeof listPeople>>
  >();
  for (const row of rows) {
    const organizationId = row.opportunity.organizationId;
    if (peopleByOrganization.has(organizationId)) continue;
    peopleByOrganization.set(
      organizationId,
      await listPeople(
        organizationId,
        rows
          .filter((item) => item.opportunity.organizationId === organizationId)
          .map((item) => item.application.interviewContactUserId)
          .filter((id): id is string => !!id)
      )
    );
  }
  return {
    items: rows.map((row) => ({
      ...toMyApplication(
        row.application,
        peopleByOrganization.get(row.opportunity.organizationId)!,
        !opportunityClosedReason(row.opportunity, row.applicationCount)
      ),
      organizationSlug: row.organizationSlug,
      opportunity: toOpportunitySummary(row.opportunity, {
        applicationCount: row.applicationCount,
        stats: null,
        myApplication: {
          id: row.application.id,
          status: row.application.status,
        },
        timeZone: row.organizationTimeZone,
      }),
    })),
  };
}

export async function summarizeOpportunity(
  record: OpportunityRecord,
  timezoneOffset?: TimezoneOffset
): Promise<OpportunityStats> {
  const now = new Date();
  const earliest = new Date(now.getTime() - (TREND_MAX_DAYS - 1) * 86_400_000);
  const since = record.createdAt > earliest ? record.createdAt : earliest;
  const days = viewerDaysBetween(since, now, timezoneOffset);
  const choiceFields = visibleFormFields(record.fields).filter((field) =>
    isChoiceField(field.type)
  );
  const choiceFieldIds = choiceFields.map((field) => field.id);
  const gridFieldIds = visibleFormFields(record.fields)
    .filter((field) => isGridField(field.type))
    .map((field) => field.id);

  const [activity, picks, answered, gridPicks] = await Promise.all([
    summarizeOpportunityActivity(record.id, {
      since: days[0]?.start ?? since,
      timezoneOffset,
    }),
    countChoiceAnswers(record.id, choiceFieldIds),
    countAnsweredFields(record.id, [...choiceFieldIds, ...gridFieldIds]),
    countGridAnswers(record.id, gridFieldIds),
  ]);

  const byDay = (rows: { date: string; value: number }[]) => {
    const values = new Map(rows.map((row) => [row.date, Number(row.value)]));
    return days.map((day) => values.get(day.key) ?? 0);
  };

  return {
    views: activity.views,
    applications: activity.applications,
    statusCounts: toStatusCounts(activity.statusRows),
    trend: {
      labels: days.map((day) => day.label),
      applications: byDay(activity.applicationDays),
      views: byDay(activity.viewDays),
    },
    choices: choiceFields.map((field) => ({
      fieldId: field.id,
      label: field.label,
      type: field.type as FormChoiceFieldType,
      answered:
        answered.find((row) => row.field_id === field.id)?.answered ?? 0,
      options: visibleFieldOptions(field).map((option) => ({
        id: option.id,
        label: option.label,
        count:
          picks.find(
            (row) => row.field_id === field.id && row.option_id === option.id
          )?.picks ?? 0,
      })),
    })),
    grids: toGridStats(record.fields, answered, gridPicks),
  };
}

const INTERVIEW_LENGTH_MS = 60 * 60 * 1000;

/** Puts the applicant's interview on their Google Calendar; a reschedule updates it. */
export async function addInterviewToGoogleCalendar(
  h3Event: H3Event,
  found: { application: ApplicationRecord; opportunity: OpportunityRecord },
  organization: Organization
): Promise<AddToGoogleCalendarResult> {
  const { application, opportunity } = found;
  if (application.status !== 'interview' || !application.interviewAt) {
    throw conflict(
      'Your interview has no time yet. The organizer will let you know.',
      'interview_not_scheduled'
    );
  }
  const accessToken = await getGoogleCalendarAccessToken(
    h3Event,
    application.userId
  );
  if (!accessToken) {
    enrichLog(h3Event, { google_calendar: { result: 'consent_required' } });
    return { status: 'consent_required' };
  }

  const pageUrl = opportunityAbsoluteUrl(organization.slug, opportunity.id);
  const where =
    application.interviewMeetingUrl ?? application.interviewAddress ?? null;
  const lines = [
    `Interview for <b>${escapeHtml(opportunity.title)}</b> with ${escapeHtml(organization.name)}.`,
    application.interviewMeetingUrl &&
      `Join: <a href="${escapeHtml(application.interviewMeetingUrl)}">${escapeHtml(application.interviewMeetingUrl)}</a>`,
    application.interviewAddress &&
      `📍 ${escapeHtml(application.interviewAddress)}`,
    application.interviewMapUrl &&
      `<a href="${escapeHtml(application.interviewMapUrl)}">Get directions</a>`,
    `<a href="${pageUrl}">View your application on LA PERSONA</a>`,
  ];
  try {
    const { result, htmlLink } = await upsertGoogleCalendarEntry(
      accessToken,
      `interview:${application.id}`,
      {
        summary: `Interview: ${opportunity.title}`,
        description: lines.filter(Boolean).join('<br><br>'),
        location: where,
        start: { dateTime: application.interviewAt.toISOString() },
        end: {
          dateTime: new Date(
            application.interviewAt.getTime() + INTERVIEW_LENGTH_MS
          ).toISOString(),
        },
        source: { title: 'LA PERSONA', url: pageUrl },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 24 * 60 },
            { method: 'popup', minutes: 60 },
          ],
        },
        status: 'confirmed',
      }
    );
    enrichLog(h3Event, { google_calendar: { result } });
    return { status: result, htmlLink: htmlLink ?? null };
  } catch (error) {
    if (error instanceof GoogleCalendarConsentRequiredError) {
      enrichLog(h3Event, { google_calendar: { result: 'consent_required' } });
      return { status: 'consent_required' };
    }
    enrichLog(h3Event, {
      google_calendar: {
        result: 'google_error',
        ...(error instanceof GoogleCalendarApiError && {
          google_status: error.status,
          google_reason: error.reason,
        }),
      },
    });
    throw upstreamFailed(
      'Could not add the interview to Google Calendar.',
      'google_calendar_failed'
    );
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
