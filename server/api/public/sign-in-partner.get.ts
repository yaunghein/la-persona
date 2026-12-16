import { findSignInPartner } from '~~/server/features/auth/sign-in-partner.service';
import {
  SignInPartnerQuery,
  type SignInPartner,
} from '~~/shared/contracts/auth';

/** Branding for the sign-in screen: the community or company `path` belongs to. */
export default defineEventHandler(async (event): Promise<SignInPartner> => {
  const { path } = await parseRequestQuery(event, SignInPartnerQuery);
  const partner = await findSignInPartner(path);
  if (!partner) throw notFound('Sign-in partner');
  return { name: partner.name, logoUrl: partner.logo };
});
