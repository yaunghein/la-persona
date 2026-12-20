import { authorizeContactAccess } from '~~/server/features/contact/contact.policy';
import { deleteContact } from '~~/server/features/contact/contact.repository';
import { ContactRouteParams } from '~~/shared/contracts/contact';

export default defineEventHandler(async (event) => {
  const { contactId } = await parseRouteParams(event, ContactRouteParams);
  const { contact } = await authorizeContactAccess(
    event,
    contactId,
    'contactExchange:delete'
  );
  await deleteContact(contactId);
  await recordAudit(event, {
    organizationId: contact.cardOrganizationId,
    action: 'contact.deleted',
    target: { type: 'contact', id: contactId },
  });
  return respondNoContent(event);
});
