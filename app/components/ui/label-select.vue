<script setup lang="ts">
import { MAX_LABELS_PER_OWNER } from '~~/shared/constants/label';
import type { Label } from '~~/shared/contracts/label';

const props = defineProps<{
  labels: Label[];
  placeholder: string;
  /** Typing a new name offers `Create "…"`. */
  creatable?: boolean;
  /** Shows a "Manage labels" row in the dropdown footer. */
  manageable?: boolean;
  loading?: boolean;
  ui?: Record<string, string>;
}>();

const emit = defineEmits<{ create: [name: string]; manage: [] }>();

const selectedIds = defineModel<string[]>({ required: true });
const open = ref(false);

const isAtLimit = computed(() => props.labels.length >= MAX_LABELS_PER_OWNER);

// The list renders in a portal, so the combobox never sees the pointer leave
// it and keeps the last hovered item highlighted. Hide that highlight until
// the pointer comes back or the arrow keys move it.
const isPointerOutside = ref(false);
watch(open, () => {
  isPointerOutside.value = false;
});
useEventListener('pointermove', (event) => {
  if (!open.value) return;
  isPointerOutside.value = !(event.target as Element | null)?.closest(
    '.label-select-menu'
  );
});
useEventListener('keydown', () => {
  isPointerOutside.value = false;
});
const menuUi = computed(() => ({
  ...props.ui,
  content: [
    'label-select-menu',
    props.ui?.content,
    isPointerOutside.value &&
      '[&_[data-highlighted]]:before:bg-transparent! [&_[data-highlighted]]:text-default!',
  ]
    .filter(Boolean)
    .join(' '),
}));

function manage() {
  open.value = false;
  emit('manage');
}
</script>

<template>
  <USelectMenu
    v-model="selectedIds"
    v-model:open="open"
    multiple
    :items="labels"
    value-key="id"
    label-key="name"
    icon="i-lucide-tag"
    :placeholder="placeholder"
    :loading="loading"
    :create-item="creatable && !isAtLimit"
    :search-input="{
      placeholder: creatable ? 'Find or create a label' : 'Find a label',
      icon: 'i-lucide-search',
      // Same height as the footer row, so the dropdown's top and bottom match.
      ui: { base: 'h-10', leadingIcon: 'size-4 text-subtle' },
    }"
    :ui="menuUi"
    @create="emit('create', $event)"
  >
    <template #item-leading="{ item }">
      <span
        class="size-2.5 shrink-0 self-center rounded-full ring-1 ring-inset ring-ink/15"
        :style="{ backgroundColor: item.color }"
      />
    </template>

    <template #empty>
      <span class="text-sm text-subtle">
        {{ creatable ? 'Type a name to create a label.' : 'No labels yet.' }}
      </span>
    </template>

    <template v-if="creatable || manageable" #content-bottom>
      <div class="border-t border-line">
        <button
          v-if="manageable"
          type="button"
          class="flex h-10 w-full cursor-pointer items-center gap-2 px-2.5 text-sm text-ink hover:bg-ink/5"
          @click="manage"
        >
          <UIcon
            name="i-lucide-settings-2"
            class="size-4 shrink-0 text-subtle"
          />
          Manage labels
          <span class="ml-auto text-xs tabular-nums text-subtle">
            {{ labels.length }}/{{ MAX_LABELS_PER_OWNER }}
          </span>
        </button>
        <div
          v-else
          class="flex h-10 items-center justify-between gap-3 px-2.5 text-xs"
        >
          <span v-if="isAtLimit" class="text-subtle">
            Limit of {{ MAX_LABELS_PER_OWNER }} labels&nbsp;reached
          </span>
          <span class="ml-auto tabular-nums text-subtle">
            {{ labels.length }}/{{ MAX_LABELS_PER_OWNER }}
          </span>
        </div>
      </div>
    </template>
  </USelectMenu>
</template>
