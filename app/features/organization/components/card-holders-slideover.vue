<script setup lang="ts">
import { format } from 'date-fns';

const props = defineProps<{ cardSlug: string }>();
const open = defineModel<boolean>('open', { required: true });

const { data: holders, isPending } = useCardHoldersQuery(() => props.cardSlug, {
  enabled: open,
});

function contactCountLabel(count: number) {
  return count === 1 ? '1 contact' : `${count} contacts`;
}
</script>

<template>
  <USlideover
    v-model:open="open"
    side="right"
    inset
    title="Holders"
    :ui="{
      header: 'border-b-2 border-raised px-6 py-6',
      title: 'text-sm font-medium tracking-[1.4px] text-ink uppercase',
      body: 'px-6 py-6',
    }"
  >
    <template #body>
      <div v-if="isPending" class="flex flex-col gap-3">
        <USkeleton v-for="i in 3" :key="i" class="h-12 w-full rounded-md" />
      </div>
      <ol v-else-if="holders?.length">
        <li
          v-for="(holder, index) in holders"
          :key="holder.id"
          class="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3"
        >
          <div class="flex flex-col items-center">
            <span
              class="mt-1.5 size-2 shrink-0 rounded-full"
              :class="holder.endedAt ? 'bg-line' : 'bg-green'"
            />
            <span
              v-if="index < holders.length - 1"
              class="mt-1 w-px flex-1 bg-raised"
            />
          </div>
          <div class="flex items-start justify-between gap-4 pb-5">
            <div class="min-w-0" data-ph-mask>
              <p class="truncate text-sm font-medium text-ink">
                {{ holder.holderName }}
              </p>
              <p class="truncate text-sm text-subtle">
                {{ holder.holderEmail }}
              </p>
            </div>
            <div class="shrink-0 text-right">
              <p class="text-sm text-ink">
                {{ format(new Date(holder.startedAt), 'd MMM yyyy') }}
                –
                {{
                  holder.endedAt
                    ? format(new Date(holder.endedAt), 'd MMM yyyy')
                    : 'Now'
                }}
              </p>
              <p class="text-xs text-subtle">
                {{ contactCountLabel(holder.contactCount) }}
              </p>
            </div>
          </div>
        </li>
      </ol>
      <p v-else class="text-sm text-subtle">
        No one has held this card&nbsp;yet.
      </p>
    </template>
  </USlideover>
</template>
