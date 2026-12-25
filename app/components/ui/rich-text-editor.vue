<script setup lang="ts">
import type { DropdownMenuItem, EditorToolbarItem } from '@nuxt/ui';
import type { Editor } from '@tiptap/vue-3';

const model = defineModel<string>({ default: '' });

const props = defineProps<{
  placeholder?: string;
  variables?: readonly { key: string; label: string }[];
}>();

const formattingItems: EditorToolbarItem[][] = [
  [
    {
      kind: 'mark',
      mark: 'bold',
      icon: 'i-lucide-bold',
      tooltip: { text: 'Bold' },
    },
    {
      kind: 'mark',
      mark: 'italic',
      icon: 'i-lucide-italic',
      tooltip: { text: 'Italic' },
    },
  ],
  [
    {
      kind: 'bulletList',
      icon: 'i-lucide-list',
      tooltip: { text: 'Bullet list' },
    },
    {
      kind: 'orderedList',
      icon: 'i-lucide-list-ordered',
      tooltip: { text: 'Numbered list' },
    },
  ],
  [
    {
      kind: 'link',
      icon: 'i-lucide-link',
      tooltip: { text: 'Link' },
    },
  ],
];

const toolbarItems = computed<EditorToolbarItem[][]>(() =>
  props.variables?.length
    ? [...formattingItems, [{ slot: 'variables' as const }]]
    : formattingItems
);

function variableItems(editor: Editor): DropdownMenuItem[] {
  return (props.variables ?? []).map((variable) => ({
    label: variable.label,
    suffix: `{{${variable.key}}}`,
    onSelect: () =>
      editor.chain().focus().insertContent(`{{${variable.key}}}`).run(),
  }));
}
</script>

<template>
  <div class="community-rich-text">
    <UEditor
      v-slot="{ editor }"
      v-model="model"
      content-type="html"
      :placeholder="placeholder || 'Start writing...'"
      class="flex min-h-40 w-full flex-col rounded-[4px] border border-line bg-raised"
      :ui="{
        content: 'relative min-h-32 w-full flex-1 h-auto!',
        base: 'tiptap min-h-32 cursor-text px-3 py-2.5 sm:px-3 text-sm leading-normal text-ink *:my-0 [&_p]:my-0 [&_p]:leading-normal [&_li]:my-0',
      }"
    >
      <UEditorToolbar
        :editor="editor"
        :items="toolbarItems"
        class="sticky -top-6 z-10 shrink-0 rounded-t-[4px] border-b border-line bg-raised px-2 py-1"
      >
        <template #variables>
          <UDropdownMenu
            :items="variableItems(editor)"
            :content="{ align: 'start' }"
          >
            <UTooltip text="Insert variable">
              <UButton
                icon="i-lucide-braces"
                color="neutral"
                variant="ghost"
                size="sm"
                aria-label="Insert variable"
              />
            </UTooltip>
          </UDropdownMenu>
        </template>
      </UEditorToolbar>
    </UEditor>
  </div>
</template>

<style scoped>
.community-rich-text :deep(ul) {
  list-style-type: disc;
  list-style-position: outside;
  margin: 0.5rem 0 0.75rem;
  padding-inline-start: 1.25rem;
}

.community-rich-text :deep(ol) {
  list-style-type: decimal;
  list-style-position: outside;
  margin: 0.5rem 0 0.75rem;
  padding-inline-start: 1.25rem;
}

.community-rich-text :deep(li + li) {
  margin-top: 0.25rem !important;
}

.community-rich-text :deep(li) {
  margin-bottom: 0 !important;
  padding-block: 0 !important;
  line-height: 1.375 !important;
}

.community-rich-text :deep(li p) {
  margin: 0 !important;
  padding-block: 0 !important;
  line-height: 1.375 !important;
}

.community-rich-text :deep(:is(ul, ol) > li::marker) {
  color: var(--lp-ink);
}
</style>
