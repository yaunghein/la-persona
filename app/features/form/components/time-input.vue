<script setup lang="ts">
import type { FormTimeAnswerValue } from '~/features/form/utils/form-answers';

const time = defineModel<FormTimeAnswerValue>({ required: true });

// Native inputs: inside a UFormField with an error, every UInput turns red,
// but only the part that's wrong should. A lone "0" can still become "05".
const isHourOutOfRange = computed(
  () => Number(time.value.hour) > 12 || time.value.hour === '00'
);
const isMinuteOutOfRange = computed(() => Number(time.value.minute) > 59);

function setDigits(part: 'hour' | 'minute', event: Event) {
  const input = event.target as HTMLInputElement;
  input.value = input.value.replace(/\D/g, '').slice(0, 2);
  time.value[part] = input.value;
}

const partClass =
  'h-12 w-16 rounded-[4px] bg-raised text-center text-sm font-medium text-ink tabular-nums ring ring-inset placeholder:font-normal placeholder:text-subtle/50 sm:text-base focus:outline-none focus-visible:ring-2';
</script>

<template>
  <div class="flex items-center gap-2">
    <input
      :value="time.hour"
      inputmode="numeric"
      placeholder="hh"
      aria-label="Hour"
      maxlength="2"
      :aria-invalid="isHourOutOfRange"
      :class="[
        partClass,
        isHourOutOfRange
          ? 'ring-error'
          : 'ring-accented focus-visible:ring-inverted',
      ]"
      @input="setDigits('hour', $event)"
    />
    <span class="text-sm text-subtle sm:text-base">:</span>
    <input
      :value="time.minute"
      inputmode="numeric"
      placeholder="mm"
      aria-label="Minutes"
      maxlength="2"
      :aria-invalid="isMinuteOutOfRange"
      :class="[
        partClass,
        isMinuteOutOfRange
          ? 'ring-error'
          : 'ring-accented focus-visible:ring-inverted',
      ]"
      @input="setDigits('minute', $event)"
    />
    <div
      role="radiogroup"
      aria-label="AM or PM"
      class="ml-1 flex h-12 items-center gap-0.5 rounded-[4px] bg-raised p-0.5 ring ring-inset ring-accented"
    >
      <button
        v-for="period in ['AM', 'PM'] as const"
        :key="period"
        type="button"
        role="radio"
        :aria-checked="time.period === period"
        class="h-full cursor-pointer rounded-xs px-3 text-sm font-medium sm:text-base"
        :class="
          time.period === period
            ? 'bg-ink text-ink-inverse'
            : 'text-subtle hover:text-ink'
        "
        @click="time.period = period"
      >
        {{ period }}
      </button>
    </div>
  </div>
</template>
