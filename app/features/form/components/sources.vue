<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { formatDistanceToNowStrict } from 'date-fns';
import type { FormSource } from '~~/shared/contracts/form';

const props = defineProps<{
  sources: FormSource[];
}>();

const emit = defineEmits<{
  create: [];
  download: [source: FormSource];
  copy: [source: FormSource];
  rename: [source: FormSource];
  archive: [source: FormSource];
  restore: [source: FormSource];
}>();

const colorMode = useColorMode();
const showArchived = ref(false);
const previews = ref<Record<string, string>>({});

const activeSources = computed(() =>
  props.sources.filter((source) => !source.archivedAt)
);
const archivedSources = computed(() =>
  props.sources.filter((source) => source.archivedAt)
);
const shownSources = computed(() =>
  showArchived.value
    ? [...activeSources.value, ...archivedSources.value]
    : activeSources.value
);

watch(
  [() => props.sources, () => colorMode.value],
  async ([sources, mode]) => {
    if (!import.meta.client) return;
    const color = mode === 'light' ? '#121212' : '#ffffff';
    const entries = await Promise.all(
      sources.map(
        async (source) =>
          [source.id, await renderQrPreviewDataUrl(source.url, color)] as const
      )
    );
    previews.value = Object.fromEntries(entries);
  },
  { immediate: true }
);

function toggleArchived() {
  showArchived.value = !showArchived.value;
}

function lastResponse(source: FormSource) {
  if (!source.lastSubmittedAt) return 'No responses yet';
  return `Last response ${formatDistanceToNowStrict(new Date(source.lastSubmittedAt), { addSuffix: true })}`;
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
            onSelect: () => emit('restore', source),
          }
        : {
            label: 'Archive',
            icon: 'i-lucide-archive',
            color: 'error' as const,
            onSelect: () => emit('archive', source),
          },
    ],
  ];
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p class="text-sm text-subtle">
        Print a QR code for each booth, store or vendor. Responses show which
        one they came&nbsp;from.
      </p>
      <div class="flex shrink-0 items-center gap-2">
        <UButton
          v-if="archivedSources.length"
          :label="`Archived (${archivedSources.length})`"
          icon="i-lucide-archive"
          color="neutral"
          class="h-9 shrink-0 cursor-pointer gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink hover:bg-ink/15"
          :ui="{ leadingIcon: 'size-4' }"
          :class="showArchived ? 'bg-ink/15' : 'bg-ink/5'"
          :aria-pressed="showArchived"
          @click="toggleArchived"
        />
        <UButton
          label="Add QR Code"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="source in shownSources"
        :key="source.id"
        class="flex flex-col gap-5 rounded-lg bg-surface p-6"
        :class="source.archivedAt && 'opacity-60'"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex min-w-0 flex-col gap-1">
            <h3 class="line-clamp-1 text-base leading-5 text-ink">
              {{ source.name }}
            </h3>
            <p class="line-clamp-1 text-xs leading-5 text-subtle">
              {{ source.archivedAt ? 'Archived' : lastResponse(source) }}
            </p>
          </div>
          <UDropdownMenu
            :items="actionItems(source)"
            :content="{ align: 'end' }"
          >
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              :aria-label="`Actions for ${source.name}`"
              class="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
            />
          </UDropdownMenu>
        </div>

        <div class="flex justify-center">
          <div
            class="flex size-50 items-center justify-center rounded-xl border border-raised bg-canvas p-4"
          >
            <img
              v-if="previews[source.id]"
              :src="previews[source.id]"
              :alt="`QR code for ${source.name}`"
              class="size-full"
            />
            <UIcon v-else name="i-lucide-qr-code" class="size-16 text-subtle" />
          </div>
        </div>

        <div
          class="grid grid-cols-2 divide-x divide-line rounded-lg bg-raised/50"
        >
          <div class="flex flex-col gap-1 px-4 py-3">
            <span
              class="text-xs font-medium uppercase tracking-[1.2px] text-subtle"
            >
              Opens
            </span>
            <span class="text-lg font-bold text-ink">{{
              source.viewCount
            }}</span>
          </div>
          <div class="flex flex-col gap-1 px-4 py-3">
            <span
              class="text-xs font-medium uppercase tracking-[1.2px] text-subtle"
            >
              Responses
            </span>
            <span class="text-lg font-bold text-ink">
              {{ source.submissionCount }}
            </span>
          </div>
        </div>

        <div v-if="!source.archivedAt" class="flex items-center gap-2">
          <UButton
            label="Download"
            leading-icon="i-lucide-download"
            color="neutral"
            class="h-10 flex-1 cursor-pointer justify-center rounded-full bg-ink px-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
            @click="emit('download', source)"
          />
          <UTooltip text="Copy link">
            <UButton
              icon="i-lucide-link"
              color="neutral"
              :aria-label="`Copy link for ${source.name}`"
              class="flex h-10 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
              @click="emit('copy', source)"
            />
          </UTooltip>
        </div>
      </article>
    </div>

    <div
      v-if="!shownSources.length"
      class="flex items-center justify-center py-20 text-sm text-subtle"
    >
      No active QR codes. Add one to start collecting&nbsp;responses.
    </div>
  </div>
</template>
