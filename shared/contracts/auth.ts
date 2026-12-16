import { z } from 'zod';

export const SignInPartnerQuery = z.object({
  /** The page sign-in returns to (`redirectTo`). */
  path: z.string().trim().min(1).max(2048),
});
export type SignInPartnerQuery = z.infer<typeof SignInPartnerQuery>;

/** The community or company a sign-in leads into, shown on the co-branded screen. */
export type SignInPartner = {
  name: string;
  logoUrl: string | null;
};
