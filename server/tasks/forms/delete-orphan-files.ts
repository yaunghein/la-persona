import {
  listFormFileKeys,
  listFormIdsWithOrganization,
} from '~~/server/features/form/form.repository';
import { deleteObjects, listObjectsUnder } from '~~/server/lib/object-storage';
import { logger } from '~~/server/utils/logger';

// Long enough that nobody is still filling in the form that uploaded it.
const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes files visitors uploaded to a form but never submitted. Idempotent;
 * safe on every instance.
 */
export default defineTask({
  meta: {
    name: 'forms:delete-orphan-files',
    description: 'Delete form uploads that no submission points to',
  },
  async run() {
    const cutoff = Date.now() - ORPHAN_AGE_MS;
    let deleted = 0;
    for (const form of await listFormIdsWithOrganization()) {
      const objects = await listObjectsUnder(
        `organizations/${form.organizationId}/forms/${form.id}/`
      );
      const stale = objects.filter(
        (object) => object.lastModified.getTime() < cutoff
      );
      if (!stale.length) continue;

      const referenced = new Set(await listFormFileKeys(form.id));
      const orphans = stale
        .map((object) => object.key)
        .filter((key) => !referenced.has(key));
      await deleteObjects(orphans);
      deleted += orphans.length;
    }
    if (deleted > 0)
      logger.info({ task: 'forms:delete-orphan-files', deleted });
    return { result: { deleted } };
  },
});
