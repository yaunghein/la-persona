import { issueFormUploadTicket } from '~~/server/features/form/form.service';
import {
  CreateFormUploadRequest,
  FormSourceRouteParams,
} from '~~/shared/contracts/form';

/** Anonymous visitors upload one file answer straight to private storage. */
export default defineEventHandler(async (event) => {
  const { sourceId } = await parseRouteParams(event, FormSourceRouteParams);
  const request = await parseRequestBody(event, CreateFormUploadRequest);
  enrichLog(event, {
    form_source: { id: sourceId },
    upload: { content_type: request.contentType, bytes: request.contentLength },
  });
  const ticket = await issueFormUploadTicket(sourceId, request);
  return respondCreated(event, ticket.uploadUrl, ticket);
});
