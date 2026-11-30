<script setup lang="ts">
import type { FaqSection } from '~~/shared/contracts/marketing';

const props = defineProps<{
  title: string;
  sections: FaqSection[];
}>();

const sectionItems = computed(() =>
  props.sections.map((section, index) => ({
    value: section.id,
    number: String(index + 1).padStart(2, '0'),
    label: section.title,
    questions: section.items.map((item) => ({
      value: item.id,
      label: item.question,
      answer: item.answer,
    })),
  }))
);
</script>

<template>
  <div class="mx-auto flex max-w-225 flex-col items-center gap-12 sm:gap-18">
    <h2
      class="text-center text-xl font-light uppercase leading-normal tracking-[0.2rem] sm:text-[2rem] sm:tracking-[0.2rem]"
    >
      {{ title }}
    </h2>

    <div class="flex w-full flex-col gap-10 sm:gap-13">
      <!-- Hidden panels stay mounted so every answer is in the SSR HTML. -->
      <UAccordion
        :items="sectionItems"
        type="multiple"
        :unmount-on-hide="false"
        trailing-icon="i-lucide-plus"
        class="border-t border-ink/10"
        :ui="{
          item: 'border-b border-ink/10 last:border-b',
          trigger:
            'cursor-pointer gap-4 py-4 font-light text-ink transition-colors hover:text-ink/80 sm:gap-8 sm:py-5',
          trailingIcon:
            'size-5 text-ink/50 group-data-[state=open]:rotate-45 motion-reduce:transition-none sm:size-6',
          content: 'motion-reduce:animate-none',
          body: 'pb-4 sm:pb-6',
        }"
      >
        <template #default="{ item }">
          <span class="flex items-baseline gap-4 sm:gap-8">
            <span
              class="w-6 shrink-0 text-sm tracking-[0.15rem] text-gold sm:w-10 sm:text-xl sm:tracking-[0.15rem]"
            >
              {{ item.number }}
            </span>
            <span
              class="text-sm uppercase leading-normal tracking-[0.15rem] sm:text-xl sm:tracking-[0.15rem]"
            >
              {{ item.label }}
            </span>
          </span>
        </template>

        <template #body="{ item }">
          <UAccordion
            :items="item.questions"
            type="multiple"
            :unmount-on-hide="false"
            trailing-icon="i-lucide-plus"
            class="ps-10 sm:ps-18"
            :ui="{
              item: 'border-t border-ink/5',
              trigger:
                'cursor-pointer gap-6 py-4 text-sm font-light leading-snug tracking-[0.03rem] text-ink/80 transition-colors hover:text-ink data-[state=open]:text-ink sm:py-5 sm:text-base',
              trailingIcon:
                'size-4 text-ink/40 group-data-[state=open]:rotate-45 motion-reduce:transition-none',
              content: 'motion-reduce:animate-none',
              body: 'max-w-160 pb-5 text-xs font-light leading-relaxed tracking-[0.035rem] text-ink/50 sm:pb-6 sm:text-sm sm:tracking-[0.056rem]',
            }"
          >
            <template #body="{ item: question }">
              <UiRichText :content="question.answer" />
            </template>
          </UAccordion>
        </template>
      </UAccordion>

      <div
        class="text-center font-light leading-normal tracking-[0.035rem] text-ink/50 text-sm sm:tracking-[0.056rem]"
      >
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>
