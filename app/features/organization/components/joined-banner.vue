<script setup lang="ts">
defineProps<{ name: string }>();
defineEmits<{ close: [] }>();
</script>

<template>
  <div
    role="status"
    class="relative -mx-4 -mt-4 mb-4 flex items-center justify-center border-y border-ink/20 bg-ink/5 px-10 py-2 sm:-mx-6 sm:-mt-6 sm:mb-6"
  >
    <p
      class="text-center text-xs font-medium uppercase tracking-widest text-ink sm:text-sm"
    >
      You joined <span class="font-bold">{{ name }}</span
      >. Welcome&nbsp;in!
    </p>
    <UButton
      icon="i-lucide-x"
      color="neutral"
      variant="ghost"
      aria-label="Dismiss"
      class="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full p-1 text-ink hover:bg-ink/10"
      :ui="{ leadingIcon: 'size-4' }"
      @click="$emit('close')"
    />
  </div>
</template>
