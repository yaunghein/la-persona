import {
  existsFaqSection,
  insertFaq,
  updateFaq,
} from '~~/server/features/marketing/faq.repository';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import type {
  CreateFaqRequest,
  UpdateFaqRequest,
} from '~~/shared/contracts/marketing';

function sanitizeAnswer(answer: string) {
  const html = sanitizeRichText(answer);
  if (!html) throw badRequest('Answer is required.', 'validation_failed');
  return html;
}

export async function addFaq(sectionId: string, request: CreateFaqRequest) {
  if (!(await existsFaqSection(sectionId))) throw notFound('FAQ section');
  return insertFaq({
    sectionId,
    question: request.question,
    answer: sanitizeAnswer(request.answer),
  });
}

export async function reviseFaq(faqId: string, request: UpdateFaqRequest) {
  if (request.sectionId && !(await existsFaqSection(request.sectionId))) {
    throw notFound('FAQ section');
  }
  const updated = await updateFaq(faqId, {
    question: request.question,
    sectionId: request.sectionId,
    position: request.position,
    answer:
      request.answer === undefined ? undefined : sanitizeAnswer(request.answer),
  });
  if (!updated) throw notFound('FAQ');
  return updated;
}
