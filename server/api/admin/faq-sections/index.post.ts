import { insertFaqSection } from '~~/server/features/marketing/faq.repository';
import { CreateFaqSectionRequest } from '~~/shared/contracts/marketing';

export default defineEventHandler(async (event) => {
  authorizePlatformAccess(event, 'faq:create');
  const request = await parseRequestBody(event, CreateFaqSectionRequest);
  const created = await insertFaqSection({ title: request.title });
  enrichLog(event, { faq_section: { id: created.id, title: created.title } });
  return respondCreated(
    event,
    `/api/admin/faq-sections/${created.id}`,
    created
  );
});
