import { mergeFields } from '~~/server/features/form/form-fields.service';
import { toFormTemplate } from '~~/server/features/form/form.mapper';
import { authorizeFormTemplateAccess } from '~~/server/features/form/form.policy';
import { updateFormTemplate } from '~~/server/features/form/form-template.repository';
import {
  FormTemplateRouteParams,
  UpdateFormTemplateRequest,
} from '~~/shared/contracts/form';

export default defineEventHandler(async (event) => {
  const { templateId } = await parseRouteParams(event, FormTemplateRouteParams);
  const { template } = await authorizeFormTemplateAccess(
    event,
    templateId,
    'form:update'
  );
  const request = await parseRequestBody(event, UpdateFormTemplateRequest);
  const updated = await updateFormTemplate(template.id, {
    name: request.name,
    // Nothing answers a template, so removed questions are simply dropped.
    fields: request.fields
      ? mergeFields(template.fields, request.fields, false)
      : undefined,
  });
  return toFormTemplate(updated);
});
