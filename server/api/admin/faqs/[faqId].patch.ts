import { reviseFaq } from '~~/server/features/marketing/faq.service';
import {
  FaqRouteParams,
  UpdateFaqRequest,
} from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'faq:update');
  const { faqId } = await parseRouteParams(event, FaqRouteParams);
  const request = await parseRequestBody(event, UpdateFaqRequest);
  const updated = await reviseFaq(faqId, request);
  enrichLog(event, {
    faq: {
      id: updated.id,
      section_id: updated.sectionId,
      question: updated.question,
      position: request.position,
    },
  });
  return updated;
});
