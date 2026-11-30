import { deleteFaqSection } from '~~/server/features/marketing/faq.repository';
import { FaqSectionRouteParams } from '~~/shared/contracts/marketing';

/** Deletes the section and its FAQs. */
export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'faq:delete');
  const { sectionId } = await parseRouteParams(event, FaqSectionRouteParams);
  const deleted = await deleteFaqSection(sectionId);
  if (!deleted) throw notFound('FAQ section');
  enrichLog(event, { faq_section: { id: deleted.id, title: deleted.title } });
  return respondNoContent(event);
});
