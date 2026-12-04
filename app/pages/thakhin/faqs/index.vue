<script setup lang="ts">
import {
  moveArrayElement,
  useSortable,
} from '@vueuse/integrations/useSortable';
import {
  ADMIN_PAGE_CLASS,
  ADMIN_PRIMARY_BUTTON_CLASS,
} from '~/features/admin/utils/admin-ui';
import type { FaqItem, FaqSection } from '~~/shared/contracts/marketing';

definePageMeta({
  layout: 'thakhin',
});

const toast = useToast();
const invalidateAdmin = useInvalidateAdmin();
const { data, isLoading } = useAdminFaqSectionsQuery();

// Local copy so a drop reorders instantly; re-synced whenever the query refetches.
const sections = ref<FaqSection[]>([]);
watch(
  data,
  (value) => {
    sections.value = [...(value ?? [])];
  },
  { immediate: true }
);

async function saveMove(move: () => Promise<unknown>) {
  try {
    await move();
  } catch (error) {
    toast.add({
      title: 'Could not reorder',
      description: apiErrorMessage(error),
      color: 'error',
    });
  } finally {
    await invalidateAdmin();
  }
}

const sectionsEl = ref<HTMLElement | null>(null);

watch(sectionsEl, (el) => {
  if (!el) return;
  useSortable(sectionsEl, sections, {
    animation: 200,
    forceFallback: true,
    handle: '.section-drag-handle',
    draggable: '.sortable-faq-section',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    // Replaces useSortable's default onUpdate, so it moves the item itself before saving.
    onUpdate: (event: { oldIndex?: number; newIndex?: number }) => {
      const { oldIndex, newIndex } = event;
      if (oldIndex === undefined || newIndex === undefined) return;
      const moved = sections.value[oldIndex];
      moveArrayElement(sections, oldIndex, newIndex, event);
      if (!moved) return;
      saveMove(() =>
        adminApi.updateFaqSection(moved.id, { position: newIndex })
      );
    },
  });
});

function moveFaq(faq: FaqItem, position: number) {
  saveMove(() => adminApi.updateFaq(faq.id, { position }));
}

const sectionModalOpen = ref(false);
const editingSection = ref<FaqSection | null>(null);

function openSectionModal(section: FaqSection | null) {
  editingSection.value = section;
  sectionModalOpen.value = true;
}

const faqSlideoverOpen = ref(false);
const editingFaq = ref<FaqItem | null>(null);
const faqSectionId = ref('');

function openFaqSlideover(section: FaqSection, faq: FaqItem | null) {
  faqSectionId.value = section.id;
  editingFaq.value = faq;
  faqSlideoverOpen.value = true;
}

const pendingDelete = ref<
  | { kind: 'section'; section: FaqSection }
  | { kind: 'faq'; faq: FaqItem }
  | null
>(null);
const isDeleteOpen = ref(false);
const isDeleting = ref(false);

function askDelete(target: NonNullable<typeof pendingDelete.value>) {
  pendingDelete.value = target;
  isDeleteOpen.value = true;
}

async function confirmDelete() {
  const target = pendingDelete.value;
  if (!target) return;
  isDeleting.value = true;
  try {
    if (target.kind === 'section') {
      await adminApi.deleteFaqSection(target.section.id);
    } else {
      await adminApi.deleteFaq(target.faq.id);
    }
    await invalidateAdmin();
    toast.add({
      title: target.kind === 'section' ? 'Section deleted' : 'Question deleted',
      color: 'success',
    });
    isDeleteOpen.value = false;
    pendingDelete.value = null;
  } catch (error) {
    toast.add({
      title: 'Delete failed',
      description: apiErrorMessage(error),
      color: 'error',
    });
  } finally {
    isDeleting.value = false;
  }
}
</script>

<template>
  <div :class="[ADMIN_PAGE_CLASS, 'pb-18 sm:pb-0']">
    <AdminPageHeader
      title="FAQs"
      description-class="max-w-115"
      description="Questions shown on the landing page, grouped into tabs. Drag sections and questions to change their&nbsp;order."
    >
      <UButton
        label="Add section"
        icon="i-lucide-plus"
        color="neutral"
        :class="ADMIN_PRIMARY_BUTTON_CLASS"
        @click="openSectionModal(null)"
      />
    </AdminPageHeader>

    <div v-if="isLoading" class="flex flex-col gap-4">
      <USkeleton v-for="n in 3" :key="n" class="h-40 rounded-lg" />
    </div>
    <p
      v-else-if="!sections.length"
      class="rounded-lg border border-dashed border-line px-4 py-10 text-center text-sm text-muted"
    >
      No FAQ sections yet.
    </p>
    <div v-else ref="sectionsEl" class="flex flex-col gap-4">
      <AdminFaqSectionBlock
        v-for="(section, index) in sections"
        :key="section.id"
        class="sortable-faq-section"
        :section="section"
        :number="String(index + 1).padStart(2, '0')"
        @rename="openSectionModal(section)"
        @delete="askDelete({ kind: 'section', section })"
        @add-faq="openFaqSlideover(section, null)"
        @edit-faq="openFaqSlideover(section, $event)"
        @delete-faq="askDelete({ kind: 'faq', faq: $event })"
        @move-faq="moveFaq"
      />
    </div>

    <AdminFaqSectionModal
      v-model:open="sectionModalOpen"
      :section="editingSection"
    />
    <AdminFaqSlideover
      v-model:open="faqSlideoverOpen"
      :faq="editingFaq"
      :section-id="faqSectionId"
      :sections="sections"
    />
    <UiConfirmDeleteModal
      v-model:open="isDeleteOpen"
      :title="
        pendingDelete?.kind === 'section' ? 'Delete section' : 'Delete question'
      "
      :pending="isDeleting"
      @confirm="confirmDelete"
    >
      <template v-if="pendingDelete?.kind === 'section'">
        Delete “{{ pendingDelete.section.title }}” and its
        {{ pendingDelete.section.items.length }} questions? This can’t be
        undone.
      </template>
      <template v-else-if="pendingDelete?.kind === 'faq'">
        Delete “{{ pendingDelete.faq.question }}”? This can’t be undone.
      </template>
    </UiConfirmDeleteModal>
  </div>
</template>

<style scoped>
:deep(.sortable-faq-section.sortable-ghost) {
  opacity: 0.35;
}

:deep(.sortable-faq-section.sortable-drag) {
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}
</style>
