import { format, parseISO } from 'date-fns';
import {
  firstName,
  formatEventDateTime,
} from '~~/server/features/event/event-email-content';
import { opportunityEmailOptOutUrls } from '~~/server/features/opportunity/opportunity-email-opt-out.service';
import { organizationSender, personSender } from '~~/server/lib/email-sender';
import { sendBatchEmails, sendEmail } from '~~/server/lib/mailer';
import {
  emailErrorLabel,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import {
  INTERVIEW_FORMAT_LABELS,
  type ApplicationStatus,
  type InterviewFormat,
} from '~~/shared/contracts/opportunity';
import { emailBrand } from '~~/shared/utils/email-brand';
import { opportunityAbsoluteUrl } from '~~/shared/utils/routes';
import { timeZoneName } from '~~/shared/utils/time-zone';

type EmailContent = {
  subject: string;
  heading: string;
  bodyText: string;
  details?: { label: string; value: string }[];
  note?: string | null;
  buttonLabel: string;
  /** Defaults to the opportunity page. */
  buttonUrl?: string;
  /** Defaults to the community; the organizer's heads-up comes from the applicant. */
  fromName?: string;
  reason: string;
};

type OpportunityContext = {
  id: string;
  title: string;
  companyName: string | null;
  organization: {
    id: string;
    name: string;
    slug: string;
    logo: string | null;
    brandColor: string | null;
    timeZone: string;
  };
};

// Opportunities only exist in communities (see authorizeOpportunityAccess).
const community = (context: OpportunityContext) => ({
  ...context.organization,
  type: 'community' as const,
});

const applicantReason = (context: OpportunityContext) =>
  `You received this because you applied for ${context.title}.`;

const at = (context: OpportunityContext) =>
  context.companyName
    ? `${context.title} at ${context.companyName}`
    : context.title;

async function sendOne(
  template: string,
  recipient: { email: string; name: string | null },
  context: OpportunityContext,
  content: EmailContent
): Promise<EmailSendResult> {
  const to = [recipient.email];
  try {
    const html = await renderEmailComponent('OpportunityUpdate', {
      preview: content.subject,
      heading: content.heading,
      recipientName: firstName(null, recipient.name),
      bodyText: content.bodyText,
      details: content.details ?? [],
      note: content.note ?? null,
      buttonLabel: content.buttonLabel,
      buttonUrl:
        content.buttonUrl ??
        opportunityAbsoluteUrl(context.organization.slug, context.id),
      brand: emailBrand(community(context)),
      reason: content.reason,
    });
    await sendEmail({
      to,
      fromName: content.fromName ?? organizationSender(community(context)),
      subject: content.subject,
      html,
    });
    return { ok: true, template, to };
  } catch (error) {
    return { ok: false, template, to, error: emailErrorLabel(error) };
  }
}

export function sendApplicationReceived(
  applicant: { email: string; name: string | null },
  context: OpportunityContext
) {
  return sendOne('opportunity_application_received', applicant, context, {
    subject: `Application received: ${context.title}`,
    heading: 'Application received',
    bodyText: `Thank you for applying for ${at(context)}! ${context.organization.name} has your application. You can follow every step in My Applications, and we'll email you as things move.`,
    buttonLabel: 'View Your Application',
    reason: applicantReason(context),
  });
}

export function sendNewApplicationToOrganizer(
  organizer: { email: string; name: string | null },
  applicantName: string,
  applicationId: string,
  context: OpportunityContext
) {
  return sendOne('opportunity_application_new', organizer, context, {
    subject: `New application: ${context.title}`,
    heading: 'New application',
    bodyText: `${applicantName} just applied for ${at(context)}. Their community card and answers are waiting for you in Applications.`,
    buttonLabel: 'Review Application',
    buttonUrl: `${opportunityAbsoluteUrl(context.organization.slug, context.id)}?tab=applications&application=${applicationId}`,
    fromName: personSender(applicantName),
    reason: `You received this because you posted ${context.title} in ${context.organization.name}.`,
  });
}

type InterviewEmailDetails = {
  format: InterviewFormat;
  at: Date | null;
  meetingUrl: string | null;
  address: string | null;
  mapUrl: string | null;
  contact: { name: string; email: string; phone: string | null } | null;
};

function interviewRows(interview: InterviewEmailDetails, timeZone: string) {
  const rows = [
    { label: 'Format', value: INTERVIEW_FORMAT_LABELS[interview.format] },
    {
      label: 'When',
      // Named, because the applicant's own clock may differ from the community's.
      value: interview.at
        ? `${formatEventDateTime(interview.at, timeZone)} (${timeZoneName(timeZone, interview.at)})`
        : 'To be arranged. The organizer will contact you.',
    },
  ];
  if (interview.meetingUrl) {
    rows.push({ label: 'Meeting link', value: interview.meetingUrl });
  }
  if (interview.address)
    rows.push({ label: 'Address', value: interview.address });
  if (interview.mapUrl) rows.push({ label: 'Map', value: interview.mapUrl });
  if (interview.contact) {
    rows.push({
      label: 'Point of contact',
      value: [
        interview.contact.name,
        interview.contact.phone,
        interview.contact.email,
      ]
        .filter(Boolean)
        .join('\n'),
    });
  }
  return rows;
}

const STATUS_EMAILS: Record<
  Exclude<ApplicationStatus, 'applied' | 'interview'>,
  (context: OpportunityContext) => Omit<EmailContent, 'note' | 'reason'>
> = {
  in_review: (context) => ({
    subject: `Application in review: ${context.title}`,
    heading: 'Application in review',
    bodyText: `Good news: ${context.organization.name} has started reviewing your application for ${at(context)}. Fingers crossed!`,
    buttonLabel: 'View Your Application',
  }),
  shortlisted: (context) => ({
    subject: `Application shortlisted: ${context.title}`,
    heading: 'Application shortlisted',
    bodyText: `Great news! ${context.organization.name} shortlisted you for ${at(context)}. The organizer may reach out about an interview soon.`,
    buttonLabel: 'View Your Application',
  }),
  selected: (context) => ({
    subject: `You've been selected for ${context.title}`,
    heading: 'You have been selected',
    bodyText: `You did it! ${context.organization.name} selected you for ${at(context)}. The organizer will be in touch about next steps. We're so happy for you.`,
    buttonLabel: 'View Your Application',
  }),
  not_selected: (context) => ({
    subject: `An update on your application for ${context.title}`,
    heading: 'Application update',
    bodyText: `Thank you for applying for ${at(context)}. ${context.organization.name} decided to move forward with other applicants this time. Please don't be discouraged: new opportunities are shared often, and your next one could be just around the corner.`,
    buttonLabel: 'Explore Opportunities',
  }),
};

export function sendApplicationStatusUpdate(
  applicant: { email: string; name: string | null },
  context: OpportunityContext,
  update: {
    status: Exclude<ApplicationStatus, 'applied'>;
    note: string | null;
    interview: InterviewEmailDetails | null;
    isInterviewUpdate: boolean;
  }
) {
  if (update.status === 'interview' && update.interview) {
    return sendOne('opportunity_interview', applicant, context, {
      subject: update.isInterviewUpdate
        ? `Interview details updated: ${context.title}`
        : `Interview invitation: ${context.title}`,
      heading: update.isInterviewUpdate
        ? 'Interview details updated'
        : 'Interview invitation',
      bodyText: update.isInterviewUpdate
        ? `${context.organization.name} updated your interview for ${at(context)}. Here are the latest details.`
        : `Exciting news! ${context.organization.name} invited you to interview for ${at(context)}. Here's everything you need. We're rooting for you.`,
      details: interviewRows(update.interview, context.organization.timeZone),
      note: update.note,
      buttonLabel: 'View Your Application',
      reason: applicantReason(context),
    });
  }
  if (update.status === 'interview') return null;
  return sendOne(`opportunity_status_${update.status}`, applicant, context, {
    ...STATUS_EMAILS[update.status](context),
    note: update.note,
    reason: applicantReason(context),
  });
}

/** One email per member; a reminder goes only to members who haven't applied. */
export async function sendOpportunityAnnouncement(
  recipients: { userId: string; email: string; name: string | null }[],
  context: OpportunityContext,
  options: { isReminder: boolean; deadline: string | null }
): Promise<EmailSendResult[]> {
  const template = options.isReminder
    ? 'opportunity_reminder'
    : 'opportunity_announcement';
  const subject = options.isReminder
    ? `Reminder: ${at(context)} is still open`
    : `New opportunity: ${at(context)}`;
  const deadline = options.deadline
    ? format(parseISO(options.deadline), 'd MMMM yyyy')
    : null;
  try {
    const emails = await Promise.all(
      recipients.map(async ({ userId, ...recipient }) => {
        const unsubscribe = opportunityEmailOptOutUrls(
          userId,
          context.organization.id
        );
        return {
          to: recipient.email,
          fromName: organizationSender(community(context)),
          subject,
          unsubscribeUrl: unsubscribe.oneClickUrl,
          html: await renderEmailComponent('OpportunityUpdate', {
            preview: subject,
            brand: emailBrand(community(context)),
            reason: `You received this because you're a member of ${context.organization.name}.`,
            unsubscribeUrl: unsubscribe.pageUrl,
            heading: options.isReminder
              ? 'Opportunity still open'
              : 'New opportunity',
            recipientName: firstName(null, recipient.name),
            bodyText: options.isReminder
              ? `Just a friendly reminder: ${at(context)} from ${context.organization.name} is still open, and there's still time to apply.`
              : `${context.organization.name} just shared an opportunity you might love: ${at(context)}. Take a look and grab it before it closes.`,
            details: deadline ? [{ label: 'Apply by', value: deadline }] : [],
            note: null,
            buttonLabel: 'See the Opportunity',
            buttonUrl: opportunityAbsoluteUrl(
              context.organization.slug,
              context.id
            ),
          }),
        };
      })
    );
    const chunks = await sendBatchEmails(emails);
    return chunks.map((chunk) =>
      chunk.error
        ? {
            ok: false,
            template,
            to: chunk.to,
            error: emailErrorLabel(chunk.error),
          }
        : { ok: true, template, to: chunk.to }
    );
  } catch (error) {
    return [
      {
        ok: false,
        template,
        to: recipients.map((recipient) => recipient.email),
        error: emailErrorLabel(error),
      },
    ];
  }
}

/** The usual "Application update" email to each applicant declined in bulk. */
export async function sendBulkDecline(
  recipients: { email: string; name: string | null }[],
  context: OpportunityContext,
  note: string | null
): Promise<EmailSendResult[]> {
  const template = 'opportunity_status_not_selected';
  const content = STATUS_EMAILS.not_selected(context);
  try {
    const emails = await Promise.all(
      recipients.map(async (recipient) => ({
        to: recipient.email,
        fromName: organizationSender(community(context)),
        subject: content.subject,
        html: await renderEmailComponent('OpportunityUpdate', {
          preview: content.subject,
          brand: emailBrand(community(context)),
          reason: applicantReason(context),
          heading: content.heading,
          recipientName: firstName(null, recipient.name),
          bodyText: content.bodyText,
          details: [],
          note,
          buttonLabel: content.buttonLabel,
          buttonUrl: opportunityAbsoluteUrl(
            context.organization.slug,
            context.id
          ),
        }),
      }))
    );
    const chunks = await sendBatchEmails(emails);
    return chunks.map((chunk) =>
      chunk.error
        ? {
            ok: false,
            template,
            to: chunk.to,
            error: emailErrorLabel(chunk.error),
          }
        : { ok: true, template, to: chunk.to }
    );
  } catch (error) {
    return [
      {
        ok: false,
        template,
        to: recipients.map((recipient) => recipient.email),
        error: emailErrorLabel(error),
      },
    ];
  }
}
