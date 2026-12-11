<script setup lang="ts">
// A detail page whose item is gone, or that couldn't load (`error` that isn't a 404).
const props = defineProps<{
  icon: string;
  title: string;
  description: string;
  backLabel: string;
  backIcon: string;
  error?: unknown;
}>();

const emit = defineEmits<{
  back: [];
  retry: [];
}>();

const isLoadFailure = computed(
  () => !!props.error && apiErrorStatus(props.error) !== 404
);
</script>

<template>
  <div
    class="flex flex-1 flex-col items-center justify-center gap-4 px-4 pt-20 pb-44 text-center sm:pb-48"
  >
    <div
      class="mb-2 flex size-16 items-center justify-center rounded-full bg-raised"
    >
      <UIcon
        :name="isLoadFailure ? 'i-lucide-cloud-off' : icon"
        class="size-7 text-ink"
      />
    </div>
    <h2 class="text-base font-medium tracking-widest text-ink uppercase">
      {{ isLoadFailure ? 'We couldn’t load this just now' : title }}
    </h2>
    <p class="max-w-md text-sm leading-relaxed text-muted">
      {{
        isLoadFailure
          ? 'Something hiccupped on the way, and it’s not on you. Give it another try in a moment.'
          : description
      }}
    </p>
    <div class="mt-2 flex flex-wrap items-center justify-center gap-2">
      <UButton
        v-if="isLoadFailure"
        label="Try Again"
        leading-icon="i-lucide-rotate-cw"
        color="neutral"
        class="h-10 cursor-pointer rounded-full bg-ink pr-6 pl-5 text-sm font-medium text-ink-inverse hover:bg-ink/90"
        @click="emit('retry')"
      />
      <UButton
        :label="backLabel"
        :leading-icon="backIcon"
        color="neutral"
        class="h-10 cursor-pointer rounded-full pr-6 pl-5 text-sm font-medium"
        :class="
          isLoadFailure
            ? 'bg-raised text-ink hover:bg-line'
            : 'bg-ink text-ink-inverse hover:bg-ink/90'
        "
        @click="emit('back')"
      />
    </div>
  </div>
</template>
