import { z } from 'zod';
import { PaginationQuery } from '~~/shared/contracts/collection';

export const AUDIT_ACTIONS = [
  'contacts.exported',
  'members.exported',
  'form_responses.exported',
  'applications.exported',
  'attendees.exported',
  'member.role_changed',
  'member.removed',
  'invitation.sent',
  'invitation.accepted',
  'invitation.canceled',
  'card.created',
  'card.updated',
  'card.deleted',
  'event.deleted',
  'form.deleted',
  'form_response.deleted',
  'opportunity.deleted',
  'contact.deleted',
  'department.deleted',
  'settings.updated',
  'branding.updated',
  'payment.recorded',
] as const;

export const AuditAction = z.enum(AUDIT_ACTIONS);

export type AuditAction = z.infer<typeof AuditAction>;

export const ListAuditEventsQuery = PaginationQuery.extend({
  action: AuditAction.optional(),
});

export type ListAuditEventsQuery = z.output<typeof ListAuditEventsQuery>;

/** One action on an organization's data, as its admins see it. */
export type AuditEventSummary = {
  id: string;
  action: AuditAction;
  actorEmail: string;
  /** LA PERSONA staff acting through the back office. */
  isPlatformStaff: boolean;
  targetType: string | null;
  targetLabel: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};
