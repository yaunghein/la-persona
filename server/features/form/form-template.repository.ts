import { and, desc, eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { formTemplate } from '~~/server/db/schema';
import type { FormField } from '~~/shared/contracts/form';

export type FormTemplateRecord = typeof formTemplate.$inferSelect;

export function listFormTemplates(organizationId: string) {
  return db
    .select()
    .from(formTemplate)
    .where(eq(formTemplate.organizationId, organizationId))
    .orderBy(desc(formTemplate.updatedAt));
}

export async function findFormTemplateById(templateId: string) {
  const [row] = await db
    .select()
    .from(formTemplate)
    .where(eq(formTemplate.id, templateId))
    .limit(1);
  return row ?? null;
}

export async function insertFormTemplate(values: {
  organizationId: string;
  name: string;
  fields: FormField[];
  createdByUserId: string;
}) {
  const [row] = await db.insert(formTemplate).values(values).returning();
  return row!;
}

export async function updateFormTemplate(
  templateId: string,
  values: { name?: string; fields?: FormField[] }
) {
  const [row] = await db
    .update(formTemplate)
    .set(values)
    .where(eq(formTemplate.id, templateId))
    .returning();
  return row!;
}

export async function deleteFormTemplate(
  templateId: string,
  organizationId: string
) {
  await db
    .delete(formTemplate)
    .where(
      and(
        eq(formTemplate.id, templateId),
        eq(formTemplate.organizationId, organizationId)
      )
    );
}
