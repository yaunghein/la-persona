import { z } from 'zod';
import { invalidEmailBlastVariables } from '~~/shared/utils/email-blast';

/** Landing page "join the waitlist" form, forwarded to HubSpot. */
export const CreateLeadRequest = z.object({
  email: z.email().max(254),
  firstname: z.string().trim().min(1).max(80),
  lastname: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(40).optional(),
  customer_groups: z.string().trim().max(120).optional(),
  message: z.string().trim().max(2000).optional(),
});

export type CreateLeadRequest = z.infer<typeof CreateLeadRequest>;

export const FaqSectionRouteParams = z.object({
  sectionId: z.string().trim().min(1),
});

export const FaqRouteParams = z.object({
  faqId: z.string().trim().min(1),
});

const FaqPosition = z.number().int().min(0);

export const CreateFaqSectionRequest = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(80),
});

export type CreateFaqSectionRequest = z.infer<typeof CreateFaqSectionRequest>;

export const UpdateFaqSectionRequest = CreateFaqSectionRequest.partial().extend(
  {
    position: FaqPosition.optional(),
  }
);

export type UpdateFaqSectionRequest = z.infer<typeof UpdateFaqSectionRequest>;

export const CreateFaqRequest = z.object({
  question: z.string().trim().min(1, 'Question is required.').max(200),
  // Rich-text HTML; sanitized on the server.
  answer: z.string().trim().min(1, 'Answer is required.').max(10000),
});

export type CreateFaqRequest = z.infer<typeof CreateFaqRequest>;

export const UpdateFaqRequest = CreateFaqRequest.partial().extend({
  sectionId: z.string().trim().min(1).optional(),
  position: FaqPosition.optional(),
});

export type UpdateFaqRequest = z.infer<typeof UpdateFaqRequest>;

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export type FaqSection = {
  id: string;
  title: string;
  items: FaqItem[];
};

export const EMAIL_BLAST_AUDIENCES = [
  'users',
  'communities',
  'companies',
] as const;

export type EmailBlastAudience = (typeof EMAIL_BLAST_AUDIENCES)[number];

export const EMAIL_BLAST_AUDIENCE_LABELS: Record<EmailBlastAudience, string> = {
  users: 'Users',
  communities: 'Communities',
  companies: 'Companies',
};

export const EmailBlastAudienceRouteParams = z.object({
  audience: z.enum(EMAIL_BLAST_AUDIENCES),
});

export type EmailBlastAudienceRouteParams = z.infer<
  typeof EmailBlastAudienceRouteParams
>;

const emailBlastContent = {
  audience: z.enum(EMAIL_BLAST_AUDIENCES),
  subject: z.string().trim().min(1, 'Add a subject').max(200),
  body: z.string().trim().max(50_000),
};

function checkEmailBlastContent(
  value: { audience: EmailBlastAudience; subject: string; body: string },
  context: z.RefinementCtx
) {
  if (
    !value.body
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .trim()
  ) {
    context.addIssue({
      code: 'custom',
      path: ['body'],
      message: 'Write the email',
    });
  }
  for (const field of ['subject', 'body'] as const) {
    const invalid = invalidEmailBlastVariables(value[field], value.audience);
    if (invalid.length) {
      context.addIssue({
        code: 'custom',
        path: [field],
        message: `${invalid.map((key) => `{{${key}}}`).join(', ')} can't be used for ${EMAIL_BLAST_AUDIENCE_LABELS[value.audience].toLowerCase()}`,
      });
    }
  }
}

export const CreateEmailBlastRequest = z
  .object({
    ...emailBlastContent,
    excludedIds: z.array(z.string().min(1).max(64)).max(5000).default([]),
  })
  .superRefine(checkEmailBlastContent);

export type CreateEmailBlastRequest = z.input<typeof CreateEmailBlastRequest>;

export const CreateEmailBlastTestRequest = z
  .object(emailBlastContent)
  .superRefine(checkEmailBlastContent);

export type CreateEmailBlastTestRequest = z.infer<
  typeof CreateEmailBlastTestRequest
>;

export type EmailBlastCandidate = {
  id: string;
  label: string;
  description: string;
  avatar?: { src: string };
  recipientCount: number;
};

export type EmailBlastSummary = {
  id: string;
  audience: EmailBlastAudience;
  subject: string;
  sentBy: { id: string; name: string } | null;
  recipientCount: number;
  excludedCount: number;
  failedCount: number | null;
  createdAt: string;
  completedAt: string | null;
};

export type EmailBlastAccepted = { id: string; recipientCount: number };

export const AnnouncementOptOutRouteParams = z.object({
  token: z.string().min(1).max(512),
});

export type AnnouncementOptOut = { email: string; isOptedOut: boolean };
