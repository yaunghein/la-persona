<script setup lang="ts">
import type { CreateOpportunityRequest } from '~~/shared/contracts/opportunity';
import { ROUTES } from '~~/shared/utils/routes';
import { PLATFORM_TIME_ZONE } from '~~/shared/utils/time-zone';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();

// The detail page's back button returns here with the same tab, page and search.
const listUrl = useState<string>('opportunities:list-url', () => '');
const listPath = route.path;
watch(
  () => route.fullPath,
  (fullPath) => {
    // Skip the detail URL this page can still see while it unmounts.
    if (route.path === listPath) listUrl.value = fullPath;
  },
  { immediate: true }
);
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const { data: userOrgs } = useUserOrganizations();
const { data: session } = await authClient.useSession(useFetch);
const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === orgSlug.value)
);
const canManage = computed(() => isCommunityManager(currentOrg.value));
const timeZone = computed(
  () => currentOrg.value?.timeZone ?? PLATFORM_TIME_ZONE
);
const currentUserId = computed(() => session.value?.user.id ?? '');

type ListTab = 'open' | 'closed' | 'browse' | 'mine';
// Managers and members have different tabs; an unknown one reads as the first.
const tabParam = useQueryState<ListTab | ''>('tab', '', {
  push: true,
  values: ['open', 'closed', 'browse', 'mine'],
});
const tab = computed<ListTab>({
  get: () => {
    const tabs: ListTab[] = canManage.value
      ? ['open', 'closed']
      : ['browse', 'mine'];
    return tabs.includes(tabParam.value as ListTab)
      ? (tabParam.value as ListTab)
      : tabs[0]!;
  },
  set: (value) => {
    tabParam.value = value === 'open' || value === 'browse' ? '' : value;
  },
});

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
  changes: Omit<CreateOpportunityRequest, 'fields'> & {
    fields?: CreateOpportunityRequest['fields'];
  }
) {
  createOpportunity(
    { ...changes, fields: changes.fields ?? [] },
    {
      onSuccess: (created) => {
        createSlideover.value?.clearDraft();
        isCreateOpen.value = false;
        toast.add({
          title: 'Your opportunity is live!',
          description: 'Let your members know from the menu.',
          color: 'success',
        });
        openOpportunity(created.id);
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
    :time-zone="timeZone"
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
    :time-zone="timeZone"
    :saving="isCreating"
    @save="onCreate"
  />
</template>
