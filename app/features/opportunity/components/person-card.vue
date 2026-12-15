<script setup lang="ts">
import type { OpportunityPerson } from '~~/shared/contracts/opportunity';
import { communityCardPath } from '~~/shared/utils/routes';

// Someone's community card in short: the poster, an interview contact or an applicant.
defineProps<{
  person: OpportunityPerson;
  /** Small caption above the name, e.g. "Posted by". */
  caption?: string;
  /** Why you'd reach this person, behind an info button next to the caption. */
  description?: string;
}>();
</script>

<template>
  <div class="flex flex-col gap-4 rounded-lg bg-surface p-5">
    <div v-if="caption" class="flex items-center gap-1.5">
      <p class="text-xs font-medium tracking-[1.2px] text-subtle uppercase">
        {{ caption }}
      </p>
      <UPopover
        v-if="description"
        :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
        :ui="{ content: 'max-w-64 border border-line bg-surface p-3' }"
      >
        <UButton
          icon="i-material-symbols:info-outline"
          color="neutral"
          variant="ghost"
          :aria-label="`About ${caption}`"
          :ui="{ leadingIcon: 'size-3.5' }"
          class="size-3.5 cursor-pointer p-0 text-subtle hover:bg-transparent hover:text-ink"
        />
        <template #content>
          <p class="text-sm leading-relaxed text-ink">{{ description }}</p>
        </template>
      </UPopover>
    </div>
    <div class="flex items-center gap-4">
      <UAvatar
        width="112"
        height="112"
        :src="person.avatarUrl || undefined"
        :alt="person.name"
        icon="i-lucide-user"
        :ui="{ root: 'size-14 shrink-0 bg-raised', icon: 'size-6 text-subtle' }"
      />
      <div class="min-w-0 space-y-1">
        <p
          class="truncate text-base font-medium tracking-[1px] text-ink uppercase"
        >
          {{ person.name }}
        </p>
        <p
          v-if="person.position || person.company"
          class="flex flex-wrap items-center gap-x-2 text-[0.8125rem] text-subtle"
        >
          <span v-if="person.position">{{ person.position }}</span>
          <span v-if="person.position && person.company" aria-hidden="true"
            >•</span
          >
          <span v-if="person.company">{{ person.company }}</span>
        </p>
      </div>
    </div>
    <div class="flex flex-col">
      <a
        :href="`mailto:${person.email}`"
        class="flex items-center gap-3 border-b border-line py-2.5 text-sm text-ink hover:text-subtle"
      >
        <UIcon name="i-lucide-mail" class="size-4 shrink-0 text-subtle" />
        <span class="truncate">{{ person.email }}</span>
      </a>
      <a
        v-if="person.phone"
        :href="`tel:${person.phone}`"
        class="flex items-center gap-3 py-2.5 text-sm text-ink hover:text-subtle"
      >
        <UIcon name="i-lucide-phone" class="size-4 shrink-0 text-subtle" />
        <span class="truncate">{{ person.phone }}</span>
      </a>
    </div>
    <UButton
      v-if="person.cardSlug"
      label="View Persona Card"
      leading-icon="i-lucide-eye"
      color="neutral"
      :to="communityCardPath(person.cardSlug)"
      target="_blank"
      class="h-10 w-fit cursor-pointer justify-center rounded-full bg-raised pr-6 pl-5 text-sm font-medium text-ink hover:bg-line"
    />
  </div>
</template>
