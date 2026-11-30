import { asc, eq, sql } from 'drizzle-orm';
import { db } from '~~/server/db';
import { faq, faqSection } from '~~/server/db/schema';
import type { Transaction } from '~~/server/features/billing/billing.repository';
import type { FaqSection } from '~~/shared/contracts/marketing';

export async function listFaqSections(): Promise<FaqSection[]> {
  const rows = await db
    .select({
      sectionId: faqSection.id,
      title: faqSection.title,
      faqId: faq.id,
      question: faq.question,
      answer: faq.answer,
    })
    .from(faqSection)
    .leftJoin(faq, eq(faq.sectionId, faqSection.id))
    .orderBy(asc(faqSection.position), asc(faq.position));

  const sections = new Map<string, FaqSection>();
  for (const row of rows) {
    let section = sections.get(row.sectionId);
    if (!section) {
      section = { id: row.sectionId, title: row.title, items: [] };
      sections.set(row.sectionId, section);
    }
    if (row.faqId) {
      section.items.push({
        id: row.faqId,
        question: row.question!,
        answer: row.answer!,
      });
    }
  }
  return [...sections.values()];
}

/** Rewrites positions as 0..n-1 in the given order, with `movedId` placed at `position`. */
async function writeOrder(
  tx: Transaction,
  table: typeof faq | typeof faqSection,
  siblingIds: string[],
  moved?: { id: string; position: number }
) {
  const ids = siblingIds.filter((id) => id !== moved?.id);
  if (moved) {
    ids.splice(Math.min(moved.position, ids.length), 0, moved.id);
  }
  for (const [position, id] of ids.entries()) {
    await tx.update(table).set({ position }).where(eq(table.id, id));
  }
}

async function listSectionIds(tx: Transaction) {
  const rows = await tx
    .select({ id: faqSection.id })
    .from(faqSection)
    .orderBy(asc(faqSection.position));
  return rows.map((row) => row.id);
}

async function listFaqIds(tx: Transaction, sectionId: string) {
  const rows = await tx
    .select({ id: faq.id })
    .from(faq)
    .where(eq(faq.sectionId, sectionId))
    .orderBy(asc(faq.position));
  return rows.map((row) => row.id);
}

export async function insertFaqSection(values: { title: string }) {
  const [row] = await db
    .insert(faqSection)
    .values({
      title: values.title,
      position: sql`(select coalesce(max(${faqSection.position}) + 1, 0) from ${faqSection})`,
    })
    .returning({ id: faqSection.id, title: faqSection.title });
  if (!row) throw new Error('FAQ section insert returned no row.');
  return row;
}

export function updateFaqSection(
  sectionId: string,
  values: { title?: string; position?: number }
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(faqSection)
      .set({ title: values.title, updatedAt: new Date() })
      .where(eq(faqSection.id, sectionId))
      .returning({ id: faqSection.id, title: faqSection.title });
    if (!row) return null;
    if (values.position !== undefined) {
      await writeOrder(tx, faqSection, await listSectionIds(tx), {
        id: sectionId,
        position: values.position,
      });
    }
    return row;
  });
}

export function deleteFaqSection(sectionId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .delete(faqSection)
      .where(eq(faqSection.id, sectionId))
      .returning({ id: faqSection.id, title: faqSection.title });
    if (!row) return null;
    await writeOrder(tx, faqSection, await listSectionIds(tx));
    return row;
  });
}

export async function existsFaqSection(sectionId: string) {
  const [row] = await db
    .select({ id: faqSection.id })
    .from(faqSection)
    .where(eq(faqSection.id, sectionId))
    .limit(1);
  return !!row;
}

export async function insertFaq(values: {
  sectionId: string;
  question: string;
  answer: string;
}) {
  const [row] = await db
    .insert(faq)
    .values({
      ...values,
      position: sql`(select coalesce(max(${faq.position}) + 1, 0) from ${faq} where ${faq.sectionId} = ${values.sectionId})`,
    })
    .returning({
      id: faq.id,
      sectionId: faq.sectionId,
      question: faq.question,
    });
  if (!row) throw new Error('FAQ insert returned no row.');
  return row;
}

/** Moving to another section (or a new position) renumbers both sections. */
export function updateFaq(
  faqId: string,
  values: {
    question?: string;
    answer?: string;
    sectionId?: string;
    position?: number;
  }
) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ sectionId: faq.sectionId })
      .from(faq)
      .where(eq(faq.id, faqId))
      .limit(1);
    if (!current) return null;

    const sectionId = values.sectionId ?? current.sectionId;
    const isMoving = sectionId !== current.sectionId;
    const [row] = await tx
      .update(faq)
      .set({
        question: values.question,
        answer: values.answer,
        sectionId,
        updatedAt: new Date(),
      })
      .where(eq(faq.id, faqId))
      .returning({
        id: faq.id,
        sectionId: faq.sectionId,
        question: faq.question,
      });

    if (isMoving || values.position !== undefined) {
      const siblingIds = await listFaqIds(tx, sectionId);
      await writeOrder(tx, faq, siblingIds, {
        id: faqId,
        position: values.position ?? siblingIds.length,
      });
    }
    if (isMoving) {
      await writeOrder(tx, faq, await listFaqIds(tx, current.sectionId));
    }
    return row ?? null;
  });
}

export function deleteFaq(faqId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.delete(faq).where(eq(faq.id, faqId)).returning({
      id: faq.id,
      sectionId: faq.sectionId,
      question: faq.question,
    });
    if (!row) return null;
    await writeOrder(tx, faq, await listFaqIds(tx, row.sectionId));
    return row;
  });
}
