<script setup lang="ts">
import type { FormStats } from '~~/shared/contracts/form';

// One grid question in Insights: rows × columns, each cell a share of the
// people who answered that row, shaded by size. Forms and opportunities.
defineProps<{ grid: FormStats['grids'][number] }>();

function percent(part: number, whole: number) {
  if (!whole) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

function cellStyle(count: number, answered: number) {
  return {
    backgroundColor: `color-mix(in oklab, var(--color-ink) ${3 + Math.round(percent(count, answered) * 0.27)}%, transparent)`,
  };
}
</script>

<template>
  <section class="flex flex-col gap-5 rounded-lg bg-surface p-6">
    <div class="space-y-1">
      <h3 class="text-base font-medium text-ink">{{ grid.label }}</h3>
      <p class="text-sm text-subtle">
        {{ grid.answered }} answered • share of each row's&nbsp;answers
        <template v-if="grid.type === 'checkbox_grid'">
          • people could pick more than one per&nbsp;row
        </template>
      </p>
    </div>
    <div class="overflow-x-auto">
      <table
        class="w-full min-w-120 table-fixed border-separate border-spacing-1 text-sm"
      >
        <thead>
          <tr>
            <th class="w-1/4" />
            <th
              v-for="column in grid.columns"
              :key="column.id"
              scope="col"
              class="px-2 pb-1 text-center align-bottom text-xs font-normal break-words text-subtle"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in grid.rows" :key="row.id">
            <th
              scope="row"
              class="pr-3 text-left font-normal break-words text-ink"
            >
              {{ row.label }}
            </th>
            <td
              v-for="(count, index) in row.counts"
              :key="grid.columns[index]!.id"
              class="h-12 rounded-md px-2 text-center tabular-nums"
              :style="cellStyle(count, row.answered)"
            >
              <span class="font-medium text-ink">
                {{ percent(count, row.answered) }}%
              </span>
              <span class="block text-xs text-subtle">{{ count }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
