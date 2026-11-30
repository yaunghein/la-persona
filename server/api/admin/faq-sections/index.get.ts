import { listFaqSections } from '~~/server/features/marketing/faq.repository';
import type { Collection } from '~~/shared/contracts/collection';
import type { FaqSection } from '~~/shared/contracts/marketing';

export default defineEventHandler(
  async (event): Promise<Collection<FaqSection>> => {
    authorizePlatformAccess(event, 'faq:read');
    return { items: await listFaqSections() };
  }
);
