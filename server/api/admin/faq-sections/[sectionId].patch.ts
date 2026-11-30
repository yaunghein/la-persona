import { updateFaqSection } from '~~/server/features/marketing/faq.repository';
import {
  FaqSectionRouteParams,
  UpdateFaqSectionRequest,
} from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'faq:update');
  const { sectionId } = await parseRouteParams(event, FaqSectionRouteParams);
  const request = await parseRequestBody(event, UpdateFaqSectionRequest);
  const updated = await updateFaqSection(sectionId, {
    title: request.title,
    position: request.position,
  });
  if (!updated) throw notFound('FAQ section');
  enrichLog(event, {
    faq_section: {
      id: updated.id,
      title: updated.title,
      position: request.position,
    },
  });
  return updated;
});
