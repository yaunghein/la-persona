<script setup lang="ts">
import { timeZoneOptions } from '~~/shared/utils/time-zone';

/** IANA zone name, e.g. "Asia/Yangon". */
const timeZone = defineModel<string>({ required: true });

// Follows the value so a stored alias (Asia/Yangon vs Asia/Rangoon) still has its option.
const items = computed(() => timeZoneOptions(timeZone.value));
</script>

<template>
  <USelectMenu
    v-model="timeZone"
    :items="items"
    value-key="value"
    :search-input="{ placeholder: 'Search time zones' }"
    color="neutral"
    class="w-full"
    :ui="{
      base: 'h-[47px] w-full rounded-[4px] border border-line bg-raised px-4 text-sm text-ink',
      content: 'border border-line bg-surface',
      item: 'text-ink data-[highlighted]:bg-raised',
      value: 'text-ink',
      trailingIcon: 'text-subtle',
    }"
  />
</template>
