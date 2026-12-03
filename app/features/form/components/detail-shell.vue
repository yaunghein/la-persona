<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import type { FormDetailTab } from '~~/shared/contracts/form';

const props = defineProps<{
  title: string;
  statusLabel: string;
  activeTab: FormDetailTab;
  isArchived: boolean;
}>();

const emit = defineEmits<{
  back: [];
  duplicate: [];
  archive: [];
  restore: [];
  'update:activeTab': [tab: FormDetailTab];
}>();

const tabItems: TabsItem[] = [
  { label: 'Dashboard', value: 'dashboard' },
  { label: 'Responses', value: 'responses' },
  { label: 'Questions', value: 'questions' },
  { label: 'QR Codes', value: 'qr-codes' },
  { label: 'Settings', value: 'settings' },
];

const formActions = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Duplicate Form',
      icon: 'i-lucide-copy',
      onSelect: () => emit('duplicate'),
    },
  ],
  [
    props.isArchived
      ? {
          label: 'Restore Form',
          icon: 'i-lucide-archive-restore',
          onSelect: () => emit('restore'),
        }
      : {
          label: 'Archive Form',
          icon: 'i-lucide-archive',
          color: 'error' as const,
          onSelect: () => emit('archive'),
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
  <div class="flex flex-1 flex-col gap-8 pb-8">
    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
      >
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
          <div class="flex min-w-0 flex-wrap items-start gap-x-4 gap-y-2">
            <h1
              class="mt-1 max-w-124 text-xl font-normal leading-[1.2] tracking-widest uppercase text-ink sm:text-2xl"
            >
              {{ title }}
            </h1>
            <span
              class="mt-1 rounded-md bg-ink/10 px-2 py-1.25 text-[0.625rem] font-medium tracking-wider text-ink uppercase"
            >
              {{ statusLabel }}
            </span>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-2 sm:pt-1">
          <UDropdownMenu :items="formActions" :content="{ align: 'end' }">
            <UTooltip text="Form actions">
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                aria-label="Form actions"
                :ui="{ leadingIcon: 'size-4' }"
                class="h-10! w-20! cursor-pointer rounded-full p-0 text-ink flex items-center justify-center bg-ink/5 hover:bg-ink/15"
              />
            </UTooltip>
          </UDropdownMenu>
        </div>
      </div>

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
            'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-md px-4 py-2.5 grow-0 shrink-0',
          // Five tabs: scroll on phones instead of cutting the labels off.
          label: 'overflow-visible text-clip',
        }"
      />
    </div>

    <div class="flex min-h-0 flex-1 flex-col">
      <slot />
    </div>
  </div>
</template>
