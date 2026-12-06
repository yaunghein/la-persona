<script setup lang="ts">
import type { CreateOpportunityRequest } from '~~/shared/contracts/opportunity';
import { ROUTES } from '~~/shared/utils/routes';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const { data: userOrgs } = useUserOrganizations();
const { data: session } = await authClient.useSession(useFetch);
const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === orgSlug.value)
);
const canManage = computed(() => isCommunityManager(currentOrg.value));
const currentUserId = computed(() => session.value?.user.id ?? '');

const tab = ref<'open' | 'closed' | 'browse' | 'mine'>('browse');
watch(
  canManage,
  (manager) => {
    tab.value = manager ? 'open' : 'browse';
  },
  { immediate: true }
);

const ownerInfoItems = [
  {
    icon: 'i-lucide-briefcase-business',
    title: 'Share an opportunity',
    description:
      'Roles, internships, volunteering or gigs, from your community or a partner company.',
  },
  {
    icon: 'i-lucide-list-checks',
    title: 'Ask only what matters',
    description:
      'Members apply with their community card, so a few questions like a CV or portfolio are enough.',
  },
  {
    icon: 'i-lucide-route',
    title: 'Keep everyone in the loop',
    description:
      'Move each application from review to interview to a decision. Applicants see every step and hear from you along the way.',
  },
];

const memberInfoItems = [
  {
    icon: 'i-lucide-compass',
    title: 'Discover what’s next',
    description:
      'Roles, internships and gigs shared by people who know your community.',
  },
  {
    icon: 'i-lucide-id-card',
    title: 'Apply in a few minutes',
    description:
      'Your community card goes with every application, so you only answer a few quick questions.',
  },
  {
    icon: 'i-lucide-route',
    title: 'Never wonder where you stand',
    description:
      'Follow every step, from review to interview to the final decision, and get all the interview details right here.',
  },
];

const { data: opportunities, isLoading } =
  useOrganizationOpportunitiesQuery(orgSlug);
const { data: myApplications, isLoading: isLoadingMine } =
  useMyApplicationsQuery({ enabled: () => !canManage.value });
const { data: organizers } = useOrganizersQuery(orgSlug, {
  enabled: canManage,
});
const { data: templates } = useFormTemplatesQuery(() =>
  canManage.value ? orgSlug.value : ''
);

const applicationsHere = computed(() =>
  (myApplications.value ?? []).filter(
    (application) => application.organizationSlug === orgSlug.value
  )
);

function openOpportunity(opportunityId: string, tab?: string) {
  return navigateTo({
    path: ROUTES.OPPORTUNITIES.PLATFORM(orgSlug.value, opportunityId),
    query: tab ? { tab } : undefined,
  });
}

const isCreateOpen = ref(false);
const createSlideover = ref<{ clearDraft: () => void }>();
const { mutate: createOpportunity, isPending: isCreating } =
  useCreateOpportunityMutation(orgSlug);

function onCreate(
  changes: Omit<CreateOpportunityRequest, 'fields'> & { templateId?: string }
) {
  const { templateId, ...details } = changes;
  const template = templates.value?.find((item) => item.id === templateId);
  createOpportunity(
    {
      ...details,
      fields: template
        ? toFieldInputs(
            toQuestionDrafts(template.fields, { asCopy: true })
          ).map((field) => ({ ...field, sendsConfirmation: undefined }))
        : [],
    },
    {
      onSuccess: (created) => {
        createSlideover.value?.clearDraft();
        isCreateOpen.value = false;
        toast.add({
          title: 'Your opportunity is live!',
          description:
            'Check its questions, then let your members know from the menu.',
          color: 'success',
        });
        openOpportunity(created.id, 'questions');
      },
      onError: (error) =>
        toast.add({
          title: 'Could not post opportunity',
          description: apiErrorMessage(error),
          color: 'error',
        }),
    }
  );
}
</script>

<template>
  <OpportunityList
    v-model:tab="tab"
    :opportunities="opportunities ?? []"
    :applications="applicationsHere"
    :community-name="currentOrg?.name ?? ''"
    :info-items="canManage ? ownerInfoItems : memberInfoItems"
    :can-manage="canManage"
    :loading="isLoading || (!canManage && isLoadingMine)"
    @create="isCreateOpen = true"
    @open="openOpportunity"
  />

  <OpportunityCreateSlideover
    v-if="canManage"
    ref="createSlideover"
    v-model:open="isCreateOpen"
    :organizers="organizers ?? []"
    :templates="templates ?? []"
    :current-user-id="currentUserId"
    :saving="isCreating"
    @save="onCreate"
  />
</template>
