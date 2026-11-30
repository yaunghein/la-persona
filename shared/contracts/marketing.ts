import { z } from 'zod';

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
