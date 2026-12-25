<script setup lang="ts">
import { timeZoneOptions } from '~~/shared/utils/time-zone';

/** IANA zone name, e.g. "Asia/Yangon". */
const timeZone = defineModel<string>({ required: true });

// Our users are mostly in Myanmar and Southeast Asia, so those come first;
// the rest is in offset order. Matched by city, not zone id: runtimes list
// some under old ids (Asia/Rangoon, Asia/Saigon).
const POPULAR_CITIES = [
  'Yangon',
  'Bangkok',
  'Singapore',
  'Kuala Lumpur',
  'Jakarta',
  'Ho Chi Minh',
  'Manila',
  'Phnom Penh',
  'Vientiane',
  'Los Angeles',
  'Chicago',
  'New York',
  'Toronto',
  'Sao Paulo',
  'London',
  'Madrid',
  'Paris',
  'Dubai',
  'Kolkata',
  'Tokyo',
];

// Follows the value so a stored alias (Asia/Yangon vs Asia/Rangoon) still has its option.
const items = computed(() => {
  const options = timeZoneOptions(timeZone.value);
  const popular = options
    .filter((option) => POPULAR_CITIES.includes(option.city))
    .sort(
      (a, b) => POPULAR_CITIES.indexOf(a.city) - POPULAR_CITIES.indexOf(b.city)
    );
  return [
    [{ type: 'label' as const, label: 'Popular time zones' }, ...popular],
    [
      { type: 'label' as const, label: 'All time zones' },
      ...options.filter((option) => !POPULAR_CITIES.includes(option.city)),
    ],
  ];
});
</script>

<template>
  <USelectMenu
    v-model="timeZone"
    :items="items"
    value-key="value"
    virtualize
    :search-input="selectMenuSearch('Search time zones or cities')"
    color="neutral"
    class="w-full"
    :ui="{
      base: 'h-[47px] w-full rounded-[4px] border border-line bg-raised px-4 text-sm text-ink',
      content: 'border border-line bg-surface',
      item: 'text-ink data-[highlighted]:bg-raised',
      label: 'text-subtle',
      value: 'text-ink',
      trailingIcon: 'text-subtle',
    }"
  />
</template>
