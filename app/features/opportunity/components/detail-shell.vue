<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import type { OpportunityDetailTab } from '~~/shared/contracts/opportunity';

const props = defineProps<{
  title: string;
  statusLabel: string;
  isOpen: boolean;
  /** Why it's closed, shown on the badge. */
  statusHint?: string;
  activeTab: OpportunityDetailTab;
  /** Actions for the current tab, shown first in the menu. */
  tabActions?: DropdownMenuItem[];
  /** The members email item; `reason` explains why it's unavailable. */
  announce: { label: string; reason: string | null };
  isManuallyClosed: boolean;
}>();

const emit = defineEmits<{
  back: [];
  edit: [];
  announce: [];
  close: [];
  reopen: [];
  delete: [];
  'update:activeTab': [tab: OpportunityDetailTab];
}>();

const tabItems: TabsItem[] = [
  { label: 'Details', value: 'details' },
  { label: 'Questions', value: 'questions' },
  { label: 'Applications', value: 'applications' },
  { label: 'Insights', value: 'insights' },
];

const tabIcons: Record<OpportunityDetailTab, string> = {
  details: 'i-lucide-file-text',
  questions: 'i-lucide-list-checks',
  applications: 'i-lucide-inbox',
  insights: 'i-lucide-layout-dashboard',
};

const actions = computed<DropdownMenuItem[][]>(() => [
  ...(props.tabActions?.length ? [props.tabActions] : []),
  [
    {
      label: 'Edit Details',
      icon: 'i-lucide-pencil',
      onSelect: () => emit('edit'),
    },
    {
      label: props.announce.label,
      description: props.announce.reason ?? undefined,
      icon: 'i-lucide-send',
      disabled: !!props.announce.reason,
      onSelect: () => emit('announce'),
    },
    props.isManuallyClosed
      ? {
          label: 'Reopen',
          icon: 'i-lucide-circle-play',
          onSelect: () => emit('reopen'),
        }
      : {
          label: 'Close',
          icon: 'i-lucide-circle-pause',
          onSelect: () => emit('close'),
        },
  ],
  [
    {
      label: 'Delete',
      icon: 'i-lucide-trash-2',
      color: 'error',
      onSelect: () => emit('delete'),
    },
  ],
]);

const selectedTab = computed({
  get: () => props.activeTab,
  set: (value: string | number) => {
    emit('update:activeTab', String(value) as OpportunityDetailTab);
  },
});
</script>

<template>
  <div class="flex flex-1 flex-col gap-4 pb-8 sm:gap-8">
    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div class="flex min-w-0 items-start gap-3">
        <UTooltip text="Back to opportunities">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            class="mt-1 mr-1 flex size-7! items-center justify-center bg-ink/5 text-ink hover:bg-ink/10 sm:mr-2"
            aria-label="Back to opportunities"
            @click="emit('back')"
          />
        </UTooltip>
        <!-- Inline so the badge follows the title's last word when it wraps. -->
        <div
          class="mt-1.5 max-w-3xl min-w-0 text-xl leading-[1.2] text-balance sm:text-2xl"
        >
          <h1 class="inline font-normal tracking-widest text-ink uppercase">
            {{ title }}
          </h1>
          <UTooltip :text="statusHint" :disabled="!statusHint">
            <span
              class="relative -top-0.5 ml-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1.25 align-middle text-[0.625rem] leading-none font-medium tracking-wider uppercase"
              :class="
                isOpen
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-ink/5 text-subtle'
              "
            >
              <span class="size-1.5 rounded-full bg-current" />
              {{ statusLabel }}
            </span>
          </UTooltip>
        </div>
      </div>

      <!-- Phones: the section select and the menu share a row, the toolbar wraps below. -->
      <div
        class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-5 sm:flex"
      >
        <USelect
          v-model="selectedTab"
          :items="tabItems"
          :leading-icon="tabIcons[activeTab]"
          aria-label="Opportunity section"
          class="w-full sm:hidden"
          :ui="{
            ...filterSelectUi,
            base: 'h-11 w-full rounded-full border-0 bg-ink/5 ps-11 pe-11 text-sm font-medium text-ink ring-0 hover:bg-ink/15 focus-visible:ring-1 focus-visible:ring-line-strong',
            leading: 'ps-5',
            trailing: 'pe-5',
          }"
        />
        <UTabs
          v-model="selectedTab"
          :items="tabItems"
          :content="false"
          color="neutral"
          variant="pill"
          size="lg"
          :ui="{
            root: 'items-start w-fit max-w-full',
            list: 'bg-surface w-fit max-w-full rounded-lg p-1 overflow-x-auto',
            indicator: 'bg-raised',
            trigger:
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0 shrink-0',
          }"
          class="hidden sm:mr-auto sm:flex"
        />
        <div
          v-if="$slots.toolbar"
          class="col-span-2 row-start-2 w-full sm:w-auto"
        >
          <slot name="toolbar" />
        </div>
        <UDropdownMenu :items="actions" :content="{ align: 'end' }">
          <UButton
            icon="i-mdi-dots-vertical"
            color="neutral"
            aria-label="Opportunity actions"
            :ui="{ leadingIcon: 'size-5' }"
            class="flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
          />
        </UDropdownMenu>
      </div>
    </div>

    <div class="flex min-h-0 flex-1 flex-col">
      <slot />
    </div>
  </div>
</template>
