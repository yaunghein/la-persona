<script setup lang="ts">
// Circles are people, rounded squares are teams. With no photo, initials sit
// on a color hashed from the name, so a person looks the same everywhere.
const props = withDefaults(
  defineProps<{
    name: string;
    src?: string | null;
    size?: 24 | 32 | 40 | 64;
    shape?: 'person' | 'team';
  }>(),
  { src: null, size: 32, shape: 'person' }
);

const SIZE_CLASSES = {
  24: 'size-6',
  32: 'size-8',
  40: 'size-10',
  64: 'size-16',
};

const hasImageError = ref(false);
watch(
  () => props.src,
  () => {
    hasImageError.value = false;
  }
);

const showImage = computed(() => Boolean(props.src) && !hasImageError.value);

// First letter of the first and last words; one word gives one letter.
const initials = computed(() => {
  const words = props.name.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) ?? [];
  const picked = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return picked
    .map((word) => Array.from(word)[0]!.toLocaleUpperCase())
    .join('');
});
</script>

<template>
  <span
    data-ph-mask
    class="inline-flex shrink-0 items-center justify-center overflow-hidden select-none"
    :class="[
      SIZE_CLASSES[size],
      shape === 'team' ? 'rounded-[25%]' : 'rounded-full',
      !showImage && 'avatar-tint',
    ]"
    :style="
      showImage
        ? undefined
        : { '--avatar-hue': avatarHue(name), fontSize: `${size * 0.025}rem` }
    "
    :role="showImage ? undefined : 'img'"
    :aria-label="showImage ? undefined : name || undefined"
  >
    <NuxtImg
      v-if="showImage"
      :src="src!"
      :alt="name"
      :width="size * 2"
      :height="size * 2"
      class="size-full object-cover"
      @error="hasImageError = true"
    />
    <span v-else class="font-medium leading-none" aria-hidden="true">
      {{ initials }}
    </span>
  </span>
</template>
