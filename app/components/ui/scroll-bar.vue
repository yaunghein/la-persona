<script setup lang="ts">
// Mobile browsers hide native scrollbars and ignore their styling, so the
// bar is drawn here. Keyboards and screen readers scroll the target itself.
const props = defineProps<{ target: HTMLElement | null }>();

const isOverflowing = defineModel<boolean>('overflowing', { default: false });

const target = toRef(props, 'target');
const { x } = useScroll(target);
const scrollWidth = ref(0);
const clientWidth = ref(0);

function measure() {
  if (!props.target) return;
  scrollWidth.value = props.target.scrollWidth;
  clientWidth.value = props.target.clientWidth;
}
useResizeObserver(target, measure);
useResizeObserver(
  () => props.target?.firstElementChild as HTMLElement | undefined,
  measure
);
watchEffect(() => {
  isOverflowing.value = scrollWidth.value > clientWidth.value + 1;
});

const track = ref<HTMLElement | null>(null);
const { width: trackWidth } = useElementSize(track);
const maxScroll = computed(() => scrollWidth.value - clientWidth.value);
const thumbWidth = computed(() =>
  scrollWidth.value
    ? (trackWidth.value * clientWidth.value) / scrollWidth.value
    : 0
);
const travel = computed(() => trackWidth.value - thumbWidth.value);
const thumbOffset = computed(() =>
  maxScroll.value ? (x.value / maxScroll.value) * travel.value : 0
);

let dragStart: { pointerX: number; scrollLeft: number } | null = null;

function startDrag(event: PointerEvent) {
  if (!props.target || !track.value) return;
  const onThumb = (event.target as HTMLElement).dataset.thumb !== undefined;
  if (!onThumb && travel.value) {
    const left = track.value.getBoundingClientRect().left;
    const offset = event.clientX - left - thumbWidth.value / 2;
    props.target.scrollLeft = (offset / travel.value) * maxScroll.value;
  }
  dragStart = {
    pointerX: event.clientX,
    scrollLeft: props.target.scrollLeft,
  };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function drag(event: PointerEvent) {
  if (!dragStart || !props.target || !travel.value) return;
  props.target.scrollLeft =
    dragStart.scrollLeft +
    ((event.clientX - dragStart.pointerX) / travel.value) * maxScroll.value;
}

function endDrag() {
  dragStart = null;
}
</script>

<template>
  <div
    v-if="isOverflowing"
    class="cursor-pointer touch-none rounded-full bg-raised p-0.5 select-none"
    aria-hidden="true"
    @pointerdown="startDrag"
    @pointermove="drag"
    @pointerup="endDrag"
    @pointercancel="endDrag"
  >
    <div ref="track" class="h-2">
      <div
        data-thumb
        class="h-full rounded-full bg-subtle"
        :style="{
          width: `${thumbWidth}px`,
          transform: `translateX(${thumbOffset}px)`,
        }"
      />
    </div>
  </div>
</template>
