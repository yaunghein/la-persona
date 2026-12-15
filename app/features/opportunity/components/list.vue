<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import {
  APPLICATION_STATUS_LABELS,
  type MyApplicationSummary,
  type OpportunitySummary,
} from '~~/shared/contracts/opportunity';

type ListTab = 'open' | 'closed' | 'browse' | 'mine';

const props = defineProps<{
  opportunities: OpportunitySummary[];
  /** Members only: their applications in this community. */
  applications: MyApplicationSummary[];
  /** Shown when an opportunity has no company of its own. */
  communityName: string;
  /** The community's zone, which deadlines and interview times are shown in. */
  timeZone: string;
  infoItems: { icon: string; title: string; description: string }[];
  canManage?: boolean;
  loading?: boolean;
}>();

const tab = defineModel<ListTab>('tab', { required: true });

const emit = defineEmits<{
  create: [];
  open: [opportunityId: string];
}>();

const searchQuery = ref('');
const page = useQueryPage();
const itemsPerPage = 6;
const { siblingCount, showEdges } = usePaginationWindow();
const isInfoOpen = ref(false);

const tabItems = computed<TabsItem[]>(() =>
  props.canManage
    ? [
        { label: 'Open', value: 'open' },
        { label: 'Closed', value: 'closed' },
      ]
    : [
        { label: 'Explore', value: 'browse' },
        { label: 'My Applications', value: 'mine' },
      ]
);

const selectedTab = computed({
  get: () => tab.value,
  set: (value: string | number) => {
    tab.value = value as ListTab;
  },
});

type Card = {
  opportunity: OpportunitySummary;
  application: MyApplicationSummary | null;
};

const cards = computed<Card[]>(() => {
  if (tab.value === 'mine') {
    return props.applications.map((application) => ({
      opportunity: application.opportunity,
      application,
    }));
  }
  const rows =
    tab.value === 'open'
      ? props.opportunities.filter((item) => !item.closedReason)
      : tab.value === 'closed'
        ? props.opportunities.filter((item) => item.closedReason)
        : props.opportunities;
  return rows.map((opportunity) => ({ opportunity, application: null }));
});

const filteredCards = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return cards.value;
  return cards.value.filter(({ opportunity }) =>
    [
      opportunity.title,
      opportunity.companyName ?? '',
      opportunity.location ?? '',
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  );
});

const total = computed(() => filteredCards.value.length);
const pagedCards = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredCards.value.slice(start, start + itemsPerPage);
});

const emptyState = computed(() => {
  if (searchQuery.value.trim()) {
    return {
      icon: 'i-lucide-search',
      title: 'Nothing matches that search\u00a0yet',
      description: 'Try another word, or browse everything that’s\u00a0open.',
    };
  }
  if (tab.value === 'closed') {
    return {
      icon: 'i-lucide-archive',
      title: 'Nothing closed yet',
      description:
        'Opportunities you close, or that reach their deadline, rest\u00a0here.',
    };
  }
  if (tab.value === 'mine') {
    return {
      icon: 'i-lucide-footprints',
      title: 'Your next step starts here',
      description:
        'When you apply for an opportunity, you can follow every step of it\u00a0here.',
    };
  }
  return props.canManage
    ? {
        icon: 'i-lucide-sparkles',
        title: 'Your first opportunity awaits',
        description:
          'Share a role, internship or gig, and help a member take their next\u00a0step.',
      }
    : {
        icon: 'i-lucide-sparkles',
        title: 'More opportunities are on the way',
        description:
          'Your community is lining up roles, internships and gigs. Check back\u00a0soon!',
      };
});

function exploreOpportunities() {
  tab.value = 'browse';
}

function setInfoOpen(value: boolean) {
  isInfoOpen.value = value;
}

function clearSearch() {
  searchQuery.value = '';
}

watch([searchQuery, tab], () => {
  page.value = 1;
});

function companyLine(opportunity: OpportunitySummary) {
  return opportunity.companyName || props.communityName;
}

function badge({ opportunity, application }: Card) {
  const status = application?.status ?? opportunity.myApplication?.status;
  if (status) {
    return {
      label: APPLICATION_STATUS_LABELS[status],
      positive: isHopefulStatus(status),
    };
  }
  return {
    label: opportunityStatusLabel(opportunity.closedReason),
    positive: !opportunity.closedReason,
  };
}

function managerStats(opportunity: OpportunitySummary) {
  const applications = opportunity.stats?.applications ?? 0;
  const views = opportunity.stats?.views ?? 0;
  return [
    {
      label: applications === 1 ? 'Application' : 'Applications',
      value: applications,
    },
    { label: 'Views', value: views },
  ];
}

function footerLabel({ opportunity, application }: Card) {
  if (application?.status === 'interview' && application.interview) {
    return `Interview • ${interviewTimeLabel(application.interview.at, props.timeZone)}`;
  }
  if (opportunity.closedReason)
    return opportunityClosedExplanation(opportunity);
  return (
    deadlineLabel(opportunity.deadline, props.timeZone) ??
    postedAgoLabel(opportunity.createdAt)
  );
}
</script>

<template>
  <div
    class="flex flex-col"
    :class="!loading && !pagedCards.length ? 'flex-1' : 'pb-8 sm:pb-0'"
  >
    <div class="flex flex-col gap-5 pt-2 sm:gap-8 sm:pt-0">
      <div
        class="flex flex-col gap-4 sm:min-h-10 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-3">
          <h1
            class="text-xl leading-tight font-normal tracking-widest text-ink uppercase sm:text-2xl"
          >
            Opportunities
          </h1>
          <UTooltip text="What are opportunities?">
            <UButton
              icon="i-material-symbols:info-outline"
              color="neutral"
              variant="ghost"
              class="size-5 cursor-pointer p-0 text-ink hover:bg-transparent"
              aria-label="What are opportunities?"
              @click="setInfoOpen(true)"
            />
          </UTooltip>
        </div>

        <UButton
          v-if="canManage && (loading || opportunities.length)"
          label="Share an Opportunity"
          leading-icon="i-lucide-megaphone"
          color="neutral"
          class="fixed bottom-6 left-1/2 z-10 h-10 w-fit -translate-x-1/2 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse shadow-lg hover:bg-ink/90 sm:static sm:translate-x-0 sm:shadow-none"
          @click="emit('create')"
        />
      </div>

      <div class="flex flex-col gap-4 sm:gap-6">
        <UInput
          v-model="searchQuery"
          placeholder="Search Opportunities"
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

    <div
      v-if="loading"
      class="grid grid-cols-1 gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <USkeleton
        v-for="index in 3"
        :key="index"
        class="h-52 w-full rounded-xl"
      />
    </div>

    <div
      v-else-if="!pagedCards.length"
      class="flex flex-1 flex-col items-center justify-center gap-4 pt-20 pb-44 text-center sm:pb-48"
    >
      <div
        class="mb-2 flex size-16 items-center justify-center rounded-full bg-raised"
      >
        <UIcon :name="emptyState.icon" class="size-7 text-ink" />
      </div>
      <h2 class="text-base font-medium tracking-widest text-ink uppercase">
        {{ emptyState.title }}
      </h2>
      <p
        v-if="emptyState.description"
        class="max-w-md text-sm leading-relaxed text-muted"
      >
        {{ emptyState.description }}
      </p>
      <div class="mt-2 flex items-center gap-2">
        <UButton
          v-if="searchQuery.trim()"
          label="Clear search"
          color="neutral"
          variant="ghost"
          class="h-10 rounded-full px-5 text-sm"
          @click="clearSearch"
        />
        <UButton
          v-if="tab === 'mine' && !searchQuery.trim()"
          label="Explore Opportunities"
          leading-icon="i-lucide-compass"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="exploreOpportunities"
        />
        <UButton
          v-if="canManage && tab === 'open'"
          label="Share an Opportunity"
          leading-icon="i-lucide-megaphone"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>
    </div>

    <div
      v-else
      class="grid grid-cols-1 content-start gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <article
        v-for="card in pagedCards"
        :key="card.opportunity.id"
        class="flex w-full cursor-pointer flex-col rounded-xl bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        tabindex="0"
        @click="emit('open', card.opportunity.id)"
        @keydown.enter.prevent="emit('open', card.opportunity.id)"
        @keydown.space.prevent="emit('open', card.opportunity.id)"
      >
        <div class="flex flex-1 flex-col gap-8 p-5 sm:p-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <UAvatar
                width="80"
                height="80"
                v-if="card.opportunity.companyLogoUrl"
                :src="card.opportunity.companyLogoUrl"
                :alt="card.opportunity.companyName ?? ''"
                :ui="{ root: 'mt-0.5 size-10 shrink-0 rounded-md bg-raised' }"
              />
              <div class="min-w-0 space-y-1">
                <h2
                  class="line-clamp-2 text-xl leading-snug font-medium text-ink"
                >
                  {{ card.opportunity.title }}
                </h2>
                <p class="truncate text-sm text-subtle">
                  {{ companyLine(card.opportunity) }}
                </p>
              </div>
            </div>
            <span
              class="-mt-3 -mr-3 inline-flex shrink-0 items-center gap-1.5 rounded-sm sm:-mt-2 sm:-mr-2 px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider uppercase"
              :class="
                badge(card).positive
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-ink/5 text-subtle'
              "
            >
              <span class="size-1.5 rounded-full bg-current" />
              {{ badge(card).label }}
            </span>
          </div>

          <dl v-if="canManage" class="mt-auto flex">
            <div
              v-for="stat in managerStats(card.opportunity)"
              :key="stat.label"
              class="relative flex min-w-0 flex-1 flex-col-reverse gap-2 px-3 not-first:before:absolute not-first:before:top-1/2 not-first:before:left-0 not-first:before:h-6 not-first:before:w-px not-first:before:-translate-y-1/2 not-first:before:bg-raised first:pl-0 last:pr-0"
            >
              <dt class="truncate text-sm leading-none text-muted">
                {{ stat.label }}
              </dt>
              <dd
                class="flex h-6 items-end text-2xl leading-none text-ink tabular-nums"
              >
                {{ stat.value }}
              </dd>
            </div>
          </dl>

          <ul v-else class="mt-auto flex flex-wrap gap-1.5">
            <li
              v-for="fact in opportunityFacts(card.opportunity)"
              :key="fact"
              class="rounded-full bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink"
            >
              {{ fact }}
            </li>
          </ul>
        </div>

        <div
          class="flex min-h-12 items-center gap-3 border-t border-raised px-5 py-3 sm:px-4"
        >
          <p class="min-w-0 truncate text-sm text-muted">
            {{ footerLabel(card) }}
          </p>
        </div>
      </article>
    </div>

    <div
      v-if="pagedCards.length"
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
    title="What are opportunities?"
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
            class="text-lg leading-tight font-medium tracking-widest text-ink uppercase sm:text-xl"
          >
            {{
              canManage ? 'Open doors for members' : 'Grow with your community'
            }}
          </h3>
          <p class="text-sm leading-relaxed text-subtle">
            {{
              canManage
                ? 'Share roles, internships and gigs, and watch your members grow. They apply with their community\u00a0card.'
                : 'Roles, internships and gigs, handpicked by your community’s organizers for people like\u00a0you.'
            }}
          </p>
        </div>

        <div>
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
            label="Got It"
            color="neutral"
            class="h-10 justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="setInfoOpen(false)"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
