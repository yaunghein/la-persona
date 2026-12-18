<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui';
import type { Cell } from '@tanstack/vue-table';
import {
  attendeeStatusLabel,
  compareCheckedInDesc,
  isAwaitingReview,
  type EventAttendee,
  type EventFormat,
} from '~~/shared/contracts/event';

const props = defineProps<{
  attendees: EventAttendee[];
  format: EventFormat;
  allowApprove?: boolean;
  /** Organizers manage and attach labels; volunteers only see them. */
  canManageLabels?: boolean;
  /** Organizers download the guest list. Volunteers do not see the button. */
  canExport?: boolean;
}>();

const emit = defineEmits<{
  select: [attendee: EventAttendee];
  approve: [attendee: EventAttendee];
  decline: [attendee: EventAttendee];
  export: [];
}>();

type AttendeeTab =
  | 'all'
  | 'pending'
  | 'waitlisted'
  | 'registered'
  | 'checked_in'
  | 'declined'
  | 'walk_in'
  | 'no_email';

const toast = useToast();
const { organizationSlug } = useOrganizationSlug();
const { data: labels } = useAttendeeLabelsQuery(organizationSlug);
const { mutate: replaceLabels } = useReplaceRegistrationLabelsMutation();

const searchQuery = ref('');
const activeTab = ref<AttendeeTab>('all');
const selectedLabelIds = ref<string[]>([]);
const isGrouped = ref(false);
const isLabelsOpen = ref(false);
const page = useQueryPage();
const itemsPerPage = 10;
const { siblingCount, showEdges } = usePaginationWindow();

const tabCounts = computed(() => ({
  all: props.attendees.length,
  pending: props.attendees.filter((a) => a.status === 'pending').length,
  waitlisted: props.attendees.filter((a) => a.status === 'waitlisted').length,
  registered: props.attendees.filter((a) => a.status === 'registered').length,
  checkedIn: props.attendees.filter((a) => a.status === 'checked_in').length,
  declined: props.attendees.filter((a) => a.status === 'declined').length,
  walkIn: props.attendees.filter((a) => a.isWalkIn).length,
  noEmail: props.attendees.filter((a) => !a.hasEmail).length,
}));

const tabs = computed(() => [
  { label: `Total (${tabCounts.value.all})`, value: 'all' as const },
  {
    label: `Pending (${tabCounts.value.pending})`,
    value: 'pending' as const,
  },
  // Only events that ever had a waitlist have anyone here.
  ...(tabCounts.value.waitlisted
    ? [
        {
          label: `Waitlist (${tabCounts.value.waitlisted})`,
          value: 'waitlisted' as const,
        },
      ]
    : []),
  {
    label: `Registered (${tabCounts.value.registered})`,
    value: 'registered' as const,
  },
  {
    label: `${props.format === 'online' ? 'Joined' : 'Checked-in'} (${tabCounts.value.checkedIn})`,
    value: 'checked_in' as const,
  },
  // Only events that ever needed approval have anyone here.
  ...(tabCounts.value.declined
    ? [
        {
          label: `Declined (${tabCounts.value.declined})`,
          value: 'declined' as const,
        },
      ]
    : []),
  {
    label: `Walk-in (${tabCounts.value.walkIn})`,
    value: 'walk_in' as const,
  },
  {
    label: `No Email (${tabCounts.value.noEmail})`,
    value: 'no_email' as const,
  },
]);

const filteredAttendees = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();

  const matches = props.attendees.filter((attendee) => {
    if (activeTab.value === 'no_email') {
      if (attendee.hasEmail) return false;
    } else if (activeTab.value === 'walk_in') {
      if (!attendee.isWalkIn) return false;
    } else if (
      activeTab.value !== 'all' &&
      attendee.status !== activeTab.value
    ) {
      return false;
    }

    if (
      selectedLabelIds.value.length &&
      !attendee.labels.some((label) =>
        selectedLabelIds.value.includes(label.id)
      )
    ) {
      return false;
    }

    if (!query) return true;

    return (
      attendee.name.toLowerCase().includes(query) ||
      attendee.role.toLowerCase().includes(query) ||
      attendee.company.toLowerCase().includes(query) ||
      attendeeStatusLabel(attendee, props.format)
        .toLowerCase()
        .includes(query) ||
      (attendee.email || '').toLowerCase().includes(query) ||
      (!attendee.hasEmail && 'no email'.includes(query)) ||
      (attendee.isWalkIn && 'walk-in'.includes(query))
    );
  });

  if (activeTab.value === 'checked_in') {
    matches.sort(compareCheckedInDesc);
  }
  // Longest wait first, so the organizer can give freed seats in order.
  if (activeTab.value === 'waitlisted') {
    matches.sort((a, b) =>
      (a.registeredAt ?? '').localeCompare(b.registeredAt ?? '')
    );
  }
  return matches;
});

const total = computed(() => filteredAttendees.value.length);
const pagedAttendees = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredAttendees.value.slice(start, start + itemsPerPage);
});

type AttendeeRow = LabelGroupRow<EventAttendee>;

const collapsedGroupKeys = ref<string[]>([]);

const rows = computed<AttendeeRow[]>(() => {
  if (!isGrouped.value) {
    return pagedAttendees.value.map((item) => ({ key: item.id, item }));
  }
  const groupLabels = (labels.value ?? []).filter(
    (label) =>
      !selectedLabelIds.value.length ||
      selectedLabelIds.value.includes(label.id)
  );
  return labelGroupRows(
    groupByLabel(filteredAttendees.value, groupLabels),
    collapsedGroupKeys.value
  );
});

function toggleGrouping() {
  isGrouped.value = !isGrouped.value;
}

function toggleGroup(key: string) {
  collapsedGroupKeys.value = collapsedGroupKeys.value.includes(key)
    ? collapsedGroupKeys.value.filter((item) => item !== key)
    : [...collapsedGroupKeys.value, key];
}

watch([searchQuery, activeTab, selectedLabelIds], () => {
  page.value = 1;
});

watch(filteredAttendees, () => {
  const maxPage = Math.max(1, Math.ceil(total.value / itemsPerPage));
  if (total.value > 0 && page.value > maxPage) page.value = maxPage;
});

const hiddenOnGroupRow = {
  class: {
    td: (cell: Cell<AttendeeRow, unknown>) =>
      cell.row.original.group ? 'hidden' : '',
  },
};

const columns: TableColumn<AttendeeRow>[] = [
  {
    id: 'name',
    header: 'NAME',
    meta: {
      // A group header row is one cell spanning the whole table.
      colspan: {
        td: (cell: Cell<AttendeeRow, unknown>) =>
          cell.row.original.group ? String(cell.row.getAllCells().length) : '1',
      },
      class: {
        td: (cell: Cell<AttendeeRow, unknown>) =>
          cell.row.original.group ? 'py-2.5' : '',
      },
    },
  },
  { id: 'company', header: 'COMPANY', meta: hiddenOnGroupRow },
  { id: 'email', header: 'EMAIL', meta: hiddenOnGroupRow },
  { id: 'status', header: 'STATUS', meta: hiddenOnGroupRow },
  { id: 'labels', header: 'LABELS', meta: hiddenOnGroupRow },
  {
    id: 'actions',
    header: '',
    meta: {
      class: {
        th: STICKY_ACTIONS_CELL,
        td: (cell: Cell<AttendeeRow, unknown>) =>
          cell.row.original.group ? 'hidden' : STICKY_ACTIONS_CELL,
      },
    },
  },
];

function toggleLabel(
  attendee: EventAttendee,
  labelId: string,
  isChecked: boolean
) {
  const current = attendee.labels.map((label) => label.id);
  replaceLabels(
    {
      registrationId: attendee.id,
      labelIds: isChecked
        ? [...current, labelId]
        : current.filter((id) => id !== labelId),
    },
    {
      onError: (error) =>
        toast.add({
          title: 'Could not update labels',
          description: apiErrorMessage(error),
          color: 'error',
        }),
    }
  );
}

function getActionItems(attendee: EventAttendee): DropdownMenuItem[][] {
  const items: DropdownMenuItem[] = [
    {
      label: 'View profile',
      icon: 'i-lucide-user',
      onSelect: () => emit('select', attendee),
    },
  ];

  if (isAwaitingReview(attendee.status) && props.allowApprove !== false) {
    items.push(
      {
        label: 'Approve',
        icon: 'i-lucide-check',
        onSelect: () => emit('approve', attendee),
      },
      {
        label: 'Decline',
        icon: 'i-lucide-x',
        onSelect: () => emit('decline', attendee),
      }
    );
  }

  if (props.canManageLabels && labels.value?.length) {
    items.push({
      label: 'Labels',
      icon: 'i-lucide-tag',
      children: labels.value.map((label) => ({
        label: label.name,
        type: 'checkbox' as const,
        checked: attendee.labels.some((item) => item.id === label.id),
        onUpdateChecked: (isChecked: boolean) =>
          toggleLabel(attendee, label.id, isChecked),
        // Keep the menu open so several labels can be toggled in a row.
        onSelect: (event: Event) => event.preventDefault(),
        slot: 'label-item' as const,
        labelColor: label.color,
      })),
    });
  }

  return [items];
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col gap-6">
      <UInput
        v-model="searchQuery"
        placeholder="Search members by name, keywords, or role"
        trailing-icon="i-lucide-search"
        color="neutral"
        variant="soft"
        class="w-full"
        :ui="{
          base: 'h-10 rounded-full border-0 bg-raised px-5 text-sm font-medium text-ink ring-0 placeholder:text-subtle focus-visible:ring-0',
          trailing: 'pe-4',
          trailingIcon: 'size-4 text-subtle',
        }"
      />

      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex gap-8 overflow-x-auto px-5">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            class="shrink-0 cursor-pointer border-b pb-1 text-sm font-medium leading-5 whitespace-nowrap transition-colors"
            :class="
              activeTab === tab.value
                ? 'border-ink text-ink'
                : 'border-transparent text-subtle hover:text-ink'
            "
            @click="activeTab = tab.value"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="flex items-center gap-2">
          <UTooltip text="Filter by label">
            <UiLabelSelect
              v-model="selectedLabelIds"
              :labels="labels ?? []"
              placeholder="All labels"
              :manageable="canManageLabels"
              aria-label="Filter by label"
              class="min-w-0 flex-1 sm:w-52 sm:flex-none"
              :ui="filterSelectUi"
              @manage="isLabelsOpen = true"
            />
          </UTooltip>
          <UTooltip text="Group by label">
            <UButton
              icon="i-lucide-rows-3"
              label="Group"
              color="neutral"
              class="h-9 shrink-0 cursor-pointer gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink hover:bg-ink/15"
              :ui="{ leadingIcon: 'size-4' }"
              :class="isGrouped ? 'bg-ink/15' : 'bg-ink/5'"
              :aria-pressed="isGrouped"
              aria-label="Group by label"
              @click="toggleGrouping"
            />
          </UTooltip>
          <UTooltip v-if="canExport" text="Export registered attendees">
            <UButton
              icon="i-lucide-download"
              color="neutral"
              class="flex h-9 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
              :ui="{ leadingIcon: 'size-4' }"
              aria-label="Export registered attendees"
              @click="emit('export')"
            />
          </UTooltip>
        </div>
      </div>
    </div>

    <div class="shrink-0 pt-2 pb-6">
      <UTable
        :data="rows"
        :columns="columns"
        :meta="{
          class: {
            tr: (row) =>
              row.original.group
                ? 'bg-raised/40'
                : 'cursor-pointer hover:bg-raised/50',
          },
        }"
        :ui="{
          base: 'w-full min-w-200',
          th: 'px-4 py-4 border-b border-raised text-xs font-medium tracking-wide uppercase text-ink',
          td: 'px-4 py-4 border-b border-raised text-sm',
          tr: 'bg-transparent',
          empty: 'py-16 text-center text-sm text-muted',
        }"
        class="hide-scrollbar w-full"
        @select="
          (_event, row) => {
            if (row.original.item) emit('select', row.original.item);
          }
        "
      >
        <template #name-cell="{ row }">
          <UiLabelGroupHeader
            v-if="row.original.group"
            :label="row.original.group.label"
            :count="row.original.group.items.length"
            :collapsed="collapsedGroupKeys.includes(row.original.key)"
            @toggle="toggleGroup(row.original.key)"
          />
          <div v-else class="flex items-center gap-3">
            <UAvatar
              width="72"
              height="72"
              :src="
                resolveObjectStorageUrl(row.original.item.avatarUrl) ||
                undefined
              "
              :alt="row.original.item.name"
              icon="i-lucide-user"
              class="shrink-0"
              :ui="{ root: 'size-9 bg-raised', icon: 'size-4 text-subtle' }"
            />
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="flex items-center gap-2">
                <span class="font-medium text-ink">{{
                  row.original.item.name
                }}</span>
                <EventNoEmailBadge v-if="!row.original.item.hasEmail" />
                <EventWalkInBadge v-if="row.original.item.isWalkIn" />
              </span>
              <span class="text-xs text-subtle">{{
                row.original.item.role
              }}</span>
            </div>
          </div>
        </template>
        <template #company-cell="{ row }">
          <span v-if="row.original.item" class="text-subtle">{{
            row.original.item.company
          }}</span>
        </template>
        <template #email-cell="{ row }">
          <span v-if="row.original.item" class="text-subtle">{{
            row.original.item.email || '—'
          }}</span>
        </template>
        <template #status-cell="{ row }">
          <span v-if="row.original.item" class="text-subtle">{{
            attendeeStatusLabel(row.original.item, format)
          }}</span>
        </template>
        <template #labels-cell="{ row }">
          <UiLabelDots
            v-if="row.original.item"
            :labels="row.original.item.labels"
          />
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu
            v-if="row.original.item"
            :items="getActionItems(row.original.item)"
            :ui="{
              item: 'items-center',
              itemLeadingIcon: 'size-4',
              itemTrailingIcon: 'size-4',
            }"
          >
            <UTooltip :text="`Actions for ${row.original.item.name}`">
              <UButton
                size="xl"
                icon="i-mdi-dots-vertical"
                color="neutral"
                variant="ghost"
                class="text-muted"
                :aria-label="`Actions for ${row.original.item.name}`"
              />
            </UTooltip>
            <template #label-item-leading="{ item }">
              <span
                class="size-2.5 shrink-0 rounded-full ring-1 ring-inset ring-ink/15"
                :style="{
                  backgroundColor: (item as DropdownMenuItem).labelColor,
                }"
              />
            </template>
          </UDropdownMenu>
        </template>
      </UTable>
    </div>

    <div
      v-if="!isGrouped"
      class="flex w-full min-w-0 items-center justify-center pt-2 sm:justify-end"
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

    <EventAttendeeLabelsSlideover
      v-if="canManageLabels"
      v-model:open="isLabelsOpen"
      :organization-slug="organizationSlug"
    />
  </div>
</template>
