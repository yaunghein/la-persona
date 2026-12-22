<script setup lang="ts">
import type { DropdownMenuItem, TableColumn, TabsItem } from '@nuxt/ui';
import type {
  CommunityMember,
  CommunityMembersData,
  CommunityMembersTab,
} from '~~/shared/contracts/organization';
import {
  formatCommunityRole,
  type CommunityAssignableRole,
} from '~~/shared/permissions/organization';

const props = defineProps<{
  data: CommunityMembersData;
  loading?: boolean;
}>();

const emit = defineEmits<{
  invite: [];
  export: [];
  remove: [member: CommunityMember];
  resend: [member: CommunityMember];
  reject: [member: CommunityMember];
  changeRole: [member: CommunityMember, role: CommunityAssignableRole];
}>();

const searchQuery = ref('');
const activeTab = useQueryState<CommunityMembersTab>('tab', 'all', {
  push: true,
  values: ['all', 'active', 'pending'],
});
const roleFilter = useQueryState<string>('role', '');
const ALL_ROLES = '__all__';
const selectedRole = computed({
  get: () => roleFilter.value || ALL_ROLES,
  set: (value: string) => {
    roleFilter.value = value === ALL_ROLES ? '' : value;
  },
});
const roleItems = computed(() =>
  props.data.roleOptions.map((option) => ({
    label: option.label,
    value: option.value || ALL_ROLES,
  }))
);
const page = useQueryPage();
const itemsPerPage = 10;
const { siblingCount, showEdges } = usePaginationWindow();
const isInfoOpen = ref(false);
// In the URL so refreshes and shared links open the profile.
const memberParam = useQueryState<string>('member', '');
// Kept after closing, so the profile doesn't empty while it slides out.
const shownMemberId = ref('');
watch(
  memberParam,
  (id) => {
    if (id) shownMemberId.value = id;
  },
  { immediate: true }
);
// Follows refetches (e.g. a role change).
const selectedMember = computed(
  () =>
    props.data.members.find((item) => item.id === shownMemberId.value) ?? null
);
const isProfileOpen = computed({
  get: () => !!memberParam.value && !!selectedMember.value,
  set: (open) => {
    if (!open) memberParam.value = '';
  },
});

const tabCounts = computed(() => {
  const members = props.data.members;
  return {
    all: members.length,
    active: members.filter((m) => m.status === 'active').length,
    pending: members.filter((m) => m.status === 'pending').length,
  };
});

const isSmUp = useMediaQuery('(min-width: 640px)');

const tabItems = computed<TabsItem[]>(() => {
  const counts = tabCounts.value;
  if (isSmUp.value) {
    return [
      { label: `All People (${counts.all})`, value: 'all' },
      { label: `Active (${counts.active})`, value: 'active' },
      { label: `Pending (${counts.pending})`, value: 'pending' },
    ];
  }

  return [
    { label: `All (${counts.all})`, value: 'all' },
    { label: `Active (${counts.active})`, value: 'active' },
    { label: `Pending (${counts.pending})`, value: 'pending' },
  ];
});

const selectedTab = computed({
  get: () => activeTab.value,
  set: (value: string | number) => {
    activeTab.value = String(value) as CommunityMembersTab;
  },
});

const filteredMembers = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();

  return props.data.members.filter((member) => {
    if (activeTab.value !== 'all' && member.status !== activeTab.value) {
      return false;
    }
    if (roleFilter.value && member.memberRole !== roleFilter.value) {
      return false;
    }

    if (!query) return true;

    return (
      member.name.toLowerCase().includes(query) ||
      member.role.toLowerCase().includes(query) ||
      formatCommunityRole(member.memberRole).toLowerCase().includes(query) ||
      member.company.toLowerCase().includes(query) ||
      member.status.toLowerCase().includes(query) ||
      (member.email || '').toLowerCase().includes(query)
    );
  });
});

const total = computed(() => filteredMembers.value.length);
const pagedMembers = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredMembers.value.slice(start, start + itemsPerPage);
});

watch([searchQuery, activeTab, roleFilter], () => {
  page.value = 1;
});

watch(filteredMembers, () => {
  const maxPage = Math.max(1, Math.ceil(total.value / itemsPerPage));
  if (total.value > 0 && page.value > maxPage) page.value = maxPage;
});

const columns: TableColumn<CommunityMember>[] = [
  { accessorKey: 'name', header: 'NAME' },
  { accessorKey: 'memberRole', header: 'ROLE' },
  { accessorKey: 'company', header: 'COMPANY' },
  { accessorKey: 'connections', header: 'CONNECTIONS' },
  { id: 'events', header: 'EVENTS' },
  { accessorKey: 'status', header: 'STATUS' },
  {
    id: 'actions',
    header: '',
    meta: { class: { th: STICKY_ACTIONS_CELL, td: STICKY_ACTIONS_CELL } },
  },
];

function getActionItems(member: CommunityMember): DropdownMenuItem[][] {
  if (member.status === 'pending' || member.kind === 'invitation') {
    return [
      [
        {
          label: 'View invite',
          icon: 'i-lucide-user',
          onSelect: () => openProfile(member),
        },
        // Organizer invites come from Thakhin, so only member and volunteer invites resend here.
        ...(member.memberRole === 'admin'
          ? []
          : [
              {
                label: 'Resend invite',
                icon: 'i-lucide-send',
                onSelect: () => emit('resend', member),
              },
            ]),
        {
          label: 'Cancel',
          icon: 'i-lucide-x',
          color: 'error',
          onSelect: () => emit('reject', member),
        },
      ],
    ];
  }

  return [
    [
      {
        label: 'View profile',
        icon: 'i-lucide-user',
        onSelect: () => openProfile(member),
      },
      ...roleActionItems(member),
      {
        label: 'Remove',
        icon: 'i-lucide-user-minus',
        color: 'error',
        onSelect: () => emit('remove', member),
      },
    ],
  ];
}

const roleActions: {
  role: CommunityAssignableRole;
  label: string;
  icon: string;
}[] = [
  { role: 'participant', label: 'Make participant', icon: 'i-lucide-ticket' },
  { role: 'member', label: 'Make member', icon: 'i-lucide-user' },
  { role: 'volunteer', label: 'Make volunteer', icon: 'i-lucide-scan-line' },
];

// Organizers are managed in Thakhin, so they get no role actions here.
function roleActionItems(member: CommunityMember): DropdownMenuItem[] {
  if (member.memberRole === 'admin') return [];
  return roleActions
    .filter((action) => action.role !== member.memberRole)
    .map((action) => ({
      label: action.label,
      icon: action.icon,
      onSelect: () => emit('changeRole', member, action.role),
    }));
}

function openProfile(member: CommunityMember) {
  memberParam.value = member.id;
}

function openInfo() {
  isInfoOpen.value = true;
}

function closeInfo() {
  isInfoOpen.value = false;
}
</script>

<template>
  <div class="flex flex-col pb-18 sm:pb-0">
    <div class="flex flex-col gap-8 pt-2 sm:pt-0">
      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-3">
          <h1
            class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
          >
            {{ data.title }}
          </h1>
          <UTooltip text="Who's in People?">
            <UButton
              icon="i-material-symbols:info-outline"
              color="neutral"
              variant="ghost"
              class="size-5 cursor-pointer p-0 text-ink hover:bg-transparent"
              aria-label="Who's in People?"
              @click="openInfo"
            />
          </UTooltip>
        </div>

        <div
          class="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 sm:static sm:translate-x-0 flex items-center gap-2"
        >
          <UButton
            label="Invite Member"
            leading-icon="i-lucide-plus"
            color="neutral"
            class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse shadow-lg hover:bg-ink/90 sm:shadow-none"
            @click="emit('invite')"
          />
          <UTooltip v-if="data.members.length" text="Export people">
            <UButton
              icon="i-material-symbols:download-sharp"
              color="neutral"
              class="h-10 cursor-pointer rounded-full bg-raised px-5 text-ink shadow-lg hover:bg-line sm:shadow-none"
              aria-label="Export people"
              @click="emit('export')"
            />
          </UTooltip>
        </div>
      </div>

      <div class="flex flex-col gap-6">
        <UInput
          v-model="searchQuery"
          :placeholder="data.searchPlaceholder"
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

        <div
          class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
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
                'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-sm px-4 py-2.5 grow-0 whitespace-nowrap text-center sm:text-left w-full sm:w-fit',
            }"
          />
          <USelect
            v-model="selectedRole"
            :items="roleItems"
            value-key="value"
            leading-icon="i-lucide-user-round"
            aria-label="Filter by role"
            class="w-full sm:w-48"
            :ui="filterSelectUi"
          />
        </div>
      </div>
    </div>

    <div v-if="loading" class="flex flex-col gap-2 pt-2 pb-6">
      <USkeleton v-for="i in 6" :key="i" class="h-16 w-full rounded-md" />
    </div>
    <div v-else class="shrink-0 pt-2 pb-6">
      <UTable
        :data="pagedMembers"
        :columns="columns"
        :ui="{
          base: 'w-full min-w-225',
          th: 'px-4 py-4 border-b border-raised text-xs font-medium tracking-wide uppercase text-ink',
          td: 'px-4 py-4 border-b border-raised text-sm',
          tr: 'bg-transparent cursor-pointer hover:bg-raised/50',
          empty: 'py-16 text-center text-sm text-muted',
        }"
        class="hide-scrollbar w-full"
        @select="(_event, row) => openProfile(row.original)"
      >
        <template #name-cell="{ row }">
          <div class="flex items-center gap-3">
            <UAvatar
              width="72"
              height="72"
              :src="
                resolveObjectStorageUrl(row.original.avatarUrl) || undefined
              "
              :alt="row.original.name"
              icon="i-lucide-user"
              class="shrink-0"
              :ui="{ root: 'size-9 bg-raised', icon: 'size-4 text-subtle' }"
            />
            <div class="flex min-w-0 flex-col gap-0.5">
              <!-- Lowercase first: CSS capitalize alone leaves ALL-CAPS text untouched -->
              <span
                class="font-medium text-ink"
                :class="{ capitalize: !row.original.name.includes('@') }"
              >
                {{ row.original.name.toLowerCase() }}
              </span>
              <span class="text-sm text-subtle capitalize">{{
                row.original.role.toLowerCase()
              }}</span>
            </div>
          </div>
        </template>
        <template #memberRole-cell="{ row }">
          <span
            :class="
              row.original.memberRole === 'member' ||
              row.original.memberRole === 'participant'
                ? 'text-subtle'
                : 'text-ink'
            "
          >
            {{ formatCommunityRole(row.original.memberRole) }}
          </span>
        </template>
        <template #company-cell="{ row }">
          <span class="text-subtle capitalize">{{
            row.original.company.toLowerCase()
          }}</span>
        </template>
        <template #connections-cell="{ row }">
          <span class="text-subtle">{{ row.original.connections }}</span>
        </template>
        <template #events-cell="{ row }">
          <span class="text-subtle"
            >{{ row.original.eventsAttended }} attended</span
          >
        </template>
        <template #status-cell="{ row }">
          <span
            :class="
              row.original.status === 'active' ? 'text-ink' : 'text-subtle'
            "
          >
            {{ row.original.status === 'active' ? 'Active' : 'Pending' }}
          </span>
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu :items="getActionItems(row.original)">
            <UTooltip :text="`Actions for ${row.original.name}`">
              <UButton
                size="xl"
                icon="i-mdi-dots-vertical"
                color="neutral"
                variant="ghost"
                class="text-muted"
                :aria-label="`Actions for ${row.original.name}`"
              />
            </UTooltip>
          </UDropdownMenu>
        </template>
      </UTable>
    </div>

    <div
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
  </div>

  <UModal
    v-model:open="isInfoOpen"
    title="Who's in People?"
    :ui="{
      content: 'sm:max-w-[480px] rounded-lg bg-surface',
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
            Grow your community
          </h3>
          <p class="text-sm leading-relaxed text-subtle">
            Invite people, track participation, and manage who belongs in your
            community.
          </p>
        </div>

        <div class="space-y-0">
          <div
            v-for="(item, index) in data.infoItems"
            :key="item.title"
            class="py-3 sm:py-3.5"
            :class="
              index < data.infoItems.length - 1 ? 'border-b border-line' : ''
            "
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

  <OrganizationMemberProfileSlideover
    v-model:open="isProfileOpen"
    :member="selectedMember"
    @remove="emit('remove', $event)"
    @reject="emit('reject', $event)"
    @change-role="(member, role) => emit('changeRole', member, role)"
  />
</template>
