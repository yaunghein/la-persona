import {
  cancelOnboardingInvitation,
  updateOnboardingInvitation,
} from '~~/server/features/onboarding/onboarding-invitation.service';
import {
  OnboardingInvitationRouteParams,
  PatchOnboardingInvitationRequest,
} from '~~/shared/contracts/onboarding';

export default defineEventHandler(async (event) => {
  const { invitationId } = await parseRouteParams(
    event,
    OnboardingInvitationRouteParams
  );
  const request = await parseRequestBody(
    event,
    PatchOnboardingInvitationRequest
  );

  if ('status' in request) {
    authorizePlatformAccess(event, 'onboardingInvitation:cancel');
    const result = await cancelOnboardingInvitation(invitationId);
    enrichLog(event, {
      invitation: {
        id: result.id,
        email: result.email,
        card_id: result.cardId,
        deleted_organization_id: result.deletedOrganizationId,
      },
    });
    return { id: result.id, status: 'canceled' };
  }

  authorizePlatformAccess(event, 'onboardingInvitation:update');
  const invitation = await updateOnboardingInvitation(invitationId, request);
  enrichLog(event, {
    invitation: {
      id: invitation.id,
      email: invitation.email,
      plan_code: invitation.planCode,
      amount_minor: invitation.amountMinor,
      free_months: invitation.freeMonths,
    },
  });
  return invitation;
});
