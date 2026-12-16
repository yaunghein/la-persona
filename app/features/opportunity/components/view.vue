<script setup lang="ts">
import {
  EXPERIENCE_LEVEL_LABELS,
  OPPORTUNITY_TYPE_LABELS,
  WORK_MODE_LABELS,
  type OpportunityDetail,
} from '~~/shared/contracts/opportunity';

// The opportunity as members read it. Organizers see the same on Details.
const props = defineProps<{
  opportunity: OpportunityDetail;
  communityName: string;
  /** The community's zone, which the deadline day is counted in. */
  timeZone: string;
}>();

const facts = computed(() => [
  {
    icon: 'i-lucide-map-pin',
    label: 'Where',
    value: props.opportunity.location
      ? `${WORK_MODE_LABELS[props.opportunity.workMode]} • ${props.opportunity.location}`
      : WORK_MODE_LABELS[props.opportunity.workMode],
  },
  {
    icon: 'i-lucide-clock-3',
    label: 'Type',
    value: OPPORTUNITY_TYPE_LABELS[props.opportunity.type],
  },
  {
    icon: 'i-lucide-graduation-cap',
    label: 'Experience',
    value: EXPERIENCE_LEVEL_LABELS[props.opportunity.experienceLevel],
  },
  {
    icon: 'i-lucide-banknote',
    label: 'Compensation',
    value: props.opportunity.compensation || 'Not shared',
  },
]);

const meta = computed(() =>
  [
    postedAgoLabel(props.opportunity.createdAt),
    deadlineLabel(props.opportunity.deadline, props.timeZone),
    props.opportunity.openings
      ? `${props.opportunity.openings} ${props.opportunity.openings === 1 ? 'opening' : 'openings'}`
      : null,
  ].filter(Boolean)
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-4 rounded-lg bg-surface p-6">
      <div class="flex items-center gap-3">
        <UAvatar
          width="80"
          height="80"
          :src="opportunity.companyLogoUrl || undefined"
          :alt="opportunity.companyName || communityName"
          icon="i-lucide-building-2"
          :ui="{
            root: 'size-10 shrink-0 rounded-md bg-raised',
            icon: 'size-5 text-subtle',
          }"
        />
        <p class="text-sm font-medium text-ink">
          {{ opportunity.companyName || communityName }}
        </p>
      </div>
      <p class="flex flex-wrap gap-x-2 gap-y-1 text-sm text-subtle">
        <template v-for="(item, index) in meta" :key="item ?? index">
          <span v-if="index" aria-hidden="true">•</span>
          <span>{{ item }}</span>
        </template>
      </p>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div
        v-for="fact in facts"
        :key="fact.label"
        class="flex min-h-27 flex-col justify-between gap-4 rounded-lg bg-surface p-6"
      >
        <p
          class="flex items-center gap-2 text-xs font-medium tracking-[1.2px] text-subtle uppercase"
        >
          <UIcon :name="fact.icon" class="size-4" />
          {{ fact.label }}
        </p>
        <p class="text-xl leading-snug font-medium text-ink">
          {{ fact.value }}
        </p>
      </div>
    </div>

    <section
      v-if="opportunity.description"
      class="flex flex-col gap-4 rounded-lg bg-surface p-6"
    >
      <UiRichText
        :content="opportunity.description"
        class="text-sm leading-relaxed text-subtle"
      />
    </section>

    <section
      v-if="opportunity.companyName && opportunity.companyAbout"
      class="flex flex-col gap-4 rounded-lg bg-surface p-6"
    >
      <h2 class="text-xl font-medium tracking-[0.125rem] text-ink uppercase">
        About {{ opportunity.companyName }}
      </h2>
      <p
        :lang="textLang(opportunity.companyAbout)"
        class="text-sm leading-relaxed whitespace-pre-line text-subtle"
      >
        {{ opportunity.companyAbout }}
      </p>
    </section>
  </div>
</template>
