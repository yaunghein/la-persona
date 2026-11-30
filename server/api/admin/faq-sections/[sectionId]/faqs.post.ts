import { addFaq } from '~~/server/features/marketing/faq.service';
import {
  CreateFaqRequest,
  FaqSectionRouteParams,
} from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'faq:create');
  const { sectionId } = await parseRouteParams(event, FaqSectionRouteParams);
  const request = await parseRequestBody(event, CreateFaqRequest);
  const created = await addFaq(sectionId, request);
  enrichLog(event, {
    faq: { id: created.id, section_id: sectionId, question: created.question },
  });
  return respondCreated(event, `/api/admin/faqs/${created.id}`, created);
});
