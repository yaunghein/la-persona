<script setup lang="ts">
import {
  isCommunityCardComplete,
  resolveCommunitySetupStep,
} from '~~/shared/utils/event-flow';
import { ROUTES } from '~~/shared/utils/routes';

// Where an accepted community invitation sends a member whose card is missing details.
definePageMeta({
  layout: false,
});

const route = useRoute();
const toast = useToast();
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const cardSlug = computed(() => String(route.params.slug || ''));

const { data: session } = await authClient.useSession(useFetch);

const { data: card, isPending: pending, error } = useCardQuery(cardSlug);
const { mutateAsync: updateCard } = useUpdateCardMutation(cardSlug);

const submitting = ref(false);

const formCopy = {
  title: 'Your community card',
  description:
    "Set up the card you'll share as part of this community. Don't worry about getting everything perfect. You can edit it\u00a0anytime.",
  submitLabel: 'Save Card',
  submittingLabel: 'Saving...',
};
const createCardDraftKey = computed(() => `card:${cardSlug.value}:onboarding`);

const step = computed(() =>
  resolveCommunitySetupStep({
    cardComplete: Boolean(card.value && isCommunityCardComplete(card.value)),
  })
);

const communityHome = computed(
  () => `${ROUTES.PLATFORM.ROOT}/${orgSlug.value}`
);

watch(
  [card, session, submitting],
  () => {
    if (pending.value || !card.value || !session.value || submitting.value) {
      return;
    }
    if (card.value.userId && card.value.userId !== session.value.user.id) {
      return;
    }
    if (!step.value) navigateTo(communityHome.value, { replace: true });
  },
  { immediate: true }
);

async function onCreateCard(payload: {
  firstName: string;
  lastName: string;
  position: string;
  phone: string;
  phoneCountryCode: string;
  email: string;
  socials: { label: string; value: string }[];
}) {
  if (!card.value) return;
  submitting.value = true;
  try {
    await updateCard({
      firstName: payload.firstName,
      lastName: payload.lastName || null,
      position: payload.position,
      phone: payload.phone,
      phoneCountryCode: payload.phoneCountryCode,
      email: payload.email,
      socials: payload.socials,
    });
    clearFormDraft(createCardDraftKey.value);
  } catch (error: any) {
    toast.add({
      title: 'Could not save card',
      description: apiErrorMessage(error, 'Try again.'),
      color: 'error',
    });
    submitting.value = false;
    return;
  }
  await navigateTo(communityHome.value, { replace: true });
  submitting.value = false;
}

function goHome() {
  return navigateTo(communityHome.value);
}
</script>

<template>
  <div class="flex h-dvh overflow-hidden bg-surface">
    <div class="flex h-full min-h-0 w-full flex-col bg-surface">
      <div v-if="pending" class="flex flex-1 items-center justify-center">
        <UIcon
          name="i-lucide-loader-circle"
          class="size-6 animate-spin text-subtle"
        />
      </div>
      <div
        v-else-if="error || !card"
        class="flex flex-1 items-center justify-center px-6 text-center text-sm text-subtle"
      >
        This community card could not be loaded.
      </div>
      <EventOnboardingCreateCard
        v-else-if="step === 'create-card' || submitting"
        class="min-h-0 flex-1"
        :first-name="card.firstName"
        :last-name="card.lastName"
        :position="card.position"
        :phone="card.phone"
        :phone-country-code="card.phoneCountryCode"
        :email="card.email"
        :socials="card.socials"
        :submitting="submitting"
        :draft-key="createCardDraftKey"
        :copy="formCopy"
        @submit="onCreateCard"
        @cancel="goHome"
      />
      <div v-else class="flex flex-1 items-center justify-center">
        <UIcon
          name="i-lucide-loader-circle"
          class="size-6 animate-spin text-subtle"
        />
      </div>
    </div>
  </div>
</template>
