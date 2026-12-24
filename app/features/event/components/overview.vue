<script setup lang="ts">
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
} from 'chart.js';
import type {
  EventDetailOverview,
  EventQuestionStats,
  EventQuestionStatsQuery,
} from '~~/shared/contracts/event';
import { lineChartOptions, lineSeries } from '~/utils/line-chart';

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  CategoryScale
);

const props = defineProps<{
  data: EventDetailOverview;
  /** Online events count joins in place of check-ins. */
  isOnline?: boolean;
  /** Only for organizers of an event with choice, grid or scale questions. */
  questionStats?: EventQuestionStats;
  labels?: { id: string; name: string }[];
}>();

const filters = defineModel<EventQuestionStatsQuery>('filters', {
  default: () => ({ status: 'active' }),
});

// Selects can't hold an empty value, so "no filter" is `all`.
const ALL = 'all';
function filterModel<Key extends 'source' | 'labelId' | 'membership'>(
  key: Key
) {
  return computed({
    get: () => filters.value[key] ?? ALL,
    set: (value: string) => {
      filters.value = {
        ...filters.value,
        [key]: value === ALL ? undefined : value,
      };
    },
  });
}
const status = computed({
  get: () => filters.value.status,
  set: (value) => {
    filters.value = { ...filters.value, status: value };
  },
});
const source = filterModel('source');
const labelId = filterModel('labelId');
const membership = filterModel('membership');

const statusItems = computed(() => [
  { label: 'All except declined', value: 'active' },
  { label: 'Registered', value: 'registered' },
  { label: props.isOnline ? 'Joined' : 'Checked in', value: 'checked_in' },
  { label: 'Pending approval', value: 'pending' },
  { label: 'Waitlisted', value: 'waitlisted' },
  { label: 'Declined', value: 'declined' },
]);
const sourceItems = [
  { label: 'All sources', value: ALL },
  { label: 'Online', value: 'online' },
  { label: 'Walk-in', value: 'walk_in' },
];
const labelItems = computed(() => [
  { label: 'All labels', value: ALL },
  ...(props.labels ?? []).map((label) => ({
    label: label.name,
    value: label.id,
  })),
]);
const membershipItems = [
  { label: 'Everyone', value: ALL },
  { label: 'Community members', value: 'member' },
  { label: 'Not members', value: 'guest' },
];
const metrics = computed(() => [
  { label: 'Registrations', value: props.data.registrations },
  {
    label: props.isOnline ? 'Joined' : 'Checked-In',
    value: props.data.checkedIn,
  },
  { label: 'Attendance Rate', value: props.data.attendanceRate },
  // Both come from in-person networking; online events have none.
  ...(props.isOnline
    ? []
    : [
        { label: 'New Members Joined', value: props.data.newMembersJoined },
        { label: 'Connections Made', value: props.data.connectionsMade },
      ]),
]);

const chartColors = useChartColors();
const yAxis = computed(() =>
  wholeNumberYAxis(props.data.registrationTrend.values)
);

const chartData = computed(() => ({
  labels: props.data.registrationTrend.labels,
  datasets: [
    lineSeries(chartColors.value, props.data.registrationTrend.values, {
      label: 'Registrations',
    }),
  ],
}));

const chartOptions = computed(() =>
  lineChartOptions(chartColors.value, {
    y: yAxis.value,
    tooltipLabel: (value) => `Registrations: ${value}`,
  })
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-4">
    <div
      :class="[
        'grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3',
        !isOnline && 'xl:grid-cols-5',
      ]"
    >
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

    <div class="flex min-h-0 w-full flex-1 flex-col rounded-lg bg-surface p-6">
      <h2
        class="shrink-0 text-xl font-medium tracking-[0.125rem] uppercase text-ink"
      >
        Registration Trend
      </h2>
      <div class="relative mt-6 min-h-62.5 flex-1">
        <Line
          class="absolute inset-0 size-full"
          :data="chartData"
          :options="chartOptions"
        />
      </div>
    </div>

    <section v-if="questionStats" class="flex flex-col gap-4">
      <div
        class="flex flex-col gap-4 rounded-lg bg-surface p-6 lg:flex-row lg:items-center lg:justify-between"
      >
        <div class="space-y-1">
          <h2
            class="text-xl font-medium tracking-[0.125rem] uppercase text-ink"
          >
            Answers
          </h2>
          <p class="text-sm text-subtle">
            {{ questionStats.registrations }}
            {{
              questionStats.registrations === 1
                ? 'registration'
                : 'registrations'
            }}
            match these&nbsp;filters
          </p>
        </div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:w-auto">
          <USelect
            v-model="status"
            :items="statusItems"
            value-key="value"
            leading-icon="i-lucide-circle-check"
            aria-label="Filter by status"
            class="lg:w-52"
            :ui="filterSelectUi"
          />
          <USelect
            v-model="source"
            :items="sourceItems"
            value-key="value"
            leading-icon="i-lucide-door-open"
            aria-label="Filter by source"
            class="lg:w-40"
            :ui="filterSelectUi"
          />
          <USelect
            v-model="labelId"
            :items="labelItems"
            value-key="value"
            leading-icon="i-lucide-tag"
            aria-label="Filter by label"
            class="lg:w-40"
            :ui="filterSelectUi"
          />
          <USelect
            v-model="membership"
            :items="membershipItems"
            value-key="value"
            leading-icon="i-lucide-users"
            aria-label="Filter by membership"
            class="lg:w-52"
            :ui="filterSelectUi"
          />
        </div>
      </div>

      <div
        v-if="questionStats.choices.length"
        class="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <FormChoiceInsight
          v-for="choice in questionStats.choices"
          :key="choice.fieldId"
          :choice="choice"
          unit="answer"
        />
      </div>
      <FormGridInsight
        v-for="grid in questionStats.grids"
        :key="grid.fieldId"
        :grid="grid"
      />
      <div
        v-if="questionStats.scales.length"
        class="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <FormScaleInsight
          v-for="scale in questionStats.scales"
          :key="scale.fieldId"
          :scale="scale"
        />
      </div>
    </section>
  </div>
</template>
