<script lang="ts" setup>
// A line between two parts of a page, dragged to give one more room and the
// other less (WAI-ARIA: a focusable separator with its value). From the
// keyboard, ← and → move it, Home and End take it to its ends; a double
// click puts it back where it was at first.
const props = defineProps<{
  /** "Ancho del orden del culto". */
  label: string;
  min: number;
  max: number;
  /** Where a double click puts it back. */
  initial: number;
  /** The width is of the part on its right: dragged right, it narrows. */
  reverse?: boolean;
}>();
const width = defineModel<number>({ required: true });

const STEP = 16;
const sign = computed(() => props.reverse
  ? -1
  : 1);
const clamp = (v: number) => Math.round(Math.min(props.max, Math.max(props.min, v)));

const dragging = ref(false);
let startX = 0;
let startWidth = 0;
function onDown(e: PointerEvent) {
  if (e.button !== 0)
    return;
  e.preventDefault();
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  dragging.value = true;
  startX = e.clientX;
  startWidth = width.value;
}
function onMove(e: PointerEvent) {
  if (dragging.value)
    width.value = clamp(startWidth + sign.value * (e.clientX - startX));
}
function onUp() {
  dragging.value = false;
}
function onKey(e: KeyboardEvent) {
  const next = {
    ArrowLeft: width.value - sign.value * STEP,
    ArrowRight: width.value + sign.value * STEP,
    Home: props.reverse ? props.max : props.min,
    End: props.reverse ? props.min : props.max,
  }[e.key];
  if (next === undefined)
    return;
  e.preventDefault();
  width.value = clamp(next);
}
</script>

<template>
  <div
    class="resize-handle relative flex w-5 shrink-0 cursor-col-resize touch-none select-none flex-col items-center self-stretch outline-none"
    :class="{ 'resize-handle--on': dragging }"
    role="separator"
    aria-orientation="vertical"
    tabindex="0"
    :aria-label="label"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="clamp(width)"
    :title="`${label}: arrastra para ajustar; doble clic, como al principio`"
    data-resize-handle
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @dblclick="width = initial"
    @keydown="onKey"
  >
    <span class="resize-handle__line absolute inset-y-0 w-px rounded-full bg-(--ui-border)" aria-hidden="true" />
    <!-- Its grip stays in sight while the page scrolls past a tall column. -->
    <span class="resize-handle__grip sticky top-[40vh] mt-24 grid h-10 w-2.5 place-items-center rounded-full bg-default ring-1 ring-(--ui-border-accented)" aria-hidden="true">
      <span class="h-5 w-0.5 rounded-full bg-(--ui-border-accented)" />
    </span>
  </div>
</template>

<style scoped>
.resize-handle__line,
.resize-handle__grip {
  transition:
    background-color 120ms ease,
    box-shadow 120ms ease;
}
.resize-handle:hover .resize-handle__line,
.resize-handle:focus-visible .resize-handle__line,
.resize-handle--on .resize-handle__line {
  width: 2px;
  background: var(--ui-primary);
}
.resize-handle:hover .resize-handle__grip,
.resize-handle:focus-visible .resize-handle__grip,
.resize-handle--on .resize-handle__grip {
  box-shadow: 0 0 0 2px var(--ui-primary);
}
@media (prefers-reduced-motion: reduce) {
  .resize-handle__line,
  .resize-handle__grip {
    transition: none;
  }
}
</style>
