<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import type { CommunityEventDetailTab } from '~~/shared/contracts/event';
import type { EventBroadcastKind } from '~~/shared/contracts/event';
import type { EventPhase } from '~~/shared/utils/event-datetime';

const props = defineProps<{
  title: string;
  status: 'upcoming' | 'past';
  activeTab: CommunityEventDetailTab;
  phase: EventPhase;
  canEdit?: boolean;
  /** Online events have no door check-in, and their reminders go out on a schedule. */
  isOnline?: boolean;
}>();

const emit = defineEmits<{
  back: [];
  edit: [];
  share: [];
  'send-email': [kind: EventBroadcastKind];
  delete: [];
  'update:activeTab': [tab: CommunityEventDetailTab];
}>();

const tabItems = computed<TabsItem[]>(() => [
  { label: 'Dashboard', value: 'overview' },
  { label: 'Attendees', value: 'attendees' },
  ...(props.isOnline ? [] : [{ label: 'Check-in', value: 'check-in' }]),
]);

const eventActions = computed<DropdownMenuItem[][]>(() => [
  [
    ...(props.isOnline
      ? []
      : [
          {
            label: 'Send Reminder Email',
            icon: 'i-lucide-bell',
            disabled: props.phase === 'past',
            onSelect: () => emit('send-email', 'reminder'),
          },
        ]),
    {
      label: 'Send After-Event Email',
      icon: 'i-lucide-mail-check',
      disabled: props.phase === 'before',
      onSelect: () => emit('send-email', 'after_event'),
    },
  ],
  [
    {
      label: 'Delete Event',
      icon: 'i-lucide-trash-2',
      color: 'error',
      onSelect: () => emit('delete'),
    },
  ],
]);

const selectedTab = computed({
  get: () => props.activeTab,
  set: (value: string | number) => {
    emit('update:activeTab', String(value) as CommunityEventDetailTab);
  },
});
</script>

<template>
  <div class="flex flex-1 flex-col gap-8 pb-8">
    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div class="flex min-w-0 items-start gap-3">
        <UTooltip text="Back to events">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            class="size-7! bg-ink/5 mt-1 mr-1 sm:mr-2 text-ink hover:bg-ink/10 flex items-center justify-center"
            aria-label="Back to events"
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
          <span
            class="relative -top-0.5 ml-3 inline-block rounded-md bg-ink/10 px-2 py-1.25 align-middle text-[0.625rem] leading-none font-medium tracking-wider text-ink uppercase"
          >
            {{ status === 'upcoming' ? 'Upcoming' : 'Past' }}
          </span>
        </div>
      </div>

      <div
        class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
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
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0',
          }"
        />

        <div class="flex shrink-0 items-center gap-2">
          <UButton
            v-if="canEdit"
            label="Edit Event Details"
            leading-icon="i-lucide-pencil"
            color="neutral"
            :ui="{ leadingIcon: 'size-4' }"
            class="h-11 cursor-pointer rounded-full bg-ink/5 pr-6 pl-5 text-sm font-medium text-ink hover:bg-ink/15"
            @click="emit('edit')"
          />
          <UTooltip text="Copy event link">
            <UButton
              icon="i-lucide-link"
              color="neutral"
              aria-label="Copy event link"
              :ui="{ leadingIcon: 'size-4' }"
              class="flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
              @click="emit('share')"
            />
          </UTooltip>
          <UDropdownMenu
            v-if="canEdit"
            :items="eventActions"
            :content="{ align: 'end' }"
          >
            <UTooltip text="Event actions">
              <UButton
                icon="i-mdi-dots-vertical"
                color="neutral"
                aria-label="Event actions"
                :ui="{ leadingIcon: 'size-5' }"
                class="flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
              />
            </UTooltip>
          </UDropdownMenu>
        </div>
      </div>
    </div>

    <div class="flex min-h-0 flex-1 flex-col">
      <slot />
    </div>
  </div>
</template>
