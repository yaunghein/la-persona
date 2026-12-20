import { createAccessControl, type Role } from 'better-auth/plugins/access';

export const organizationPermissionStatements = {
  organization: ['read', 'update', 'delete'],
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  event: ['create', 'read', 'update', 'delete'],
  card: ['create', 'read', 'readAll', 'update', 'delete'],
  contactExchange: ['create', 'read', 'readAll', 'update', 'delete'],
  cardRequest: ['create', 'update'],
  media: ['upload'],
  checkIn: ['read', 'create'],
  insight: ['read'],
  billing: ['read'],
  department: ['read', 'create', 'update', 'delete'],
  // `update` also covers attaching labels to a registration.
  attendeeLabel: ['read', 'create', 'update', 'delete'],
  // Lead capture forms; organizers and company admins only.
  form: ['create', 'read', 'update', 'delete'],
  opportunity: ['create', 'read', 'update', 'delete'],
  // `create` is applying; `read`/`update` are reviewing everyone's applications.
  opportunityApplication: ['create', 'read', 'update'],
  // The organization's audit log.
  audit: ['read'],
} as const;

export const organizationAccessControl = createAccessControl(
  organizationPermissionStatements
);

export const organizationMemberRole = organizationAccessControl.newRole({
  organization: ['read'],
  event: ['read'],
  card: ['read', 'update'],
  media: ['upload'],
  opportunity: ['read'],
  opportunityApplication: ['create'],
});

// Same permissions as member for now; participants joined on their own (event, join link, public page).
export const organizationParticipantRole = organizationAccessControl.newRole({
  organization: ['read'],
  event: ['read'],
  card: ['read', 'update'],
  media: ['upload'],
  opportunity: ['read'],
  opportunityApplication: ['create'],
});

export const organizationVolunteerRole = organizationAccessControl.newRole({
  organization: ['read'],
  event: ['read'],
  card: ['read', 'update'],
  media: ['upload'],
  checkIn: ['read', 'create'],
  attendeeLabel: ['read'],
  opportunity: ['read'],
  opportunityApplication: ['create'],
});

export const organizationAdminRole = organizationAccessControl.newRole({
  audit: ['read'],
  insight: ['read'],
  billing: ['read'],
  department: ['read', 'create', 'update', 'delete'],
  organization: ['read', 'update', 'delete'],
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  event: ['create', 'read', 'update', 'delete'],
  card: ['create', 'read', 'readAll', 'update', 'delete'],
  contactExchange: ['create', 'read', 'readAll', 'update', 'delete'],
  cardRequest: ['create', 'update'],
  media: ['upload'],
  checkIn: ['read', 'create'],
  attendeeLabel: ['read', 'create', 'update', 'delete'],
  form: ['create', 'read', 'update', 'delete'],
  opportunity: ['create', 'read', 'update', 'delete'],
  opportunityApplication: ['create', 'read', 'update'],
});

export const organizationRoles = {
  admin: organizationAdminRole,
  member: organizationMemberRole,
  participant: organizationParticipantRole,
  volunteer: organizationVolunteerRole,
};

type OrganizationPermissionStatements = typeof organizationPermissionStatements;

/** A single org-scoped permission, written `resource:action` (e.g. `event:update`). */
export type OrganizationPermissionKey = {
  [Resource in keyof OrganizationPermissionStatements]: `${Resource}:${OrganizationPermissionStatements[Resource][number]}`;
}[keyof OrganizationPermissionStatements];

export function isOrganizationRole(
  role: string | null | undefined
): role is OrganizationMemberRole {
  return !!role && role in organizationRoles;
}

/**
 * Checks a member role against a permission in memory, using the same access
 * control definition better-auth enforces. Better-auth stores multiple roles
 * comma-separated; any granting role is enough.
 */
export function roleHasPermission(
  role: string | null | undefined,
  permission: OrganizationPermissionKey
): boolean {
  const [resource, action] = permission.split(':') as [
    keyof OrganizationPermissionStatements,
    string,
  ];
  return String(role ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(isOrganizationRole)
    .some(
      (memberRole) =>
        (organizationRoles[memberRole] as Role).authorize({
          [resource]: [action],
        }).success
    );
}

export type OrganizationMemberRole =
  | 'admin'
  | 'member'
  | 'participant'
  | 'volunteer';

export const COMMUNITY_INVITE_ROLES = ['member', 'volunteer'] as const;

export type CommunityInviteRole = (typeof COMMUNITY_INVITE_ROLES)[number];

/** Roles an organizer can switch a community person between (never Organizer). */
export const COMMUNITY_ASSIGNABLE_ROLES = [
  'participant',
  'member',
  'volunteer',
] as const;

export type CommunityAssignableRole =
  (typeof COMMUNITY_ASSIGNABLE_ROLES)[number];

export function isOrganizationManagerRole(
  role: string | null | undefined
): boolean {
  return role === 'admin';
}

export function isCommunityMemberOnly(params: {
  type?: string | null;
  role?: string | null;
}) {
  return (
    params.type === 'community' &&
    (params.role === 'member' || params.role === 'participant')
  );
}

export function isCommunityVolunteer(params: {
  type?: string | null;
  role?: string | null;
}) {
  return params.type === 'community' && params.role === 'volunteer';
}

export function canRunCheckIn(role: string | null | undefined): boolean {
  return isOrganizationManagerRole(role) || role === 'volunteer';
}

export function formatCommunityRole(role: string | null | undefined): string {
  if (!role) return 'Member';
  // Stored as `admin`; communities call this role Organizer.
  if (role === 'admin') return 'Organizer';
  return role.charAt(0).toUpperCase() + role.slice(1);
}
