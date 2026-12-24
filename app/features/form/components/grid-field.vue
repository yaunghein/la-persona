<script setup lang="ts">
import type {
  FormField,
  FormFieldOption,
  FormGridAnswer,
} from '~~/shared/contracts/form';

const props = defineProps<{ field: FormField }>();

const answer = defineModel<FormGridAnswer>({ required: true });

const scroller = ref<HTMLElement | null>(null);
const isOverflowing = ref(false);
const columnCount = computed(() => props.field.options?.length ?? 1);

const gridPicks = (row: FormFieldOption) => [answer.value[row.id] ?? []].flat();

function pickColumn(
  row: FormFieldOption,
  column: FormFieldOption,
  checked: boolean
) {
  const picks = { ...answer.value };
  if (props.field.type === 'radio_grid') {
    picks[row.id] = column.id;
  } else {
    // Kept in column order, so the stored list doesn't depend on click order.
    const ids = (props.field.options ?? [])
      .filter((option) =>
        option.id === column.id ? checked : gridPicks(row).includes(option.id)
      )
      .map((option) => option.id);
    if (ids.length) picks[row.id] = ids;
    else delete picks[row.id];
  }
  answer.value = picks;
}

function clearRow(row: FormFieldOption) {
  const picks = { ...answer.value };
  delete picks[row.id];
  answer.value = picks;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      class="flex items-baseline justify-between gap-4 text-sm leading-5 font-medium sm:text-base"
    >
      <p class="text-soft">
        {{
          field.type === 'radio_grid'
            ? 'Select one answer per row.'
            : 'Select all that apply.'
        }}
      </p>
      <p v-if="isOverflowing" class="shrink-0 text-[0.8125rem] text-ink">
        Scroll horizontally
      </p>
    </div>
    <div class="overflow-hidden rounded-[4px] border border-line bg-raised">
      <div ref="scroller" class="hide-scrollbar relative overflow-x-auto">
        <!-- Row labels can be long bilingual sentences, so the label column stays wide and wraps between words; break-word still splits a Burmese run that can't fit. -->
        <div
          class="w-full [--grid-template:var(--label-width)_repeat(var(--grid-columns),minmax(6.5rem,1fr))] [--label-width:9rem] sm:[--label-width:13rem]"
          :style="{
            '--grid-columns': columnCount,
            minWidth: `calc(var(--label-width) + ${columnCount} * 6.5rem)`,
          }"
        >
          <div
            class="grid min-h-10 grid-cols-(--grid-template) items-center py-1"
            aria-hidden="true"
          >
            <span
              class="sticky left-0 z-1 self-stretch border-r border-line-strong bg-raised"
            />
            <span
              v-for="column in field.options"
              :key="column.id"
              :lang="textLang(column.label)"
              class="min-w-0 px-2 text-center text-[0.8125rem] leading-4 font-medium wrap-break-word text-soft"
            >
              {{ column.label }}
            </span>
          </div>
          <div
            v-for="row in field.rows"
            :key="row.id"
            :role="field.type === 'radio_grid' ? 'radiogroup' : 'group'"
            :aria-labelledby="`grid-row-${field.id}-${row.id}`"
            class="grid min-h-12 grid-cols-(--grid-template) items-stretch border-t border-line-strong"
          >
            <div
              class="sticky left-0 z-1 flex min-w-0 items-center justify-between gap-1 border-r border-line-strong bg-raised py-2 pr-1 pl-3"
            >
              <span
                :id="`grid-row-${field.id}-${row.id}`"
                :lang="textLang(row.label)"
                class="min-w-0 text-sm font-medium wrap-break-word text-ink sm:text-base"
              >
                {{ row.label }}
              </span>
              <!-- A picked radio can't be unpicked, so optional rows get a way back. Its space is always kept so picking doesn't shift the row. -->
              <button
                v-if="field.type === 'radio_grid' && !field.required"
                type="button"
                class="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-subtle hover:bg-line hover:text-ink"
                :class="{ invisible: !gridPicks(row).length }"
                :aria-label="`Clear ${row.label}`"
                @click="clearRow(row)"
              >
                <UIcon name="i-lucide-x" class="size-3.5" />
              </button>
            </div>
            <label
              v-for="column in field.options"
              :key="column.id"
              class="flex cursor-pointer items-center justify-center"
            >
              <span class="relative flex shrink-0">
                <input
                  :type="field.type === 'radio_grid' ? 'radio' : 'checkbox'"
                  :name="`grid-${field.id}-${row.id}`"
                  :value="column.id"
                  :checked="gridPicks(row).includes(column.id)"
                  class="peer size-4.5 cursor-pointer appearance-none border-2 border-ink/40 transition-colors checked:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink/40"
                  :class="
                    field.type === 'radio_grid'
                      ? 'rounded-full checked:border-[0.3125rem]'
                      : 'rounded-[3px] checked:bg-ink'
                  "
                  @change="
                    pickColumn(
                      row,
                      column,
                      ($event.target as HTMLInputElement).checked
                    )
                  "
                />
                <UIcon
                  v-if="field.type === 'checkbox_grid'"
                  name="i-lucide-check"
                  class="pointer-events-none absolute inset-0.5 hidden size-3.5 text-ink-inverse peer-checked:block"
                />
              </span>
              <span class="sr-only">{{ column.label }}</span>
            </label>
          </div>
        </div>
      </div>
    </div>
    <UiScrollBar v-model:overflowing="isOverflowing" :target="scroller" />
  </div>
</template>
