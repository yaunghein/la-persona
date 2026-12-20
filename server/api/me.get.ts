import { describeOwnAccount } from '~~/server/features/auth/user-admin.service';
import type { OwnAccount } from '~~/shared/contracts/account';

export default defineEventHandler((event): Promise<OwnAccount> => {
  const { user } = requirePrincipal(event);
  return describeOwnAccount(user);
});
