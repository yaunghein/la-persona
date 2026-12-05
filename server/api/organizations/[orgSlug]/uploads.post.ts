import { issueOrganizationUploadTicket } from '~~/server/features/media/media.service';
import { CreateOrganizationUploadRequest } from '~~/shared/contracts/media';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const { organization } = await authorizeOrganizationAccess(
    event,
    orgSlug,
    'media:upload'
  );
  const { purpose, ...request } = await parseRequestBody(
    event,
    CreateOrganizationUploadRequest
  );
  enrichLog(event, {
    upload: {
      purpose,
      content_type: request.contentType,
      bytes: request.contentLength,
    },
  });

  const ticket = await issueOrganizationUploadTicket(
    organization.id,
    request,
    purpose
  );
  return respondCreated(event, resolveObjectStorageUrl(ticket.key), ticket);
});
