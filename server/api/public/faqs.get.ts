import { listFaqSections } from '~~/server/features/marketing/faq.repository';
import type { Collection } from '~~/shared/contracts/collection';
import type { FaqSection } from '~~/shared/contracts/marketing';

/** Landing-page FAQs, grouped by section in display order. */
export default defineEventHandler(
  async (): Promise<Collection<FaqSection>> => ({
    items: await listFaqSections(),
  })
);
