<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  moveArrayElement,
  useSortable,
} from '@vueuse/integrations/useSortable';
import type { FaqItem, FaqSection } from '~~/shared/contracts/marketing';

const props = defineProps<{
  section: FaqSection;
  number: string;
}>();

const emit = defineEmits<{
  rename: [];
  delete: [];
  addFaq: [];
  editFaq: [faq: FaqItem];
  deleteFaq: [faq: FaqItem];
  moveFaq: [faq: FaqItem, position: number];
}>();

// Local copy so a drop reorders instantly; re-synced whenever the query refetches.
const items = ref<FaqItem[]>([]);
watch(
  () => props.section.items,
  (value) => {
    items.value = [...value];
  },
  { immediate: true }
);

const listEl = ref<HTMLElement | null>(null);

watch(listEl, (el) => {
  if (!el) return;
  useSortable(listEl, items, {
    animation: 200,
    handle: '.drag-handle',
    draggable: '.sortable-faq-row',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    // Replaces useSortable's default onUpdate, so it moves the item itself before saving.
    onUpdate: (event: { oldIndex?: number; newIndex?: number }) => {
      const { oldIndex, newIndex } = event;
      if (oldIndex === undefined || newIndex === undefined) return;
      const moved = items.value[oldIndex];
      moveArrayElement(items, oldIndex, newIndex, event);
      if (moved) emit('moveFaq', moved, newIndex);
    },
  });
});

const sectionMenu: DropdownMenuItem[][] = [
  [
    {
      label: 'Rename',
      icon: 'i-lucide-pencil',
      onSelect: () => emit('rename'),
    },
    {
      label: 'Delete',
      icon: 'i-lucide-trash-2',
      color: 'error',
      onSelect: () => emit('delete'),
    },
  ],
];

function faqMenu(faq: FaqItem): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Edit',
        icon: 'i-lucide-pencil',
        onSelect: () => emit('editFaq', faq),
      },
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => emit('deleteFaq', faq),
      },
    ],
  ];
}
</script>

<template>
  <section class="rounded-lg border border-line bg-surface">
    <header
      class="flex items-center gap-3 border-b border-line px-3 py-3 sm:px-4"
    >
      <UTooltip text="Drag to reorder">
        <button
          type="button"
          class="section-drag-handle inline-flex h-9 w-8 shrink-0 cursor-grab items-center justify-center rounded-[4px] text-muted hover:bg-ink/5 active:cursor-grabbing"
          aria-label="Drag to reorder section"
        >
          <UIcon name="i-lucide-grip-vertical" class="size-4" />
        </button>
      </UTooltip>
      <h2
        class="min-w-0 flex-1 truncate text-sm font-medium uppercase tracking-[0.1rem] text-ink"
      >
        <span class="text-subtle">{{ number }}.</span> {{ section.title }}
      </h2>
      <UButton
        label="Add question"
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        size="sm"
        class="cursor-pointer rounded-full text-subtle hover:text-ink"
        @click="emit('addFaq')"
      />
      <AdminRowMenu :items="sectionMenu" />
    </header>

    <p v-if="!items.length" class="px-4 py-6 text-center text-sm text-muted">
      No questions yet.
    </p>
    <ul v-else ref="listEl" class="flex flex-col p-2">
      <li
        v-for="faq in items"
        :key="faq.id"
        class="sortable-faq-row flex items-center gap-3 rounded-[6px] px-1 py-1 hover:bg-ink/5"
      >
        <UTooltip text="Drag to reorder">
          <button
            type="button"
            class="drag-handle inline-flex h-9 w-8 shrink-0 cursor-grab items-center justify-center rounded-[4px] text-muted hover:bg-ink/5 active:cursor-grabbing"
            aria-label="Drag to reorder question"
          >
            <UIcon name="i-lucide-grip-vertical" class="size-4" />
          </button>
        </UTooltip>
        <button
          type="button"
          class="min-w-0 flex-1 cursor-pointer truncate text-left text-sm text-ink"
          @click="emit('editFaq', faq)"
        >
          {{ faq.question }}
        </button>
        <AdminRowMenu :items="faqMenu(faq)" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
:deep(.sortable-ghost) {
  opacity: 0.35;
}

:deep(.sortable-chosen) {
  background: transparent;
}

:deep(.sortable-drag) {
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}
</style>
