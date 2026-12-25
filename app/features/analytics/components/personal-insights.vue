<script setup lang="ts">
import {
  cardHolderName,
  isOrganizationCard,
} from '~/features/card/utils/card-badge';
import { Line } from 'vue-chartjs';
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  CategoryScale,
  ArcElement,
} from 'chart.js';
import {
  OTHER_LINK_LABELS,
  SOCIAL_MEDIA_LINK_LABELS,
} from '~~/shared/constants/card-link-options';
import {
  ANALYTICS_PERIOD_OPTIONS,
  DEFAULT_ANALYTICS_PERIOD,
  analyticsPeriodDays,
  type AnalyticsPeriod,
} from '~~/shared/utils/analytics-period';
import { EMAIL_VCF_DOWNLOAD } from '~~/shared/contracts/analytics';
import { format, parseISO } from 'date-fns';
import { lineChartOptions, lineSeries } from '~/utils/line-chart';

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  CategoryScale,
  ArcElement
);

const props = defineProps<{
  orgSlug: string;
  userName?: string | null;
  workspace?: boolean;
}>();

const selectedCardId = ref('all');
const selectedPeriod = ref<AnalyticsPeriod>(DEFAULT_ANALYTICS_PERIOD);
const { data: session } = await authClient.useSession(useFetch);
const isInfoOpen = ref(false);

watch(
  () => props.orgSlug,
  () => {
    selectedCardId.value = 'all';
    selectedPeriod.value = DEFAULT_ANALYTICS_PERIOD;
  }
);

const { data: stats, isLoading } = useCardAnalyticsQuery(() => ({
  scope: props.orgSlug
    ? props.workspace
      ? { workspace: true }
      : { organizationSlug: props.orgSlug }
    : null,
  period: selectedPeriod.value,
  cardId: selectedCardId.value === 'all' ? null : selectedCardId.value,
}));

const isOwner = computed(() => stats.value?.coversAllCards === true);
const showCardFilter = computed(() => props.workspace || isOwner.value);

const { data: workspaceCards } = useWorkspaceCardsQuery({
  enabled: () => !!props.workspace,
});
const { data: organizationCards } = useOrganizationCardsQuery(
  () => props.orgSlug,
  { enabled: () => isOwner.value && !props.workspace }
);

const ownerCardItems = computed(() => {
  const cards =
    (props.workspace ? workspaceCards.value : organizationCards.value) ?? [];
  return [
    { id: 'all', label: 'All Cards' },
    ...cards.map((item) => ({
      id: item.id,
      label:
        props.workspace && isOrganizationCard(item)
          ? `${cardHolderName(item)} • ${item.organization.name}`
          : cardHolderName(item),
    })),
  ];
});
const analyticsHeading = computed(() => {
  if (showCardFilter.value && selectedCardId.value !== 'all') {
    const selectedCard = ownerCardItems.value.find(
      (item) => item.id === selectedCardId.value
    );
    return `${selectedCard?.label || 'Card'}'s Analytics`;
  }

  const displayName = props.userName || session.value?.user?.name || 'Your';
  return `${displayName}'s Analytics`;
});
const periodOptions = ANALYTICS_PERIOD_OPTIONS;

const infoItems = [
  {
    icon: 'i-lucide-eye',
    title: 'Track Total Views',
    description: 'Monitor how often your cards are being opened.',
  },
  {
    icon: 'i-lucide-share-2',
    title: 'Measure Click Behavior',
    description:
      'See social and link click-through performance for your audience.',
  },
  {
    icon: 'i-lucide-refresh-cw',
    title: 'Review Save Actions',
    description: 'Understand how users exchange contacts or save your details.',
  },
  {
    icon: 'i-lucide-filter',
    title: 'Filter by Card',
    description:
      'Start with every card, then focus on one personal or community card.',
  },
];

const totalViews = computed(
  () => stats.value?.totalStats.find((s) => s.type === 'view')?.count || 0
);
const cardSaves = computed(
  () =>
    stats.value?.totalStats.find((s) => s.type === 'save_action')?.count || 0
);
const socialTotal = computed(
  () =>
    stats.value?.totalStats.find((s) => s.type === 'social_click')?.count || 0
);
// Saves from an email link didn't come from a card view, so they stay out.
const conversionRate = computed(() =>
  totalViews.value > 0
    ? (
        ((cardSaves.value - emailVcfCount.value) / totalViews.value) *
        100
      ).toFixed(0)
    : 0
);
const socialLabelSet = new Set(
  SOCIAL_MEDIA_LINK_LABELS.map((label) => label.toLowerCase())
);
const otherLabelSet = new Set(
  OTHER_LINK_LABELS.map((label) => label.toLowerCase())
);

const exchangeCount = computed(() => {
  const actions = stats.value?.saveActions ?? [];
  // Form fills and signed-in seamless exchanges are both contact exchanges.
  return (
    Number(
      actions.find((action) => action.action === 'contact_exchange')?.count || 0
    ) +
    Number(
      actions.find((action) => action.action === 'seamless_exchange')?.count ||
        0
    )
  );
});
const vcfCount = computed(
  () =>
    stats.value?.saveActions.find((a) => a.action === 'vcf_download')?.count ||
    0
);
const emailVcfCount = computed(
  () =>
    stats.value?.saveActions.find((a) => a.action === EMAIL_VCF_DOWNLOAD)
      ?.count || 0
);
const hasDonutData = computed(
  () => exchangeCount.value > 0 || vcfCount.value > 0 || emailVcfCount.value > 0
);

const socialCountMap = computed(() => {
  const map = new Map<string, number>();
  for (const item of stats.value?.socialClicks || []) {
    const key = (item.platform || '').trim().toLowerCase();
    map.set(key, (map.get(key) || 0) + item.count);
  }
  for (const item of stats.value?.linkClicks || []) {
    const key = (item.label || '').trim().toLowerCase();
    if (!socialLabelSet.has(key)) continue;
    map.set(key, (map.get(key) || 0) + item.count);
  }
  return map;
});
const socialImageMap: Record<string, string> = {
  facebook: '/images/card/facebook.png',
  github: '/images/card/github.png',
  gmail: '/images/card/gmail.png',
  instagram: '/images/card/instagram.webp',
  line: '/images/card/line.png',
  linkedin: '/images/card/linkedin.png',
  telegram: '/images/card/telegram.png',
  tiktok: '/images/card/tiktok.png',
  viber: '/images/card/viber.png',
  whatsapp: '/images/card/whatsapp.png',
};
const socialRows = computed(() =>
  (stats.value?.socialConfiguredLabels || []).map((label) => {
    const key = label.toLowerCase();
    return {
      platform: label,
      image: socialImageMap[key] || '',
      count: socialCountMap.value.get(key) || 0,
    };
  })
);

const linkCountMap = computed(() => {
  const map = new Map<string, number>();
  for (const item of stats.value?.linkClicks || []) {
    const key = (item.label || '').trim().toLowerCase();
    map.set(key, (map.get(key) || 0) + item.count);
  }
  for (const item of stats.value?.socialClicks || []) {
    const key = (item.platform || '').trim().toLowerCase();
    if (!otherLabelSet.has(key)) continue;
    map.set(key, (map.get(key) || 0) + item.count);
  }
  return map;
});
const linkRows = computed(() =>
  (stats.value?.otherConfiguredLabels || []).map((label) => ({
    label,
    count: linkCountMap.value.get(label.toLowerCase()) || 0,
  }))
);
const hasSocialRows = computed(() => socialRows.value.length > 0);
const hasLinkRows = computed(() => linkRows.value.length > 0);

const chartColors = useChartColors();
const viewCounts = computed(
  () => stats.value?.dailyViews.map((view) => view.count) || []
);

const chartData = computed(() => ({
  labels:
    stats.value?.dailyViews.map((view) =>
      format(parseISO(view.date), 'MMM d')
    ) || [],
  datasets: [lineSeries(chartColors.value, viewCounts.value)],
}));

const chartOptions = computed(() =>
  lineChartOptions(chartColors.value, {
    y: wholeNumberYAxis(viewCounts.value),
    tooltipLabel: (value) => `Views: ${value}`,
  })
);

function openInfo() {
  isInfoOpen.value = true;
}
</script>

<template>
  <div v-if="isLoading" class="flex flex-col gap-4">
    <USkeleton class="h-8 w-64 rounded-md" />
    <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
      <USkeleton v-for="i in 4" :key="i" class="h-32 rounded-lg" />
    </div>
    <USkeleton class="h-80 w-full rounded-lg" />
  </div>
  <div v-else class="space-y-4 pb-18 sm:pb-0">
    <div
      class="flex flex-col sm:flex-row gap-3 sm:gap-0 items-center justify-between"
    >
      <div class="flex items-center gap-2">
        <h1
          class="text-xl sm:text-2xl font-medium leading-tight tracking-widest uppercase"
        >
          {{ analyticsHeading }}
        </h1>
        <UTooltip text="What is analytics?">
          <UButton
            size="lg"
            icon="material-symbols:info-outline"
            color="neutral"
            variant="ghost"
            class="flex items-center justify-center rounded-full p-0 text-muted hover:bg-raised cursor-pointer"
            aria-label="What is analytics?"
            @click="openInfo"
          />
        </UTooltip>
      </div>

      <div
        class="fixed inset-x-4 bottom-6 z-40 flex items-center gap-2 sm:static"
      >
        <USelectMenu
          v-model="selectedPeriod"
          value-key="value"
          :items="periodOptions"
          :search-input="false"
          class="w-32 shrink-0 sm:w-40"
          :ui="{
            base: 'h-10 rounded-lg border-none bg-surface px-4 text-ink shadow-lg sm:shadow-none',
            content: 'bg-surface border border-line',
            item: 'text-ink data-highlighted:bg-raised',
            value: 'text-ink',
          }"
        />
        <USelectMenu
          v-if="showCardFilter"
          v-model="selectedCardId"
          value-key="id"
          :items="ownerCardItems"
          :search-input="{
            placeholder: 'Search cards...',
            icon: 'i-lucide-search',
          }"
          :filter-fields="['label']"
          :content="{ align: 'end', collisionPadding: 16 }"
          class="min-w-0 flex-1 sm:w-56 sm:flex-none"
          :ui="{
            base: 'h-10 rounded-lg border-none bg-surface px-4 text-ink shadow-lg sm:shadow-none',
            content:
              'w-[calc(100vw-2rem)] bg-surface border border-line sm:w-96',
            item: 'text-ink data-highlighted:bg-raised',
            value: 'text-ink',
          }"
        />
      </div>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <div
          class="mb-4 grid size-8 sm:size-11 place-items-center rounded-[4px] bg-raised"
        >
          <UIcon name="i-lucide-eye" class="size-5 text-ink/70" />
        </div>
        <p
          class="text-xs font-medium uppercase tracking-[1.2px] text-subtle whitespace-nowrap -mt-1 mb-4"
        >
          Total Views
        </p>
        <p class="mt-1 text-3xl font-bold leading-[1.1] -mb-1 text-ink">
          {{ totalViews }}
        </p>
      </div>
      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <div
          class="mb-4 grid size-8 sm:size-11 place-items-center rounded-[4px] bg-raised"
        >
          <UIcon name="i-lucide-download" class="size-5 text-ink/70" />
        </div>
        <p
          class="text-xs font-medium uppercase tracking-[1.2px] text-subtle whitespace-nowrap -mt-1 mb-4"
        >
          Exchange or Save
        </p>
        <p class="mt-1 text-3xl font-bold leading-[1.1] -mb-1 text-ink">
          {{ cardSaves }}
        </p>
      </div>
      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <div
          class="mb-4 grid size-8 sm:size-11 place-items-center rounded-[4px] bg-raised"
        >
          <UIcon name="i-lucide-percent" class="size-5 text-ink/70" />
        </div>
        <p
          class="text-xs font-medium uppercase tracking-[1.2px] text-subtle whitespace-nowrap -mt-1 mb-4"
        >
          Conversion Rate
        </p>
        <p class="mt-1 text-3xl font-bold leading-[1.1] -mb-1 text-ink">
          {{ conversionRate }}%
        </p>
      </div>
      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <div
          class="mb-4 grid size-8 sm:size-11 place-items-center rounded-[4px] bg-raised"
        >
          <UIcon name="i-lucide-share-2" class="size-5 text-ink/70" />
        </div>
        <p
          class="text-xs font-medium uppercase tracking-[1.2px] text-subtle whitespace-nowrap -mt-1 mb-4"
        >
          Social Clicks
        </p>
        <p class="mt-1 text-3xl font-bold leading-[1.1] -mb-1 text-ink">
          {{ socialTotal }}
        </p>
      </div>
    </div>

    <div class="rounded-lg bg-surface p-4 sm:p-6">
      <h2
        class="text-xl sm:text-2xl font-medium leading-tight tracking-widest uppercase"
      >
        Views Over Time
      </h2>
      <p class="mt-1 text-sm text-subtle">
        <template v-if="analyticsPeriodDays(selectedPeriod) === null">
          Daily card opens since the&nbsp;start
        </template>
        <template v-else>
          Daily card opens for the past
          {{ analyticsPeriodDays(selectedPeriod) }}&nbsp;days
        </template>
      </p>
      <div class="mt-4 h-60">
        <Line :data="chartData" :options="chartOptions" />
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <h3
          class="text-xl sm:text-2xl font-medium leading-tight tracking-widest uppercase"
        >
          Social Media Click-Throughs
        </h3>
        <p class="mt-1 text-sm text-subtle">
          Which platforms are driving engagement
        </p>
        <div v-if="hasSocialRows" class="mt-6 space-y-2">
          <div
            v-for="row in socialRows"
            :key="row.platform"
            class="flex items-center justify-between rounded-[4px] bg-raised px-3 py-2"
          >
            <div class="flex items-center gap-2 text-sm">
              <UiSkeletonImage
                v-if="row.platform === 'Github'"
                :src="row.image"
                :alt="`${row.platform} icon`"
                width="16"
                class="size-4 rounded-full object-cover invert dark:invert-0"
              />
              <UiSkeletonImage
                v-else-if="row.image"
                :src="row.image"
                :alt="`${row.platform} icon`"
                width="16"
                class="size-4 rounded-full object-cover"
              />
              <UIcon v-else name="i-lucide-globe" class="size-4 text-ink" />
              <span>{{ row.platform }}</span>
            </div>
            <span class="text-sm font-medium">{{ row.count }}</span>
          </div>
        </div>
        <div
          v-else
          class="mt-6 flex min-h-38 flex-col items-center justify-center gap-2 rounded-[4px] bg-raised text-center"
        >
          <UIcon
            name="i-lucide-mouse-pointer-click"
            class="size-5 text-ink/70"
          />
          <p class="text-sm text-subtle">No social links configured.</p>
        </div>
      </div>

      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <h3
          class="text-xl sm:text-2xl font-medium leading-tight tracking-widest uppercase"
        >
          Portfolio & Link Clicks
        </h3>
        <p class="mt-1 text-sm text-subtle">External URL engagement tracking</p>
        <div v-if="hasLinkRows" class="mt-6 space-y-2">
          <div
            v-for="row in linkRows"
            :key="row.label"
            class="flex items-center justify-between rounded-[4px] bg-raised px-3 py-2"
          >
            <div class="flex items-center gap-2 text-sm">
              <UIcon name="i-lucide-link-2" class="size-4 text-ink/80" />
              <span>{{ row.label }}</span>
            </div>
            <span class="text-sm font-medium">{{ row.count }}</span>
          </div>
        </div>
        <div
          v-else
          class="mt-6 flex min-h-38 flex-col items-center justify-center gap-2 text-center"
        >
          <UIcon name="i-lucide-link-2" class="size-5 text-ink/70" />
          <p class="text-sm text-subtle">No links configured yet.</p>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div class="rounded-lg bg-surface p-4 sm:p-6">
        <h3
          class="text-xl sm:text-2xl font-medium leading-tight tracking-widest uppercase"
        >
          Card Save Actions
        </h3>
        <p class="mt-1 text-sm text-subtle">
          Breakdown of how users saved your card
        </p>
        <div class="mt-6 space-y-3">
          <div
            class="flex items-center justify-between rounded-[4px] bg-raised p-4"
          >
            <div class="flex items-center gap-3">
              <div
                class="grid size-9 place-items-center rounded-[4px] bg-surface"
              >
                <UIcon name="i-lucide-refresh-cw" class="size-4 text-ink/75" />
              </div>
              <div class="max-w-48">
                <p class="text-sm">Exchange Contacts</p>
                <p class="text-xs text-subtle">
                  {{ exchangeCount }} people have connected with you.
                </p>
              </div>
            </div>
            <span class="text-3xl leading-[1.1] font-bold">{{
              exchangeCount
            }}</span>
          </div>
          <div
            class="flex items-center justify-between rounded-[4px] bg-raised p-4"
          >
            <div class="flex items-center gap-3">
              <div
                class="grid size-9 place-items-center rounded-[4px] bg-surface"
              >
                <UIcon name="i-lucide-download" class="size-4 text-ink/75" />
              </div>
              <div class="max-w-48">
                <p class="text-sm">Add to Contacts</p>
                <p class="text-xs text-subtle">
                  {{ vcfCount }} people have saved your contact to their phones.
                </p>
              </div>
            </div>
            <span class="text-3xl leading-[1.1] font-bold">{{ vcfCount }}</span>
          </div>
          <div
            class="flex items-center justify-between rounded-[4px] bg-raised p-4"
          >
            <div class="flex items-center gap-3">
              <div
                class="grid size-9 place-items-center rounded-[4px] bg-surface"
              >
                <UIcon name="i-lucide-mail" class="size-4 text-ink/75" />
              </div>
              <div class="max-w-48">
                <p class="text-sm">Saved from Email</p>
                <p class="text-xs text-subtle">
                  {{ emailVcfCount }} people saved your contact from an
                  exchange&nbsp;email.
                </p>
              </div>
            </div>
            <span class="text-3xl leading-[1.1] font-bold">{{
              emailVcfCount
            }}</span>
          </div>
        </div>
      </div>

      <div
        v-if="hasDonutData"
        class="flex items-center justify-center rounded-lg bg-surface p-4 sm:p-6"
      >
        <AnalyticsDonutChart :data="[exchangeCount, vcfCount, emailVcfCount]" />
      </div>
    </div>
  </div>

  <UiFeatureGuideModal
    v-model:open="isInfoOpen"
    title="What is analytics?"
    heading="Understand your card performance"
    description="Use these insights to learn what drives engagement."
    :items="infoItems"
  />
</template>
