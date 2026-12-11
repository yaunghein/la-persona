<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { formatDistanceToNowStrict } from 'date-fns';
import { visibleFormFields, type FormTemplate } from '~~/shared/contracts/form';

const props = defineProps<{
  templates: FormTemplate[];
  search: string;
  loading?: boolean;
}>();

const emit = defineEmits<{
  open: [template: FormTemplate];
  create: [];
  delete: [template: FormTemplate];
}>();

const filtered = computed(() => {
  const query = props.search.trim().toLowerCase();
  if (!query) return props.templates;
  return props.templates.filter((template) =>
    template.name.toLowerCase().includes(query)
  );
});

function templateStats(template: FormTemplate) {
  const fields = visibleFormFields(template.fields);
  return [
    {
      label: fields.length === 1 ? 'Question' : 'Questions',
      value: fields.length,
    },
    {
      label: 'Required',
      value: fields.filter((field) => field.required).length,
    },
    {
      label: 'File uploads',
      value: fields.filter((field) => field.type === 'file').length,
    },
  ];
}

function footerLabel(template: FormTemplate) {
  if (template.isBuiltIn) return 'Built in, ready to use';
  return template.updatedAt
    ? `Updated ${formatDistanceToNowStrict(new Date(template.updatedAt), { addSuffix: true })}`
    : '';
}

function actionItems(template: FormTemplate): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Edit',
        icon: 'i-lucide-pencil',
        onSelect: () => emit('open', template),
      },
    ],
    [
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => emit('delete', template),
      },
    ],
  ];
}
</script>

<template>
  <div
    v-if="loading"
    class="grid grid-cols-1 gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
  >
    <USkeleton v-for="index in 3" :key="index" class="h-52 w-full rounded-xl" />
  </div>

  <div
    v-else-if="!filtered.length"
    class="flex flex-1 flex-col items-center justify-center gap-4 pt-20 pb-44 text-center sm:pb-48"
  >
    <UIcon name="i-lucide-layout-template" class="size-8 text-muted" />
    <h2 class="text-base font-medium uppercase tracking-widest text-ink">
      No templates match your&nbsp;search
    </h2>
  </div>

  <div
    v-else
    class="grid grid-cols-1 content-start gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
  >
    <article
      v-for="template in filtered"
      :key="template.id"
      class="flex w-full cursor-pointer flex-col rounded-xl bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
      tabindex="0"
      @click="emit('open', template)"
      @keydown.enter.prevent="emit('open', template)"
      @keydown.space.prevent="emit('open', template)"
    >
      <div class="flex flex-1 flex-col gap-10 p-5 sm:p-4">
        <div class="flex items-start justify-between gap-3">
          <h2 class="line-clamp-2 text-xl leading-snug font-medium text-ink">
            {{ template.name }}
          </h2>
          <span
            v-if="template.isBuiltIn"
            class="-mt-3 -mr-3 inline-flex shrink-0 items-center gap-1.5 rounded-sm sm:-mt-2 sm:-mr-2 bg-ink/5 px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider uppercase text-subtle"
          >
            <UIcon name="i-lucide-sparkles" class="size-3" />
            Built-in
          </span>
        </div>

        <dl class="mt-auto flex">
          <div
            v-for="stat in templateStats(template)"
            :key="stat.label"
            class="relative flex min-w-0 flex-1 flex-col-reverse gap-2 px-3 first:pl-0 last:pr-0 not-first:before:absolute not-first:before:top-1/2 not-first:before:left-0 not-first:before:h-6 not-first:before:w-px not-first:before:-translate-y-1/2 not-first:before:bg-raised"
          >
            <dt class="truncate text-sm leading-none text-muted">
              {{ stat.label }}
            </dt>
            <dd
              class="flex h-6 items-end text-2xl leading-none tabular-nums text-ink"
            >
              {{ stat.value }}
            </dd>
          </div>
        </dl>
      </div>

      <div
        class="flex min-h-15 items-center justify-between gap-3 border-t border-raised py-3 pr-2 pl-5 sm:pl-4"
      >
        <p class="min-w-0 truncate text-sm text-muted">
          {{ footerLabel(template) }}
        </p>
        <UDropdownMenu
          v-if="!template.isBuiltIn"
          :items="actionItems(template)"
          :content="{ align: 'end' }"
        >
          <UButton
            icon="i-mdi-dots-vertical"
            color="neutral"
            variant="ghost"
            aria-label="Template actions"
            :ui="{ leadingIcon: 'size-5' }"
            class="shrink-0 cursor-pointer text-muted"
            @click.stop
          />
        </UDropdownMenu>
      </div>
    </article>
  </div>
</template>
