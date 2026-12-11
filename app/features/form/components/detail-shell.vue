<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import type { FormDetailTab } from '~~/shared/contracts/form';

const props = defineProps<{
  title: string;
  statusLabel: string;
  isAccepting: boolean;
  /** Why the form is closed, when it isn't obvious from the form itself. */
  statusHint?: string;
  activeTab: FormDetailTab;
  /** Actions for the current tab, shown first in the menu. */
  tabActions?: DropdownMenuItem[];
}>();

const emit = defineEmits<{
  back: [];
  duplicate: [];
  'update:activeTab': [tab: FormDetailTab];
}>();

const tabItems: TabsItem[] = [
  { label: 'Questions', value: 'questions' },
  { label: 'Responses', value: 'responses' },
  { label: 'QRs', value: 'qr-codes' },
  { label: 'Insights', value: 'insights' },
  { label: 'Settings', value: 'settings' },
];

const tabIcons: Record<FormDetailTab, string> = {
  questions: 'i-lucide-list-checks',
  responses: 'i-lucide-inbox',
  'qr-codes': 'i-lucide-qr-code',
  insights: 'i-lucide-layout-dashboard',
  settings: 'i-lucide-settings',
};

const formActions = computed<DropdownMenuItem[][]>(() => [
  ...(props.tabActions?.length ? [props.tabActions] : []),
  [
    {
      label: 'Duplicate',
      icon: 'i-lucide-copy',
      onSelect: () => emit('duplicate'),
    },
  ],
]);

const selectedTab = computed({
  get: () => props.activeTab,
  set: (value: string | number) => {
    emit('update:activeTab', String(value) as FormDetailTab);
  },
});
</script>

<template>
  <!-- Room for the floating actions button on mobile. -->
  <div
    class="flex flex-1 flex-col gap-4 sm:gap-8 sm:pb-8"
    :class="$slots.actions ? 'pb-24' : 'pb-8'"
  >
    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div class="flex min-w-0 items-start gap-3">
        <UTooltip text="Back to forms">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            class="size-7! bg-ink/5 mt-1 mr-1 sm:mr-2 text-ink hover:bg-ink/10 flex items-center justify-center"
            aria-label="Back to forms"
            @click="emit('back')"
          />
        </UTooltip>
        <!-- Inline so the badge follows the title's last word when it wraps. -->
        <div
          class="mt-1.5 min-w-0 max-w-3xl text-xl leading-[1.2] text-balance sm:text-2xl"
        >
          <h1 class="inline font-normal tracking-widest uppercase text-ink">
            {{ title }}
          </h1>
          <UTooltip :text="statusHint" :disabled="!statusHint">
            <span
              class="relative -top-0.5 ml-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1.25 align-middle text-[0.625rem] leading-none font-medium tracking-wider uppercase"
              :class="
                isAccepting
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
          aria-label="Form section"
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
          class="col-span-2 row-start-2 flex w-full gap-3 sm:w-auto"
        >
          <slot name="toolbar" />
        </div>
        <slot name="actions" />
        <UDropdownMenu :items="formActions" :content="{ align: 'end' }">
          <UButton
            icon="i-mdi-dots-vertical"
            color="neutral"
            aria-label="Form actions"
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
