<script setup lang="ts">
/** Hex brand color; '' means none, so emails fall back to the platform dark. */
const color = defineModel<string>({ required: true });

const FALLBACK = '#121212';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const isValid = computed(() => !color.value || HEX_COLOR.test(color.value));
const swatch = computed(() =>
  isValid.value && color.value ? color.value : FALLBACK
);

function clearColor() {
  color.value = '';
}

function pick(value: string | undefined) {
  if (value) color.value = value.toLowerCase();
}
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center gap-2">
      <UPopover
        :content="{ align: 'start', side: 'bottom', sideOffset: 8 }"
        :ui="{ content: 'border border-line bg-surface p-3' }"
      >
        <button
          type="button"
          class="flex size-[47px] shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-line bg-raised hover:bg-line"
          aria-label="Pick brand color"
        >
          <span
            class="size-6 rounded-full ring-1 ring-ink/15 ring-inset"
            :style="{ backgroundColor: swatch }"
          />
        </button>
        <template #content>
          <UColorPicker
            :model-value="swatch"
            size="sm"
            @update:model-value="pick"
          />
        </template>
      </UPopover>
      <UInput
        v-model.trim="color"
        :color="isValid ? 'neutral' : 'error'"
        :highlight="!isValid"
        maxlength="7"
        placeholder="#121212"
        spellcheck="false"
        aria-label="Brand color hex"
        class="min-w-0 flex-1"
        :ui="{
          base: 'h-[47px] rounded-[4px] border-line bg-raised font-mono text-sm text-ink placeholder:text-ink/50',
        }"
      />
      <UButton
        v-if="color"
        type="button"
        label="Clear"
        color="neutral"
        variant="ghost"
        class="h-10 shrink-0 cursor-pointer rounded-full px-4 text-sm text-ink hover:bg-raised"
        @click="clearColor"
      />
    </div>
    <p v-if="!isValid" class="text-xs text-error">
      Use a 6-digit hex color like&nbsp;#2b5597.
    </p>
  </div>
</template>
