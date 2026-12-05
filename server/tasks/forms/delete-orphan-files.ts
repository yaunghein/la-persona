import {
  listFormFileKeys,
  listFormIds,
} from '~~/server/features/form/form.repository';
import { deleteObjects, listObjectsUnder } from '~~/server/lib/object-storage';
import { logger } from '~~/server/utils/logger';

// Long enough that nobody is still filling in the form that uploaded it.
const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;
const FORM_FILE_KEY = /^organizations\/[^/]+\/forms\/([^/]+)\//;

/**
 * Deletes visitor files no submission points to: uploads never submitted, and
 * files left behind when deleting a form or organization failed halfway.
 * Idempotent; safe on every instance.
 */
export default defineTask({
  meta: {
    name: 'forms:delete-orphan-files',
    description: 'Delete form uploads that no submission points to',
  },
  async run() {
    const cutoff = Date.now() - ORPHAN_AGE_MS;
    const formIds = new Set(await listFormIds());

    const staleByForm = new Map<string, string[]>();
    for (const object of await listObjectsUnder('organizations/')) {
      const formId = FORM_FILE_KEY.exec(object.key)?.[1];
      if (!formId || object.lastModified.getTime() >= cutoff) continue;
      staleByForm.set(formId, [...(staleByForm.get(formId) ?? []), object.key]);
    }

    let deleted = 0;
    for (const [formId, keys] of staleByForm) {
      const referenced = formIds.has(formId)
        ? new Set(await listFormFileKeys(formId))
        : new Set<string>();
      const orphans = keys.filter((key) => !referenced.has(key));
      await deleteObjects(orphans);
      deleted += orphans.length;
    }
    if (deleted > 0)
      logger.info({ task: 'forms:delete-orphan-files', deleted });
    return { result: { deleted } };
  },
});
