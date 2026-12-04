<script setup lang="ts">
import { FORM_SOURCES_MAX } from '~~/shared/contracts/form';

const props = defineProps<{
  options: { label: string; value: string }[];
  activeSourceCount: number;
}>();

/** '' shows every QR. */
const sourceId = defineModel<string>({ default: '' });

const emit = defineEmits<{ manage: [] }>();

const ALL_SOURCES = '__all__';
const selectedSource = computed({
  get: () => sourceId.value || ALL_SOURCES,
  set: (value: string) => {
    sourceId.value = value === ALL_SOURCES ? '' : value;
  },
});
const items = computed(() => [
  { label: 'All QRs', value: ALL_SOURCES },
  ...props.options,
]);
</script>

<template>
  <USelect
    v-model="selectedSource"
    :items="items"
    value-key="value"
    leading-icon="i-lucide-qr-code"
    aria-label="Filter by QR"
    :ui="{
      ...filterSelectUi,
      base: 'h-11 w-full rounded-full border-0 bg-ink/5 ps-11 pe-11 text-sm font-medium text-ink ring-0 hover:bg-ink/15 focus-visible:ring-1 focus-visible:ring-line-strong',
      leading: 'ps-5',
      trailing: 'pe-5',
    }"
  >
    <template #content-bottom>
      <div class="border-t border-line p-1">
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-ink hover:bg-ink/5"
          @click="emit('manage')"
        >
          <UIcon name="i-lucide-settings-2" class="size-4 shrink-0" />
          Manage QRs
          <span class="ml-auto text-xs tabular-nums text-subtle">
            {{ activeSourceCount }}/{{ FORM_SOURCES_MAX }}
          </span>
        </button>
      </div>
    </template>
  </USelect>
</template>
