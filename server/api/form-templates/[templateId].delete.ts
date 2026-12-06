import { authorizeFormTemplateAccess } from '~~/server/features/form/form.policy';
import { deleteFormTemplate } from '~~/server/features/form/form-template.repository';
import { FormTemplateRouteParams } from '~~/shared/contracts/form';

/** Forms and opportunities made from it keep their own copy of the questions. */
export default defineEventHandler(async (event) => {
  const { templateId } = await parseRouteParams(event, FormTemplateRouteParams);
  const { template } = await authorizeFormTemplateAccess(
    event,
    templateId,
    'form:delete'
  );
  await deleteFormTemplate(template.id, template.organizationId);
  return respondNoContent(event);
});
