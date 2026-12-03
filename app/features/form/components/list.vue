<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import { formatDistanceToNowStrict } from 'date-fns';
import type { FormSummary } from '~~/shared/contracts/form';

const props = defineProps<{
  forms: FormSummary[];
  infoItems: { icon: string; title: string; description: string }[];
  loading?: boolean;
}>();

const archived = defineModel<boolean>('archived', { default: false });

const emit = defineEmits<{
  create: [];
  open: [form: FormSummary];
  duplicate: [form: FormSummary];
  archive: [form: FormSummary];
  restore: [form: FormSummary];
}>();

const searchQuery = ref('');
const page = useQueryPage();
const itemsPerPage = 6;
const { siblingCount, showEdges } = usePaginationWindow();
const isInfoOpen = ref(false);

const tabItems: TabsItem[] = [
  { label: 'Active', value: 'active' },
  { label: 'Archived', value: 'archived' },
];

const selectedTab = computed({
  get: () => (archived.value ? 'archived' : 'active'),
  set: (value: string | number) => {
    archived.value = value === 'archived';
  },
});

const filteredForms = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return props.forms;
  return props.forms.filter((form) => form.title.toLowerCase().includes(query));
});

const total = computed(() => filteredForms.value.length);
const pagedForms = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return filteredForms.value.slice(start, start + itemsPerPage);
});

watch([searchQuery, archived], () => {
  page.value = 1;
});

function openInfo() {
  isInfoOpen.value = true;
}

function closeInfo() {
  isInfoOpen.value = false;
}

function responsesLabel(form: FormSummary) {
  const responses = `${form.submissionCount} ${form.submissionCount === 1 ? 'response' : 'responses'}`;
  if (!form.lastSubmittedAt) return responses;
  return `${responses} • last ${formatDistanceToNowStrict(new Date(form.lastSubmittedAt), { addSuffix: true })}`;
}

function actionItems(form: FormSummary): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Duplicate',
        icon: 'i-lucide-copy',
        onSelect: () => emit('duplicate', form),
      },
      form.archivedAt
        ? {
            label: 'Restore',
            icon: 'i-lucide-archive-restore',
            onSelect: () => emit('restore', form),
          }
        : {
            label: 'Archive',
            icon: 'i-lucide-archive',
            onSelect: () => emit('archive', form),
          },
    ],
  ];
}
</script>

<template>
  <div class="flex flex-col pb-20 sm:pb-0">
    <div class="flex flex-col gap-5 pt-2 sm:gap-8 sm:pt-0">
      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-3">
          <h1
            class="text-xl font-normal leading-tight tracking-widest uppercase text-ink sm:text-2xl"
          >
            Forms
          </h1>
          <UTooltip text="What are forms?">
            <UButton
              icon="i-material-symbols:info-outline"
              color="neutral"
              variant="ghost"
              class="size-5 cursor-pointer p-0 text-ink hover:bg-transparent"
              aria-label="What are forms?"
              @click="openInfo"
            />
          </UTooltip>
        </div>

        <UButton
          label="Create Form"
          leading-icon="i-lucide-plus"
          color="neutral"
          class="fixed bottom-6 left-1/2 z-10 -translate-x-1/2 shadow-lg sm:static sm:translate-x-0 sm:shadow-none h-10 w-fit cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
          @click="emit('create')"
        />
      </div>

      <div class="flex flex-col gap-4 sm:gap-6">
        <UInput
          v-model="searchQuery"
          placeholder="Search Forms"
          trailing-icon="i-lucide-search"
          color="neutral"
          variant="soft"
          class="w-full flex-1"
          :ui="{
            base: 'h-10 rounded-full border-0 bg-raised px-5 text-sm font-medium text-ink ring-0 placeholder:text-subtle focus-visible:ring-0',
            trailing: 'pe-4',
            trailingIcon: 'size-4 text-subtle',
          }"
        />

        <UTabs
          v-model="selectedTab"
          :items="tabItems"
          :content="false"
          color="neutral"
          variant="pill"
          :ui="{
            root: 'w-full sm:w-fit',
            list: 'bg-surface w-full sm:w-fit rounded-lg p-1',
            indicator: 'bg-raised',
            trigger:
              'data-[state=active]:text-ink data-[state=inactive]:text-subtle rounded-md px-4 py-2.5 grow-0 text-center sm:text-left w-full sm:w-fit',
          }"
        />
      </div>
    </div>

    <div
      v-if="loading"
      class="grid grid-cols-1 gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <USkeleton
        v-for="index in 3"
        :key="index"
        class="aspect-[1/0.9] w-full rounded-lg"
      />
    </div>

    <div
      v-else
      class="grid flex-1 grid-cols-1 items-start gap-6 pt-5 pb-10 sm:grid-cols-2 sm:pt-8 xl:grid-cols-3"
    >
      <article
        v-for="form in pagedForms"
        :key="form.id"
        class="flex aspect-[1/0.9] w-full cursor-pointer flex-col overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        tabindex="0"
        @click="emit('open', form)"
        @keydown.enter.prevent="emit('open', form)"
        @keydown.space.prevent="emit('open', form)"
      >
        <div class="relative min-h-0 flex-1 overflow-hidden bg-raised">
          <UiSkeletonImage
            v-if="form.imageUrl"
            :src="form.imageUrl"
            :alt="form.title"
            width="640"
            class="size-full object-cover"
          />
          <div v-else class="flex size-full items-center justify-center">
            <UIcon name="i-lucide-clipboard-list" class="size-12 text-subtle" />
          </div>
          <span
            class="absolute top-1.5 right-1.5 rounded-md bg-dark px-2.5 py-1.5 text-[0.625rem] font-medium tracking-wider text-white uppercase"
          >
            {{ formStatusLabel(form.closedReason) }}
          </span>
        </div>

        <div
          class="flex shrink-0 items-center justify-between gap-4 bg-surface px-5 pt-5 pb-6"
        >
          <div class="flex min-w-0 flex-col gap-1">
            <h2 class="line-clamp-1 text-base leading-5 text-ink">
              {{ form.title }}
            </h2>
            <p class="line-clamp-1 text-xs leading-5 text-subtle">
              {{ responsesLabel(form) }}
            </p>
          </div>

          <UDropdownMenu :items="actionItems(form)" :content="{ align: 'end' }">
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              aria-label="Form actions"
              class="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/5 p-0 text-ink hover:bg-ink/15"
              @click.stop
            />
          </UDropdownMenu>
        </div>
      </article>

      <div
        v-if="!pagedForms.length"
        class="col-span-full flex items-center justify-center py-20 text-sm text-subtle"
      >
        {{
          searchQuery.trim()
            ? 'No forms match your search.'
            : archived
              ? 'No archived forms.'
              : 'No forms yet. Create one to start collecting leads.'
        }}
      </div>
    </div>

    <div
      class="mt-auto flex w-full min-w-0 items-center justify-center pt-0 pb-10 sm:justify-end"
    >
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="itemsPerPage"
        :sibling-count="siblingCount"
        :show-edges="showEdges"
        show-controls
        color="neutral"
        variant="outline"
      />
    </div>
  </div>

  <UModal
    v-model:open="isInfoOpen"
    title="What are forms?"
    :ui="{
      content: 'sm:max-w-120 rounded-lg bg-surface',
      title: 'text-sm font-medium uppercase tracking-widest text-ink',
      body: 'px-5 py-4 sm:px-6 sm:py-5',
    }"
  >
    <template #body>
      <div class="space-y-5 sm:space-y-6">
        <div class="space-y-2">
          <h3
            class="text-lg font-medium leading-tight tracking-widest uppercase text-ink sm:text-xl"
          >
            Capture leads anywhere
          </h3>
          <p class="text-sm leading-relaxed text-subtle">
            Visitors scan a QR code and fill in your form, no app or account
            needed.
          </p>
        </div>

        <div class="space-y-0">
          <div
            v-for="(item, index) in infoItems"
            :key="item.title"
            class="py-3 sm:py-3.5"
            :class="index < infoItems.length - 1 ? 'border-b border-line' : ''"
          >
            <div class="flex items-start gap-3">
              <UIcon
                :name="item.icon"
                class="mt-0.5 size-4.5 shrink-0 text-ink sm:size-5"
              />
              <div class="min-w-0">
                <p class="text-sm font-medium text-ink">{{ item.title }}</p>
                <p class="mt-1.5 text-sm leading-relaxed text-subtle">
                  {{ item.description }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="flex justify-end">
          <UButton
            label="Understood"
            color="neutral"
            class="h-10 text-sm justify-center rounded-full bg-ink px-5 font-medium text-ink-inverse hover:bg-ink/90"
            @click="closeInfo"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
