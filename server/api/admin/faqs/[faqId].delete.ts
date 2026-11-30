import { deleteFaq } from '~~/server/features/marketing/faq.repository';
import { FaqRouteParams } from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'faq:delete');
  const { faqId } = await parseRouteParams(event, FaqRouteParams);
  const deleted = await deleteFaq(faqId);
  if (!deleted) throw notFound('FAQ');
  enrichLog(event, {
    faq: {
      id: deleted.id,
      section_id: deleted.sectionId,
      question: deleted.question,
    },
  });
  return respondNoContent(event);
});
