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
}>();

function percent(part: number, whole: number) {
  if (!whole) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

const metrics = computed(() => [
  { label: 'Responses', value: props.stats.submissions.toLocaleString() },
  { label: 'Opens', value: props.stats.views.toLocaleString() },
  {
    label: 'Conversion',
    value:
      props.stats.conversionRate === null
        ? 'N/A'
        : `${props.stats.conversionRate}%`,
  },
  {
    label: 'Active QRs',
    value: props.stats.sources.filter((source) => !source.archived).length,
  },
]);

const busiestDay = computed(() => {
  const { labels, submissions } = props.stats.trend;
  const peak = Math.max(0, ...submissions);
  if (!peak) return null;
  return { label: labels[submissions.indexOf(peak)], count: peak };
});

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
      color: chartColors.value.faint,
    }),
    lineSeries(chartColors.value, props.stats.trend.submissions, {
      label: 'Responses',
      color: chartColors.value.ink,
    }),
  ],
}));
const chartOptions = computed(() =>
  lineChartOptions(chartColors.value, { y: yAxis.value, legend: true })
);

const sources = computed(() =>
  [...props.stats.sources].sort((a, b) => b.submissions - a.submissions)
);
const topSourceViews = computed(() =>
  Math.max(1, ...sources.value.map((source) => source.views))
);
const sourceInsights = computed(() => {
  const lines: string[] = [];
  const top = sources.value[0];
  if (top?.submissions && props.stats.submissions) {
    lines.push(
      `${top.name} brought in ${percent(top.submissions, props.stats.submissions)}% of responses.`
    );
  }
  // Ignore QRs with too few opens for their rate to mean anything.
  const best = sources.value
    .filter((source) => source.views >= 5)
    .sort(
      (a, b) =>
        percent(b.submissions, b.views) - percent(a.submissions, a.views)
    )[0];
  if (best && best.id !== top?.id) {
    lines.push(
      `${best.name} converts best at ${percent(best.submissions, best.views)}%.`
    );
  }
  return lines;
});

function leadingOption(choice: FormStats['choices'][number]) {
  const peak = Math.max(0, ...choice.options.map((option) => option.count));
  return peak ? choice.options.find((option) => option.count === peak) : null;
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-4">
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
      <p class="mt-2 text-sm text-subtle">
        <template v-if="busiestDay">
          Busiest day: {{ busiestDay.label }}, with
          {{ busiestDay.count }}&nbsp;{{
            busiestDay.count === 1 ? 'response' : 'responses'
          }}.
        </template>
        <template v-else>No responses yet.</template>
      </p>
      <div class="relative mt-6 h-62.5">
        <Line
          class="absolute inset-0 size-full"
          :data="chartData"
          :options="chartOptions as any"
        />
      </div>
    </div>

    <div class="flex w-full flex-col rounded-lg bg-surface p-6">
      <div
        class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
      >
        <div>
          <h2
            class="text-xl font-medium tracking-[0.125rem] uppercase text-ink"
          >
            By QR
          </h2>
          <p class="mt-2 text-sm text-subtle">
            {{
              sourceInsights.length
                ? sourceInsights.join(' ')
                : 'Which booths and locations bring in the most leads.'
            }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-4 text-sm text-subtle">
          <span class="flex items-center gap-1.5">
            <span class="size-2 rounded-full bg-ink" />
            Responses
          </span>
          <span class="flex items-center gap-1.5">
            <span class="size-2 rounded-full bg-ink/15" />
            Opens
          </span>
        </div>
      </div>

      <ul class="mt-6 flex flex-col gap-5">
        <li
          v-for="source in sources"
          :key="source.id"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_9rem]"
        >
          <span class="flex min-w-0 items-center gap-2 text-sm text-ink">
            <span class="truncate">{{ source.name }}</span>
            <UBadge
              v-if="source.archived"
              label="Archived"
              color="neutral"
              variant="soft"
              size="sm"
            />
          </span>
          <span
            class="text-right text-sm tabular-nums text-subtle sm:order-last"
          >
            <span class="font-medium text-ink">{{ source.submissions }}</span>
            / {{ source.views }} opens •
            {{
              source.views
                ? `${percent(source.submissions, source.views)}%`
                : 'N/A'
            }}
          </span>
          <div
            class="col-span-2 h-2 overflow-hidden rounded-full sm:col-span-1"
            role="img"
            :aria-label="`${source.submissions} responses from ${source.views} opens`"
          >
            <div
              class="relative h-full rounded-full bg-ink/15 motion-safe:transition-[width] motion-safe:duration-500"
              :style="{ width: `${percent(source.views, topSourceViews)}%` }"
            >
              <div
                class="absolute inset-y-0 left-0 rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-500"
                :style="{
                  width: `${percent(source.submissions, source.views)}%`,
                }"
              />
            </div>
          </div>
        </li>
      </ul>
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
          <p class="text-sm text-subtle">
            <template v-if="leadingOption(choice)">
              Most picked: {{ leadingOption(choice)!.label }} •
            </template>
            {{ choice.answered }}
            {{ choice.answered === 1 ? 'response' : 'responses' }}
            <template v-if="choice.type === 'checkboxes'">
              • people could pick more than&nbsp;one
            </template>
          </p>
        </div>
        <ul class="flex flex-col gap-2">
          <li
            v-for="option in choice.options"
            :key="option.id"
            class="relative flex h-10 items-center justify-between gap-4 overflow-hidden rounded-md bg-ink/3 px-3 text-sm"
          >
            <div
              class="absolute inset-y-0 left-0 rounded-md motion-safe:transition-[width] motion-safe:duration-500"
              :class="
                option.id === leadingOption(choice)?.id
                  ? 'bg-ink/25'
                  : 'bg-ink/8'
              "
              :style="{ width: `${percent(option.count, choice.answered)}%` }"
            />
            <span class="relative min-w-0 truncate text-ink">
              {{ option.label }}
            </span>
            <span class="relative shrink-0 tabular-nums text-subtle">
              <span class="font-medium text-ink">
                {{ percent(option.count, choice.answered) }}%
              </span>
              • {{ option.count }}
            </span>
          </li>
        </ul>
      </section>
    </div>

    <FormGridInsight
      v-for="grid in stats.grids"
      :key="grid.fieldId"
      :grid="grid"
    />
  </div>
</template>
