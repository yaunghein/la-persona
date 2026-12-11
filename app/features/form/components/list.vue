<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import { formatDistanceToNowStrict } from 'date-fns';
import type { FormSummary } from '~~/shared/contracts/form';

const props = defineProps<{
  forms: FormSummary[];
  infoItems: { icon: string; title: string; description: string }[];
  loading?: boolean;
  hasNoForms?: boolean;
}>();

type FormListTab = 'active' | 'archived' | 'templates';
const tab = defineModel<FormListTab>('tab', { default: 'active' });
const archived = computed(() => tab.value === 'archived');

const emit = defineEmits<{
  create: [];
  open: [form: FormSummary];
  duplicate: [form: FormSummary];
}>();

const searchQuery = ref('');
const page = useQueryPage();
const itemsPerPage = 6;
const { siblingCount, showEdges } = usePaginationWindow();
const isInfoOpen = ref(false);

const tabItems: TabsItem[] = [
  { label: 'Active', value: 'active' },
  { label: 'Archived', value: 'archived' },
  { label: 'Templates', value: 'templates' },
];

const selectedTab = computed({
  get: () => tab.value,
  set: (value: string | number) => {
    tab.value = value as FormListTab;
  },
});
const isTemplates = computed(() => tab.value === 'templates');

const filteredForms = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return props.forms;
  return props.forms.filter((form) => form.title.toLowerCase().includes(query));
});

const total = computed(() => filteredForms.value.length);
const pagedForms = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredForms.value.slice(start, start + itemsPerPage);
});

const emptyState = computed(() => {
  if (searchQuery.value.trim()) {
    return { title: 'No forms match your\u00a0search', description: '' };
  }
  if (archived.value) {
    return {
      title: 'No archived forms',
      description: 'Forms you archive will appear here, ready to\u00a0restore.',
    };
  }
  return {
    title: 'No forms yet',
    description:
      'Create a form and share its QR codes to start collecting\u00a0leads.',
  };
});

watch([searchQuery, tab], () => {
  page.value = 1;
});

function openInfo() {
  isInfoOpen.value = true;
}

function closeInfo() {
  isInfoOpen.value = false;
}

function activityLabel(form: FormSummary) {
  if (!form.lastSubmittedAt) return 'No responses yet';
  return `Last response ${formatDistanceToNowStrict(new Date(form.lastSubmittedAt), { addSuffix: true })}`;
}

function formStats(form: FormSummary) {
  // Same rule as the form dashboard's conversion.
  const conversion = form.viewCount
    ? `${Math.min(100, Math.round((form.submissionCount / form.viewCount) * 100))}%`
    : 'N/A';
  return [
    {
      label: form.submissionCount === 1 ? 'Response' : 'Responses',
      value: form.submissionCount,
    },
    { label: 'Opens', value: form.viewCount ?? 'N/A' },
    { label: 'Conversion', value: conversion },
    { label: 'QRs', value: form.sourceCount },
  ];
}

function actionItems(form: FormSummary): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Duplicate',
        icon: 'i-lucide-copy',
        onSelect: () => emit('duplicate', form),
      },
    ],
  ];
}
</script>

<template>
  <div
    class="flex flex-col"
    :class="!loading && !pagedForms.length ? 'flex-1' : 'pb-8 sm:pb-0'"
  >
    <div class="flex flex-col gap-5 pt-2 sm:gap-8 sm:pt-0">
      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:min-h-10"
      >
        <div class="flex items-center gap-3">
          <h1
            class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
          >
            Forms
          </h1>
          <UTooltip text="What are forms?">
            <UButton
              icon="i-material-symbols:info-outline"
              color="neutral"
              variant="ghost"
              class="size-5 cursor-pointer p-0 text-ink hover:bg-transparent"
              aria-label="What are forms?"
              @click="openInfo"
            />
          </UTooltip>
        </div>

        <UButton
          v-if="isTemplates || loading || pagedForms.length"
          :label="isTemplates ? 'New Template' : 'Create Form'"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="fixed bottom-6 left-1/2 z-10 -translate-x-1/2 shadow-lg sm:static sm:translate-x-0 sm:shadow-none h-10 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>

      <!-- Tabs stay without forms, so Templates is always reachable. -->
      <div class="flex flex-col gap-4 sm:gap-6">
        <UInput
          v-if="!hasNoForms || isTemplates"
          v-model="searchQuery"
          :placeholder="isTemplates ? 'Search Templates' : 'Search Forms'"
          trailing-icon="i-lucide-search"
          color="neutral"
          variant="soft"
          class="w-full flex-1"
          :ui="{
            base: 'h-10 rounded-full border-0 bg-raised px-5 text-sm font-medium text-ink ring-0 placeholder:text-subtle focus-visible:ring-0',
            trailing: 'pe-4',
            trailingIcon: 'size-4 text-subtle',
          }"
        />

        <UTabs
          v-model="selectedTab"
          :items="tabItems"
          :content="false"
          color="neutral"
          variant="pill"
          :ui="{
            root: 'w-full sm:w-fit',
            list: 'bg-surface w-full sm:w-fit rounded-lg p-1',
            indicator: 'bg-raised',
            trigger:
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0 text-center sm:text-left w-full sm:w-fit',
          }"
        />
      </div>
    </div>

    <slot v-if="isTemplates" name="templates" :search="searchQuery" />

    <div
      v-else-if="loading"
      class="grid grid-cols-1 gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <USkeleton
        v-for="index in 3"
        :key="index"
        class="h-52 w-full rounded-xl"
      />
    </div>

    <div
      v-else-if="!pagedForms.length"
      class="flex flex-1 flex-col items-center justify-center gap-4 pt-20 pb-44 sm:pb-48 text-center"
    >
      <UIcon name="i-lucide-clipboard-list" class="size-8 text-muted" />
      <h2 class="text-base font-medium uppercase tracking-widest text-ink">
        {{ emptyState.title }}
      </h2>
      <p v-if="emptyState.description" class="max-w-[18rem] text-sm text-muted">
        {{ emptyState.description }}
      </p>
      <div class="mt-2 flex items-center gap-2">
        <UButton
          v-if="searchQuery.trim()"
          label="Clear search"
          color="neutral"
          variant="ghost"
          class="h-10 rounded-full px-5 text-sm"
          @click="
            () => {
              searchQuery = '';
            }
          "
        />
        <UButton
          label="Create Form"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>
    </div>

    <div
      v-else
      class="grid grid-cols-1 content-start gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <article
        v-for="form in pagedForms"
        :key="form.id"
        class="flex w-full cursor-pointer flex-col rounded-xl bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        tabindex="0"
        @click="emit('open', form)"
        @keydown.enter.prevent="emit('open', form)"
        @keydown.space.prevent="emit('open', form)"
      >
        <div class="flex flex-1 flex-col gap-10 p-5 sm:p-4">
          <div class="flex items-start justify-between gap-3">
            <h2 class="line-clamp-2 text-xl leading-snug font-medium text-ink">
              {{ form.title }}
            </h2>
            <span
              class="-mt-3 -mr-3 inline-flex shrink-0 items-center gap-1.5 rounded-sm sm:-mt-2 sm:-mr-2 px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider uppercase"
              :class="
                form.closedReason
                  ? 'bg-ink/5 text-subtle'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              "
            >
              <span class="size-1.5 rounded-full bg-current" />
              {{ formStatusLabel(form.closedReason) }}
            </span>
          </div>

          <dl class="mt-auto flex">
            <div
              v-for="stat in formStats(form)"
              :key="stat.label"
              class="relative flex min-w-0 flex-1 flex-col-reverse gap-2 px-3 first:pl-0 last:pr-0 not-first:before:absolute not-first:before:top-1/2 not-first:before:left-0 not-first:before:h-6 not-first:before:w-px not-first:before:-translate-y-1/2 not-first:before:bg-raised"
            >
              <dt class="truncate text-sm leading-none text-muted">
                {{ stat.label }}
              </dt>
              <dd
                class="flex h-6 items-end leading-none tabular-nums text-ink"
                :class="
                  stat.value === 'N/A' ? 'text-xl tracking-tight' : 'text-2xl'
                "
              >
                {{ stat.value }}
              </dd>
            </div>
          </dl>
        </div>

        <div
          class="flex items-center justify-between gap-3 border-t border-raised py-3 pr-2 pl-5 sm:pl-4"
        >
          <p class="min-w-0 truncate text-sm text-muted">
            {{ activityLabel(form) }}
          </p>
          <UDropdownMenu :items="actionItems(form)" :content="{ align: 'end' }">
            <UButton
              icon="i-mdi-dots-vertical"
              color="neutral"
              variant="ghost"
              aria-label="Form actions"
              :ui="{ leadingIcon: 'size-5' }"
              class="shrink-0 cursor-pointer text-muted"
              @click.stop
            />
          </UDropdownMenu>
        </div>
      </article>
    </div>

    <div
      v-if="!isTemplates && pagedForms.length"
      class="mt-auto flex w-full min-w-0 items-center justify-center pt-0 pb-10 sm:justify-end"
    >
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="itemsPerPage"
        :sibling-count="siblingCount"
        :show-edges="showEdges"
        show-controls
        color="neutral"
        variant="outline"
      />
    </div>
  </div>

  <UModal
    v-model:open="isInfoOpen"
    title="What are forms?"
    :ui="{
      content: 'sm:max-w-120 rounded-lg bg-surface',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'px-5 py-4 sm:px-6 sm:py-5',
    }"
  >
    <template #body>
      <div class="space-y-5 sm:space-y-6">
        <div class="space-y-2">
          <h3
            class="text-lg font-medium leading-tight tracking-widest uppercase text-ink sm:text-xl"
          >
            Capture leads anywhere
          </h3>
          <p class="text-sm leading-relaxed text-subtle">
            Visitors scan a QR and fill in your form, no app or account needed.
          </p>
        </div>

        <div class="space-y-0">
          <div
            v-for="(item, index) in infoItems"
            :key="item.title"
            class="py-3 sm:py-3.5"
            :class="index < infoItems.length - 1 ? 'border-b border-line' : ''"
          >
            <div class="flex items-start gap-3">
              <UIcon
                :name="item.icon"
                class="mt-0.5 size-4.5 shrink-0 text-ink sm:size-5"
              />
              <div class="min-w-0">
                <p class="text-sm font-medium text-ink">{{ item.title }}</p>
                <p class="mt-1.5 text-sm leading-relaxed text-subtle">
                  {{ item.description }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="flex justify-end">
          <UButton
            label="Understood"
            color="neutral"
            class="h-10 text-sm justify-center rounded-full bg-ink px-5 font-medium text-ink-inverse hover:bg-ink/90"
            @click="closeInfo"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
