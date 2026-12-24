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
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  type OpportunityStats,
} from '~~/shared/contracts/opportunity';
import { lineChartOptions, lineSeries } from '~/utils/line-chart';

ChartJS.register(
  Tooltip,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  CategoryScale
);

// Counts only: nobody's views are tied to a person.
const props = defineProps<{
  stats: OpportunityStats;
}>();

const metrics = computed(() => [
  { label: 'Applications', value: props.stats.applications.toLocaleString() },
  { label: 'Views', value: props.stats.views.toLocaleString() },
  { label: 'Selected', value: props.stats.statusCounts.selected },
]);

const busiestDay = computed(() => {
  const { labels, applications } = props.stats.trend;
  const peak = Math.max(0, ...applications);
  if (!peak) return null;
  return { label: labels[applications.indexOf(peak)], count: peak };
});

const chartColors = useChartColors();
const yAxis = computed(() =>
  wholeNumberYAxis([
    ...props.stats.trend.views,
    ...props.stats.trend.applications,
  ])
);
const chartData = computed(() => ({
  labels: props.stats.trend.labels,
  datasets: [
    lineSeries(chartColors.value, props.stats.trend.views, {
      label: 'Views',
      color: chartColors.value.faint,
    }),
    lineSeries(chartColors.value, props.stats.trend.applications, {
      label: 'Applications',
      color: chartColors.value.ink,
    }),
  ],
}));
const chartOptions = computed(() =>
  lineChartOptions(chartColors.value, { y: yAxis.value, legend: true })
);

const funnel = computed(() =>
  APPLICATION_STATUSES.map((status) => ({
    status,
    label: APPLICATION_STATUS_LABELS[status],
    count: props.stats.statusCounts[status],
  }))
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-4">
    <div class="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-3">
      <div
        v-for="metric in metrics"
        :key="metric.label"
        class="flex min-h-27 flex-col justify-between rounded-lg bg-surface p-6"
      >
        <p class="text-xs font-medium tracking-[1.2px] text-subtle uppercase">
          {{ metric.label }}
        </p>
        <p class="text-[2rem] leading-[1.2] font-bold text-ink">
          {{ metric.value }}
        </p>
      </div>
    </div>

    <div class="flex w-full flex-col rounded-lg bg-surface p-6">
      <h2 class="text-xl font-medium tracking-[0.125rem] text-ink uppercase">
        Applications Over Time
      </h2>
      <p class="mt-2 text-sm text-subtle">
        <template v-if="busiestDay">
          Busiest day: {{ busiestDay.label }}, with
          {{ busiestDay.count }}&nbsp;{{
            busiestDay.count === 1 ? 'application' : 'applications'
          }}.
        </template>
        <template v-else
          >Applications will show here as they come&nbsp;in.</template
        >
      </p>
      <div class="relative mt-6 h-62.5">
        <Line
          class="absolute inset-0 size-full"
          :data="chartData"
          :options="chartOptions"
        />
      </div>
    </div>

    <div class="flex w-full flex-col rounded-lg bg-surface p-6">
      <h2 class="text-xl font-medium tracking-[0.125rem] text-ink uppercase">
        Where Applications Stand
      </h2>
      <p class="mt-2 text-sm text-subtle">
        Every application by its current&nbsp;status.
      </p>
      <ul class="mt-6 flex flex-col gap-5">
        <li
          v-for="step in funnel"
          :key="step.status"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_6rem]"
        >
          <span class="truncate text-sm text-ink">{{ step.label }}</span>
          <span
            class="text-right text-sm text-subtle tabular-nums sm:order-last"
          >
            <span class="font-medium text-ink">{{ step.count }}</span>
            • {{ percent(step.count, stats.applications) }}%
          </span>
          <div
            class="col-span-2 h-2 overflow-hidden rounded-full bg-ink/8 sm:col-span-1"
            role="img"
            :aria-label="`${step.count} ${step.label}`"
          >
            <div
              class="h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-500"
              :style="{ width: `${percent(step.count, stats.applications)}%` }"
            />
          </div>
        </li>
      </ul>
    </div>

    <div
      v-if="stats.choices.length"
      class="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <FormChoiceInsight
        v-for="choice in stats.choices"
        :key="choice.fieldId"
        :choice="choice"
        unit="answer"
      />
    </div>

    <FormGridInsight
      v-for="grid in stats.grids"
      :key="grid.fieldId"
      :grid="grid"
    />

    <div
      v-if="stats.scales.length"
      class="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <FormScaleInsight
        v-for="scale in stats.scales"
        :key="scale.fieldId"
        :scale="scale"
      />
    </div>
  </div>
</template>
