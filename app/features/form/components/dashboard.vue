<script setup lang="ts">
import { Line } from 'vue-chartjs';
import {
  Chart as ChartJS,
  Tooltip,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  CategoryScale,
} from 'chart.js';
import type { FormStats } from '~~/shared/contracts/form';
import { lineChartOptions, lineSeries } from '~/utils/line-chart';

ChartJS.register(
  Tooltip,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  CategoryScale
);

const props = defineProps<{
  stats: FormStats;
  sourceOptions: { label: string; value: string }[];
}>();

/** '' shows every QR code. */
const sourceId = defineModel<string>('sourceId', { default: '' });

const ALL_SOURCES = '__all__';
const selectedSource = computed({
  get: () => sourceId.value || ALL_SOURCES,
  set: (value: string) => {
    sourceId.value = value === ALL_SOURCES ? '' : value;
  },
});
const filterItems = computed(() => [
  { label: 'All QR codes', value: ALL_SOURCES },
  ...props.sourceOptions,
]);

function percent(part: number, whole: number) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

const metrics = computed(() => [
  { label: 'Opens', value: props.stats.views.toLocaleString() },
  { label: 'Responses', value: props.stats.submissions.toLocaleString() },
  {
    label: 'Conversion',
    value:
      props.stats.conversionRate === null
        ? '—'
        : `${props.stats.conversionRate}%`,
  },
  {
    label: 'Active QR Codes',
    value: props.stats.sources.filter((source) => !source.archived).length,
  },
]);

const sources = computed(() =>
  [...props.stats.sources].sort((a, b) => b.submissions - a.submissions)
);
const topSourceSubmissions = computed(() =>
  Math.max(1, ...sources.value.map((source) => source.submissions))
);

const chartColors = useChartColors();
const yAxis = computed(() =>
  wholeNumberYAxis([
    ...props.stats.trend.views,
    ...props.stats.trend.submissions,
  ])
);
const chartData = computed(() => ({
  labels: props.stats.trend.labels,
  datasets: [
    lineSeries(chartColors.value, props.stats.trend.views, {
      label: 'Opens',
      color: chartColors.value.secondary,
    }),
    lineSeries(chartColors.value, props.stats.trend.submissions, {
      label: 'Responses',
    }),
  ],
}));
const chartOptions = computed(() =>
  lineChartOptions(chartColors.value, { y: yAxis.value, legend: true })
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-4">
    <div class="flex justify-end">
      <USelect
        v-model="selectedSource"
        :items="filterItems"
        value-key="value"
        leading-icon="i-lucide-qr-code"
        aria-label="Filter by QR code"
        class="w-full sm:w-60"
        :ui="filterSelectUi"
      />
    </div>

    <div class="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div
        v-for="metric in metrics"
        :key="metric.label"
        class="flex min-h-27 flex-col justify-between rounded-lg bg-surface p-6"
      >
        <p class="text-xs font-medium uppercase tracking-[1.2px] text-subtle">
          {{ metric.label }}
        </p>
        <p class="text-[2rem] font-bold leading-[1.2] text-ink">
          {{ metric.value }}
        </p>
      </div>
    </div>

    <div class="flex w-full flex-col rounded-lg bg-surface p-6">
      <h2 class="text-xl font-medium tracking-[0.125rem] uppercase text-ink">
        Responses Over Time
      </h2>
      <div class="relative mt-6 h-62.5">
        <Line
          class="absolute inset-0 size-full"
          :data="chartData"
          :options="chartOptions as any"
        />
      </div>
    </div>

    <div class="flex w-full flex-col rounded-lg bg-surface p-6">
      <h2 class="text-xl font-medium tracking-[0.125rem] uppercase text-ink">
        By QR Code
      </h2>
      <p class="mt-2 text-sm text-subtle">
        Which booths and locations bring in the most&nbsp;leads.
      </p>
      <div class="hide-scrollbar mt-4 overflow-x-auto">
        <table class="w-full min-w-120 text-sm">
          <thead>
            <tr
              class="border-b border-raised text-left text-xs font-medium tracking-wide uppercase text-ink"
            >
              <th class="py-3 pr-4 font-medium">QR Code</th>
              <th class="w-1/3 py-3 pr-4 font-medium">Responses</th>
              <th class="py-3 pr-4 text-right font-medium">Opens</th>
              <th class="py-3 text-right font-medium">Conversion</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="source in sources"
              :key="source.id"
              class="border-b border-raised last:border-b-0"
            >
              <td class="py-3 pr-4 text-ink">
                <span class="flex items-center gap-2">
                  {{ source.name }}
                  <UBadge
                    v-if="source.archived"
                    label="Archived"
                    color="neutral"
                    variant="soft"
                    size="sm"
                  />
                </span>
              </td>
              <td class="py-3 pr-4">
                <div class="flex items-center gap-3">
                  <div
                    class="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"
                  >
                    <div
                      class="h-full rounded-full bg-ink"
                      :style="{
                        width: `${percent(source.submissions, topSourceSubmissions)}%`,
                      }"
                    />
                  </div>
                  <span class="w-10 text-right font-medium text-ink">
                    {{ source.submissions }}
                  </span>
                </div>
              </td>
              <td class="py-3 pr-4 text-right text-subtle">
                {{ source.views }}
              </td>
              <td class="py-3 text-right text-subtle">
                {{
                  source.views
                    ? `${Math.min(100, percent(source.submissions, source.views))}%`
                    : '—'
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div
      v-if="stats.choices.length"
      class="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <section
        v-for="choice in stats.choices"
        :key="choice.fieldId"
        class="flex flex-col gap-5 rounded-lg bg-surface p-6"
      >
        <div class="space-y-1">
          <h3 class="text-base font-medium text-ink">{{ choice.label }}</h3>
          <p class="text-xs text-subtle">
            {{ choice.answered }}
            {{ choice.answered === 1 ? 'response' : 'responses' }}
            <template v-if="choice.type === 'checkboxes'">
              • people could pick more than&nbsp;one
            </template>
          </p>
        </div>
        <ul class="flex flex-col gap-4">
          <li
            v-for="option in choice.options"
            :key="option.id"
            class="flex flex-col gap-2"
          >
            <div class="flex items-baseline justify-between gap-4 text-sm">
              <span class="min-w-0 text-ink">{{ option.label }}</span>
              <span class="shrink-0 text-subtle">
                {{ option.count }} •
                {{ percent(option.count, choice.answered) }}%
              </span>
            </div>
            <div class="h-1.5 overflow-hidden rounded-full bg-raised">
              <div
                class="h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-500"
                :style="{ width: `${percent(option.count, choice.answered)}%` }"
              />
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
