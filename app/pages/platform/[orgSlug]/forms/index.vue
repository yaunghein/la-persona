<script setup lang="ts">
import type { FormSummary } from '~~/shared/contracts/form';
import { FORM_TITLE_MAX } from '~~/shared/contracts/form';
import { ROUTES } from '~~/shared/utils/routes';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();
const orgSlug = computed(() => String(route.params.orgSlug || ''));
const { data: userOrgs } = useUserOrganizations();
const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === orgSlug.value)
);
const canManage = computed(() => canManageForms(currentOrg.value));

const archived = ref(false);
const isCreateOpen = ref(false);

const infoItems = [
  {
    icon: 'i-lucide-list-checks',
    title: 'Build a form',
    description:
      'Ask for names, emails, phone numbers, choices and files. Change questions any time.',
  },
  {
    icon: 'i-lucide-qr-code',
    title: 'Print a QR for each spot',
    description:
      'Make a QR code for every booth, store or vendor. Each one tracks its own responses.',
  },
  {
    icon: 'i-lucide-chart-column',
    title: 'See every lead in one place',
    description:
      'Responses from all QR codes land in one table and dashboard, ready to export.',
  },
];

const { data: forms, isLoading } = useOrganizationFormsQuery(orgSlug, archived);
const { mutate: createForm, isPending: isCreating } =
  useCreateFormMutation(orgSlug);
const { mutate: duplicateForm } = useDuplicateFormMutation();

function openForm(form: { id: string }, tab?: string) {
  return navigateTo({
    path: ROUTES.FORMS.PLATFORM(orgSlug.value, form.id),
    query: tab ? { tab } : undefined,
  });
}

function onCreate(title: string) {
  createForm(title, {
    onSuccess: (form) => {
      isCreateOpen.value = false;
      openForm(form, 'questions');
    },
    onError: (error) =>
      toast.add({
        title: 'Could not create form',
        description: apiErrorMessage(error),
        color: 'error',
      }),
  });
}

function onDuplicate(form: FormSummary) {
  duplicateForm(form.id, {
    onSuccess: (copy) => {
      toast.add({ title: 'Form duplicated', color: 'success' });
      openForm(copy, 'questions');
    },
    onError: (error) =>
      toast.add({
        title: 'Could not duplicate form',
        description: apiErrorMessage(error),
        color: 'error',
      }),
  });
}

const archiveTarget = ref<FormSummary | null>(null);
const isArchiveOpen = ref(false);
const { mutate: updateForm, isPending: isArchiving } = useUpdateFormMutation(
  () => archiveTarget.value?.id ?? ''
);

function setArchived(form: FormSummary, value: boolean) {
  archiveTarget.value = form;
  updateForm(
    { archived: value, expectedUpdatedAt: form.updatedAt },
    {
      onSuccess: () => {
        isArchiveOpen.value = false;
        toast.add({
          title: value ? 'Form archived' : 'Form restored',
          color: 'success',
        });
      },
      onError: (error) =>
        toast.add({
          title: value ? 'Could not archive form' : 'Could not restore form',
          description: apiErrorMessage(error),
          color: 'error',
        }),
    }
  );
}

function onArchive(form: FormSummary) {
  archiveTarget.value = form;
  isArchiveOpen.value = true;
}
</script>

<template>
  <div
    v-if="userOrgs && !canManage"
    class="flex flex-col items-center justify-center gap-6 py-20"
  >
    <p class="text-sm text-subtle">Forms are not available here.</p>
  </div>

  <template v-else>
    <FormList
      v-model:archived="archived"
      :forms="forms ?? []"
      :info-items="infoItems"
      :loading="isLoading"
      @create="isCreateOpen = true"
      @open="openForm"
      @duplicate="onDuplicate"
      @archive="onArchive"
      @restore="setArchived($event, false)"
    />

    <FormNameModal
      v-model:open="isCreateOpen"
      title="Create a form"
      label="Form title"
      placeholder="e.g. Imagine First 2026 Booth"
      confirm-label="Create Form"
      :max-length="FORM_TITLE_MAX"
      :pending="isCreating"
      @confirm="onCreate"
    />

    <UiConfirmDeleteModal
      v-model:open="isArchiveOpen"
      title="Archive Form?"
      confirm-label="Archive"
      :pending="isArchiving"
      @confirm="archiveTarget && setArchived(archiveTarget, true)"
    >
      <span class="font-medium text-ink">"{{ archiveTarget?.title }}"</span>
      stops taking responses and every QR code shows it as closed. Its
      {{ archiveTarget?.submissionCount ?? 0 }}
      {{
        archiveTarget?.submissionCount === 1 ? 'response is' : 'responses are'
      }}
      kept, and you can restore it any&nbsp;time.
    </UiConfirmDeleteModal>
  </template>
</template>
