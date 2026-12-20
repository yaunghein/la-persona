import type { H3Event } from 'h3';
import { env } from '~~/env';
import { auth } from '~~/server/auth';
import {
  findUser,
  findUserFootprint,
  listUsers,
  updateUserName,
} from '~~/server/features/auth/user-admin.repository';
import { deletePersonalOrganizationsForUser } from '~~/server/features/auth/account.service';
import {
  countOwners,
  removeCommunityCardsOfUser,
} from '~~/server/features/organization/community.repository';
import { vacateCompanyCards } from '~~/server/features/organization/company.service';
import type {
  AccountDeletionBlocker,
  AdminUserDetail,
  AdminUserSummary,
  CreateUserRequest,
  OwnAccount,
  UpdateUserRequest,
} from '~~/shared/contracts/account';
import type { Collection } from '~~/shared/contracts/collection';
import {
  ORGANIZATION_TYPES,
  type OrganizationType,
} from '~~/shared/utils/constants';

export async function listAccounts(): Promise<Collection<AdminUserSummary>> {
  const rows = await listUsers();
  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      banned: Boolean(row.banned),
      createdAt: row.createdAt.toISOString(),
      label: row.name ? `${row.name} (${row.email})` : row.email,
      ...(row.image ? { avatar: { src: row.image } } : {}),
    })),
  };
}

export async function describeAccount(
  userId: string
): Promise<AdminUserDetail> {
  const account = await findUser(userId);
  if (!account) throw notFound('User');
  const footprint = await findUserFootprint(userId);
  const memberships = footprint.memberships.map((row) => ({
    ...row,
    organizationType: row.organizationType as OrganizationType | null,
  }));
  return {
    ...account,
    label: account.name ? `${account.name} (${account.email})` : account.email,
    banned: Boolean(account.banned),
    createdAt: account.createdAt.toISOString(),
    memberships,
    cards: footprint.cards,
    deletion: {
      personalOrganizations: footprint.personalOrganizations
        .filter((org) => org.id !== env.PLACEHOLDER_ORGANIZATION_ID)
        .map((org) => ({ ...org, cardCount: Number(org.cardCount) })),
      communityMemberships: memberships.filter(
        (row) => row.organizationType === ORGANIZATION_TYPES.COMMUNITY
      ),
    },
  };
}

function isDuplicateEmailError(error: unknown) {
  const body = (error as { body?: { message?: unknown } } | undefined)?.body;
  const message = String(
    body?.message ?? (error instanceof Error ? error.message : '')
  );
  return /already exists/i.test(message);
}

export async function createAccount(
  event: H3Event,
  request: CreateUserRequest
) {
  try {
    const created = await auth.api.createUser({
      body: request,
      headers: event.headers,
    });
    return {
      id: created.user.id,
      name: created.user.name,
      email: created.user.email,
      role: created.user.role ?? request.role,
    };
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      throw conflict('A user with that email already exists.', 'email_taken');
    }
    throw error;
  }
}

/**
 * Role and ban changes go through better-auth so a ban also revokes every
 * active session immediately. Admins cannot change their own role or ban.
 */
export async function updateAccount(
  event: H3Event,
  params: { userId: string; actorUserId: string; changes: UpdateUserRequest }
) {
  const { userId, actorUserId, changes } = params;
  if (
    userId === actorUserId &&
    (changes.role !== undefined || changes.banned !== undefined)
  ) {
    throw forbidden(
      'You cannot change your own role or ban state.',
      'self_change'
    );
  }

  const existing = await findUser(userId);
  if (!existing) throw notFound('User');

  const changed: string[] = [];
  if (changes.name !== undefined && changes.name !== existing.name) {
    await updateUserName(userId, changes.name);
    changed.push('name');
  }
  if (changes.role !== undefined && changes.role !== existing.role) {
    await auth.api.setRole({
      body: { userId, role: changes.role },
      headers: event.headers,
    });
    changed.push('role');
  }
  if (
    changes.banned !== undefined &&
    changes.banned !== Boolean(existing.banned)
  ) {
    if (changes.banned) {
      await auth.api.banUser({ body: { userId }, headers: event.headers });
    } else {
      await auth.api.unbanUser({ body: { userId }, headers: event.headers });
    }
    changed.push('banned');
  }

  return { account: existing, changed };
}

/** Throws when the account can't be deleted. Run it before anything irreversible. */
export async function assertAccountDeletable(userId: string) {
  const existing = await findUser(userId);
  if (!existing) throw notFound('User');

  const footprint = await findUserFootprint(userId);
  for (const row of footprint.memberships) {
    if (
      row.organizationType === ORGANIZATION_TYPES.COMPANY &&
      row.role === 'admin' &&
      (await countOwners(row.organizationId)) <= 1
    ) {
      throw conflict(
        `This user is the only admin of ${row.organizationName}. Add another admin there before deleting them.`,
        'last_company_admin'
      );
    }
  }
  return { existing, footprint };
}

/** Deletes personal workspaces and the account; community memberships end with it. */
export async function deleteAccount(params: {
  userId: string;
  actorUserId: string;
}) {
  const { existing, footprint } = await assertAccountDeletable(params.userId);
  const personal = await deletePersonalOrganizationsForUser(params.userId);
  // Company cards stay with the company; the holder's tenure ends here.
  await vacateCompanyCards({
    userId: params.userId,
    actorUserId: params.actorUserId,
  });
  // Their community cards would otherwise stay public with no holder.
  await removeCommunityCardsOfUser(params.userId);
  // Deletes sessions and sign-in accounts too, as better-auth's admin removeUser does.
  await (await auth.$context).internalAdapter.deleteUser(params.userId);

  return {
    account: existing,
    deletedOrganizationIds: personal.ids,
    orphanedFiles: personal.orphanedFiles,
    communityOrganizationIds: footprint.memberships
      .filter((row) => row.organizationType === ORGANIZATION_TYPES.COMMUNITY)
      .map((row) => row.organizationId),
  };
}

/** Why the user can't delete their own account, or null when they can. */
async function findOwnDeletionBlocker(user: {
  id: string;
  role?: string | null;
}): Promise<AccountDeletionBlocker | null> {
  if (user.role === 'admin') {
    return {
      code: 'platform_admin',
      message:
        "LA PERSONA admins can't delete their own account. Ask another admin to remove your admin role\u00a0first.",
    };
  }
  const { memberships } = await findUserFootprint(user.id);
  for (const row of memberships) {
    const isCommunity = row.organizationType === ORGANIZATION_TYPES.COMMUNITY;
    const isCompany = row.organizationType === ORGANIZATION_TYPES.COMPANY;
    if (!isCommunity && !isCompany) continue;
    if (row.role !== 'admin') continue;
    if ((await countOwners(row.organizationId)) > 1) continue;
    return {
      code: 'last_organization_admin',
      message: isCompany
        ? `You are the only admin of ${row.organizationName}. Make someone else an admin, or delete the company\u00a0first.`
        : `You are the only organizer of ${row.organizationName}. Delete the community first, or contact us to add another\u00a0organizer.`,
    };
  }
  return null;
}

export async function describeOwnAccount(user: {
  id: string;
  email: string;
  name: string;
  role?: string | null;
}): Promise<OwnAccount> {
  const [footprint, blocker] = await Promise.all([
    findUserFootprint(user.id),
    findOwnDeletionBlocker(user),
  ]);
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    deletion: {
      personalCardCount: footprint.personalOrganizations
        .filter((org) => org.id !== env.PLACEHOLDER_ORGANIZATION_ID)
        .reduce((total, org) => total + Number(org.cardCount), 0),
      organizations: footprint.memberships
        .filter(
          (row) =>
            row.organizationType === ORGANIZATION_TYPES.COMMUNITY ||
            row.organizationType === ORGANIZATION_TYPES.COMPANY
        )
        .map((row) => ({
          name: row.organizationName,
          type: row.organizationType as OrganizationType,
        })),
      blocker,
    },
  };
}

export async function deleteOwnAccount(user: {
  id: string;
  role?: string | null;
}) {
  const blocker = await findOwnDeletionBlocker(user);
  if (blocker) throw conflict(blocker.message, blocker.code);
  return deleteAccount({ userId: user.id, actorUserId: user.id });
}
