import type { AuditAction } from '~~/shared/contracts/audit';

const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  'contacts.exported': 'Exported contacts',
  'members.exported': 'Exported people',
  'form_responses.exported': 'Exported form responses',
  'applications.exported': 'Exported applications',
  'attendees.exported': 'Exported attendees',
  'member.role_changed': 'Changed a role',
  'member.removed': 'Removed a person',
  'invitation.sent': 'Sent an invitation',
  'invitation.accepted': 'Accepted an invitation',
  'invitation.canceled': 'Canceled an invitation',
  'card.created': 'Created a card',
  'card.updated': 'Edited a card',
  'card.deleted': 'Deleted a card',
  'event.deleted': 'Deleted an event',
  'form.deleted': 'Deleted a form',
  'form_response.deleted': 'Deleted a form response',
  'opportunity.deleted': 'Deleted an opportunity',
  'contact.deleted': 'Deleted a contact',
  'department.deleted': 'Deleted a department',
  'settings.updated': 'Changed settings',
  'branding.updated': 'Changed branding',
  'payment.recorded': 'Recorded a payment',
};

export function auditActionLabel(action: AuditAction) {
  return AUDIT_ACTION_LABELS[action];
}
