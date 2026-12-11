<script setup lang="ts">
import type { FormSummary, FormTemplate } from '~~/shared/contracts/form';
import { FORM_TITLE_MAX } from '~~/shared/contracts/form';
import { ROUTES } from '~~/shared/utils/routes';

definePageMeta({
  layout: 'platform',
});

const toast = useToast();
const route = useRoute();

// The detail page's back button returns here with the same tab, page and search.
const listUrl = useState<string>('forms:list-url', () => '');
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
const currentOrg = computed(() =>
  (userOrgs.value || []).find((org) => org.slug === orgSlug.value)
);
const canManage = computed(() => canManageForms(currentOrg.value));

const tab = useQueryState<'active' | 'archived' | 'templates'>(
  'tab',
  'active',
  {
    push: true,
    values: ['active', 'archived', 'templates'],
  }
);
const archived = computed(() => tab.value === 'archived');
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
      'Make a QR for every booth, store or vendor. Each one tracks its own responses.',
  },
  {
    icon: 'i-lucide-chart-column',
    title: 'See every lead in one place',
    description:
      'Responses from all QRs land in one table and dashboard, ready to export.',
  },
];

const { data: forms, isLoading } = useOrganizationFormsQuery(orgSlug, archived);
// No forms at all, archived included: the list shows its empty state.
const { data: archivedForms } = useOrganizationFormsQuery(orgSlug, true);
const hasNoForms = computed(
  () =>
    !archived.value &&
    forms.value?.length === 0 &&
    archivedForms.value?.length === 0
);
const { mutate: createForm, isPending: isCreating } =
  useCreateFormMutation(orgSlug);
const { mutate: duplicateForm } = useDuplicateFormMutation();

function openForm(form: { id: string }, tab?: string) {
  return navigateTo({
    path: ROUTES.FORMS.PLATFORM(orgSlug.value, form.id),
    query: tab ? { tab } : undefined,
  });
}

function onCreateForm(title: string) {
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

// ── Templates ───────────────────────────────────────────────────────────────

const { data: templates, isLoading: isLoadingTemplates } =
  useFormTemplatesQuery(orgSlug);
const editingTemplate = ref<FormTemplate | null>(null);
const isTemplateOpen = ref(false);
const deletingTemplate = ref<FormTemplate | null>(null);
const isDeleteTemplateOpen = ref(false);
const { mutate: createTemplate, isPending: isCreatingTemplate } =
  useCreateFormTemplateMutation(orgSlug);
const { mutate: updateTemplate, isPending: isUpdatingTemplate } =
  useUpdateFormTemplateMutation(orgSlug);
const { mutate: deleteTemplate, isPending: isDeletingTemplate } =
  useDeleteFormTemplateMutation(orgSlug);

function openTemplate(template: FormTemplate | null) {
  editingTemplate.value = template;
  isTemplateOpen.value = true;
}

function showTemplateError(title: string, error: unknown) {
  toast.add({ title, description: apiErrorMessage(error), color: 'error' });
}

function onSaveTemplate(changes: {
  templateId: string | null;
  name: string;
  fields: ReturnType<typeof toFieldInputs>;
}) {
  const done = {
    onSuccess: () => {
      isTemplateOpen.value = false;
      toast.add({ title: 'Template saved', color: 'success' });
    },
    onError: (error: unknown) =>
      showTemplateError('Could not save template', error),
  };
  if (changes.templateId) {
    updateTemplate(
      {
        templateId: changes.templateId,
        name: changes.name,
        fields: changes.fields,
      },
      done
    );
  } else {
    createTemplate({ name: changes.name, fields: changes.fields }, done);
  }
}

function onDeleteTemplate() {
  if (!deletingTemplate.value) return;
  deleteTemplate(deletingTemplate.value.id, {
    onSuccess: () => {
      isDeleteTemplateOpen.value = false;
      toast.add({ title: 'Template deleted', color: 'success' });
    },
    onError: (error) => showTemplateError('Could not delete template', error),
  });
}

function onCreate() {
  if (tab.value === 'templates') return openTemplate(null);
  isCreateOpen.value = true;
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
      v-model:tab="tab"
      :forms="forms ?? []"
      :info-items="infoItems"
      :loading="isLoading"
      :has-no-forms="hasNoForms"
      @create="onCreate"
      @open="openForm"
      @duplicate="onDuplicate"
    >
      <template #templates="{ search }">
        <FormTemplateList
          :templates="templates ?? []"
          :search="search"
          :loading="isLoadingTemplates"
          @open="openTemplate"
          @delete="
            (template) => {
              deletingTemplate = template;
              isDeleteTemplateOpen = true;
            }
          "
        />
      </template>
    </FormList>

    <FormTemplateSlideover
      v-model:open="isTemplateOpen"
      :template="editingTemplate"
      :saving="isCreatingTemplate || isUpdatingTemplate"
      @save="onSaveTemplate"
    />

    <UiConfirmDeleteModal
      v-model:open="isDeleteTemplateOpen"
      title="Delete Template?"
      :pending="isDeletingTemplate"
      @confirm="onDeleteTemplate"
    >
      <span class="font-medium text-ink">"{{ deletingTemplate?.name }}"</span>
      is deleted. Forms and opportunities that started from it keep their
      own&nbsp;questions.
    </UiConfirmDeleteModal>

    <FormNameModal
      v-model:open="isCreateOpen"
      title="Create a form"
      label="Form title"
      placeholder="e.g. Imagine First 2026 Booth"
      confirm-label="Create Form"
      :max-length="FORM_TITLE_MAX"
      :pending="isCreating"
      @confirm="onCreateForm"
    />
  </template>
</template>
