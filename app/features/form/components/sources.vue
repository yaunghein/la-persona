<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { FORM_SOURCES_MAX, type FormSource } from '~~/shared/contracts/form';

const props = defineProps<{
  sources: FormSource[];
  showArchived: boolean;
}>();

const emit = defineEmits<{
  create: [];
  download: [source: FormSource];
  copy: [source: FormSource];
  rename: [source: FormSource];
  archive: [source: FormSource];
  restore: [source: FormSource];
  delete: [source: FormSource];
}>();

const previews = ref<Record<string, string>>({});

const activeSources = computed(() =>
  props.sources.filter((source) => !source.archivedAt)
);
const archivedSources = computed(() =>
  props.sources.filter((source) => source.archivedAt)
);
const isAtLimit = computed(
  () => activeSources.value.length >= FORM_SOURCES_MAX
);
const shownSources = computed(() =>
  props.showArchived
    ? [...activeSources.value, ...archivedSources.value]
    : activeSources.value
);

// Dark on a white tile in both color modes, like the printed code.
watch(
  () => props.sources,
  async (sources) => {
    if (!import.meta.client) return;
    const entries = await Promise.all(
      sources.map(
        async (source) =>
          [
            source.id,
            await renderQrPreviewDataUrl(source.url, '#121212'),
          ] as const
      )
    );
    previews.value = Object.fromEntries(entries);
  },
  { immediate: true }
);

function sourceStats(source: FormSource) {
  // Same rule as the form dashboard's conversion.
  const conversion = source.viewCount
    ? `${Math.min(100, Math.round((source.submissionCount / source.viewCount) * 100))}%`
    : 'N/A';
  return [
    {
      label: source.submissionCount === 1 ? 'Response' : 'Responses',
      value: source.submissionCount,
    },
    { label: 'Opens', value: source.viewCount },
    { label: 'Conversion', value: conversion },
  ];
}

function actionItems(source: FormSource): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Rename',
        icon: 'i-lucide-pencil',
        onSelect: () => emit('rename', source),
      },
      source.archivedAt
        ? {
            label: 'Restore',
            icon: 'i-lucide-archive-restore',
            disabled: isAtLimit.value,
            onSelect: () => emit('restore', source),
          }
        : {
            label: 'Archive',
            icon: 'i-lucide-archive',
            onSelect: () => emit('archive', source),
          },
    ],
    [
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error' as const,
        onSelect: () => emit('delete', source),
      },
    ],
  ];
}
</script>

<template>
  <div
    class="flex flex-col gap-6"
    :class="shownSources.length && 'pb-10 sm:pb-0'"
  >
    <div
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p class="text-sm text-subtle">
        Print a QR for each booth, store or vendor. Responses show which one
        they came&nbsp;from.
      </p>
      <div
        v-if="sources.length"
        class="flex min-h-10 shrink-0 items-center gap-2"
      >
        <span class="text-sm tabular-nums text-subtle">
          {{ activeSources.length }}/{{ FORM_SOURCES_MAX }}
        </span>
        <UTooltip
          v-if="shownSources.length"
          :text="`Limit of ${FORM_SOURCES_MAX} QRs reached. Archive one to add another.`"
          :disabled="!isAtLimit"
        >
          <UButton
            label="Add QR"
            leading-icon="i-lucide-plus"
            color="neutral"
            :disabled="isAtLimit"
            class="fixed bottom-6 left-1/2 z-10 -translate-x-1/2 shadow-lg sm:static sm:translate-x-0 sm:shadow-none h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90 disabled:cursor-not-allowed"
            @click="emit('create')"
          />
        </UTooltip>
      </div>
    </div>

    <!-- As many columns as fit cards of 27rem, so the buttons beside the QR never overflow. -->
    <div
      class="grid grid-cols-1 gap-6 sm:grid-cols-[repeat(auto-fill,minmax(27rem,1fr))]"
    >
      <article
        v-for="source in shownSources"
        :key="source.id"
        class="flex flex-col gap-5 rounded-lg bg-surface p-5 sm:p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <h3 class="line-clamp-2 text-xl leading-snug font-medium text-ink">
            {{ source.name }}
          </h3>
          <span
            class="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[0.625rem] leading-none font-medium tracking-wider uppercase"
            :class="
              source.archivedAt
                ? 'bg-ink/5 text-subtle'
                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            "
          >
            <span class="size-1.5 rounded-full bg-current" />
            {{ source.archivedAt ? 'Archived' : 'Active' }}
          </span>
        </div>

        <!--
          Sized by the card, not the screen. Wide cards: stats and buttons sit
          beside the QR. Narrow cards: stats span the top, buttons stack beside it.
        -->
        <div
          class="@container grid grid-cols-[8rem_minmax(0,1fr)] gap-x-5 gap-y-5"
        >
          <div
            class="row-start-2 size-32 shrink-0 rounded-xl bg-raised p-2 @min-[25rem]:row-span-2 @min-[25rem]:row-start-1"
            :class="source.archivedAt && 'opacity-50'"
          >
            <div
              class="flex size-full items-center justify-center rounded-sm bg-white p-2"
            >
              <img
                v-if="previews[source.id]"
                :src="previews[source.id]"
                :alt="`QR for ${source.name}`"
                class="size-full"
              />
              <UIcon
                v-else
                name="i-lucide-qr-code"
                class="size-10 text-dark/40"
              />
            </div>
          </div>

          <dl
            class="col-span-2 flex min-w-0 self-start @min-[25rem]:col-span-1 @min-[25rem]:col-start-2 @min-[25rem]:row-start-1"
          >
            <div
              v-for="stat in sourceStats(source)"
              :key="stat.label"
              class="relative flex min-w-0 flex-1 flex-col-reverse gap-2 px-3 first:pl-0 last:pr-0 not-first:before:absolute not-first:before:top-1/2 not-first:before:left-0 not-first:before:h-6 not-first:before:w-px not-first:before:-translate-y-1/2 not-first:before:bg-raised"
            >
              <dt class="truncate text-sm leading-none text-muted">
                {{ stat.label }}
              </dt>
              <dd
                class="flex h-6 items-end leading-none tabular-nums text-ink"
                :class="
                  stat.value === 'N/A' ? 'text-xl tracking-tight' : 'text-2xl'
                "
              >
                {{ stat.value }}
              </dd>
            </div>
          </dl>

          <div
            class="col-start-2 row-start-2 flex flex-wrap items-center gap-2 self-end @min-[25rem]:flex-nowrap"
          >
            <template v-if="!source.archivedAt">
              <UButton
                label="Download"
                icon="i-lucide-download"
                color="neutral"
                :ui="{ leadingIcon: 'size-4' }"
                class="h-10 flex-1 basis-full cursor-pointer justify-center gap-2 rounded-full bg-ink/5 px-4 text-sm font-medium text-ink hover:bg-ink/15 @min-[25rem]:basis-0"
                @click="emit('download', source)"
              />
              <UTooltip text="Copy link">
                <UButton
                  icon="i-lucide-link"
                  color="neutral"
                  :aria-label="`Copy link for ${source.name}`"
                  :ui="{ leadingIcon: 'size-4' }"
                  class="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15 @min-[25rem]:w-12 @min-[25rem]:flex-none"
                  @click="emit('copy', source)"
                />
              </UTooltip>
            </template>
            <UDropdownMenu
              :items="actionItems(source)"
              :content="{ align: 'end' }"
            >
              <UButton
                icon="i-mdi-dots-vertical"
                color="neutral"
                :aria-label="`Actions for ${source.name}`"
                :ui="{ leadingIcon: 'size-5' }"
                class="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15 @min-[25rem]:w-12 @min-[25rem]:flex-none"
                :class="source.archivedAt && '@min-[25rem]:ml-auto'"
              />
            </UDropdownMenu>
          </div>
        </div>
      </article>
    </div>

    <div
      v-if="!shownSources.length"
      class="flex flex-col items-center justify-center gap-4 py-20 text-center"
    >
      <UIcon name="i-lucide-qr-code" class="size-8 text-muted" />
      <h2 class="text-base font-medium uppercase tracking-widest text-ink">
        {{ sources.length ? 'No active QRs' : 'No QRs yet' }}
      </h2>
      <p class="max-w-[18rem] text-sm text-muted">
        Add a QR to start collecting&nbsp;responses.
      </p>
      <UButton
        label="Add QR"
        leading-icon="i-lucide-plus"
        color="neutral"
        class="mt-2 h-10 cursor-pointer rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="emit('create')"
      />
    </div>
  </div>
</template>
