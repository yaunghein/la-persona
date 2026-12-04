<script setup lang="ts">
import {
  ADMIN_GHOST_BUTTON_CLASS,
  ADMIN_SLIDEOVER_BUTTON_CLASS,
} from '~/features/admin/utils/admin-ui';
import {
  CreateFaqSectionRequest,
  type FaqSection,
} from '~~/shared/contracts/marketing';

/** Creates a section, or renames `section` when given. */
const props = defineProps<{
  section: FaqSection | null;
}>();

const open = defineModel<boolean>('open', { required: true });

const toast = useToast();
const invalidateAdmin = useInvalidateAdmin();

function close() {
  open.value = false;
}

const state = reactive({ title: '' });

watch(open, (isOpen) => {
  if (isOpen) state.title = props.section?.title ?? '';
});

async function saveSection(event: { data: CreateFaqSectionRequest }) {
  try {
    if (props.section) {
      await adminApi.updateFaqSection(props.section.id, event.data);
    } else {
      await adminApi.createFaqSection(event.data);
    }
    await invalidateAdmin();
    toast.add({
      title: props.section ? 'Section renamed' : 'Section added',
      color: 'success',
    });
    close();
  } catch (error) {
    toast.add({
      title: 'Could not save section',
      description: apiErrorMessage(error),
      color: 'error',
    });
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="section ? 'Rename section' : 'Add section'"
    :ui="{
      content: 'bg-surface max-w-md',
      title: 'text-ink',
      footer: 'justify-end gap-2',
    }"
  >
    <template #body>
      <UForm
        id="faq-section-form"
        :schema="CreateFaqSectionRequest"
        :state="state"
        @submit="saveSection"
      >
        <UFormField
          label="Title"
          name="title"
          required
          class="[&_label]:mb-0.5 [&_label]:text-sm [&_label]:font-medium [&_label]:text-ink"
        >
          <UInput
            v-model="state.title"
            placeholder="Persona Card"
            class="w-full"
            size="xl"
            autofocus
            :ui="{
              base: 'h-[47px] rounded-[4px] border-line bg-raised text-sm text-ink placeholder:text-ink/50',
            }"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        label="Cancel"
        color="neutral"
        variant="ghost"
        :class="ADMIN_GHOST_BUTTON_CLASS"
        @click="close"
      />
      <UButton
        label="Save"
        color="neutral"
        type="submit"
        form="faq-section-form"
        :class="ADMIN_SLIDEOVER_BUTTON_CLASS"
      />
    </template>
  </UModal>
</template>
