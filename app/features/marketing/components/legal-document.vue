<script setup lang="ts">
defineProps<{
  title: string;
  sections: {
    id: string;
    title: string;
    body?: string[];
    bullets?: string[];
  }[];
  contactLabel: string;
  contactEmail: string;
}>();
</script>

<template>
  <div class="grid gap-10 lg:grid-cols-[14rem_1fr] lg:gap-16">
    <nav :aria-label="`${title} sections`" class="hidden lg:block">
      <div class="sticky top-8">
        <p class="text-xs uppercase tracking-[0.15rem] text-subtle">
          On this page
        </p>
        <ol class="mt-4 space-y-1 border-l border-line">
          <li v-for="(section, index) in sections" :key="section.id">
            <a
              :href="`#${section.id}`"
              class="-ml-px flex gap-3 border-l border-transparent py-1.5 pl-4 text-sm text-subtle transition-colors hover:border-ink hover:text-ink"
            >
              <span class="w-5 shrink-0 tabular-nums text-subtle">
                {{ String(index + 1).padStart(2, '0') }}
              </span>
              {{ section.title }}
            </a>
          </li>
        </ol>
      </div>
    </nav>

    <article class="min-w-0 max-w-3xl">
      <h2 class="text-xl font-light uppercase tracking-[0.15rem] sm:text-2xl">
        {{ title }}
      </h2>

      <div class="mt-6 border-t border-ink/10">
        <section
          v-for="(section, index) in sections"
          :id="section.id"
          :key="section.id"
          class="scroll-mt-8 border-b border-ink/10 py-8 sm:py-10"
        >
          <h3 class="flex items-baseline gap-4 sm:gap-6">
            <span class="w-6 shrink-0 text-sm tracking-[0.15rem] text-subtle">
              {{ String(index + 1).padStart(2, '0') }}
            </span>
            <span class="text-base uppercase leading-normal tracking-[0.15rem]">
              {{ section.title }}
            </span>
          </h3>
          <div class="ps-10 sm:ps-12">
            <p
              v-for="paragraph in section.body || []"
              :key="paragraph"
              class="mt-4 text-sm leading-7 text-soft sm:text-base sm:leading-8"
            >
              {{ paragraph }}
            </p>
            <ul
              v-if="section.bullets?.length"
              class="mt-4 space-y-2 ps-4 text-sm text-soft sm:text-base"
            >
              <li
                v-for="bullet in section.bullets"
                :key="bullet"
                class="list-disc leading-7 sm:leading-8"
              >
                {{ bullet }}
              </li>
            </ul>
          </div>
        </section>
      </div>

      <div
        class="mt-10 flex flex-col items-center gap-4 rounded-xl border border-line bg-surface p-5 text-center sm:flex-row sm:justify-between sm:p-6 sm:text-left"
      >
        <p class="text-sm font-medium">{{ contactLabel }}</p>
        <UButton
          :to="`mailto:${contactEmail}`"
          icon="i-lucide-mail"
          color="neutral"
          variant="outline"
          size="lg"
          :label="contactEmail"
        />
      </div>
    </article>
  </div>
</template>
