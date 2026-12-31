<script lang="ts" setup>
import { GRIP, HOLD_MS } from "~/utils/culto/touch-drag";

// A row that a finger slides to the left to take it out, as in mail: a short
// slide leaves «Quitar» in sight, to tap it; a long one does it at once.
// The button is there for the keyboard and screen readers too (reaching it
// opens the row). Vertical moves are the list's own.
const props = defineProps<{
  /** What is taken out, for the button's name. */
  label: string;
  /** What the button does, before that name. */
  action?: string;
  /** A row of one line: the icon beside the word. */
  thin?: boolean;
  disabled?: boolean;
  /** It is also dragged (utils/culto/touch-drag.ts): its handle, or a held finger, are not a slide. */
  draggable?: boolean;
}>();
const emit = defineEmits<{ remove: [] }>();

/** Room of the button, in px. */
const OPEN = 88;
/** Less than this is a tap. */
const SLACK = 8;

const row = useTemplateRef<HTMLElement>("row");
const offset = ref(0);
const dragging = ref(false);
/** Far enough: letting go takes it out. */
const armed = computed(() => !!row.value && offset.value > Math.max(OPEN * 1.4, row.value.clientWidth * 0.5));

let start: { id: number; x: number; y: number; from: number; at: number } | null = null;
let moved = false;

function down(e: PointerEvent) {
  moved = false;
  if (props.disabled || e.pointerType === "mouse" || !e.isPrimary)
    return;
  if (props.draggable && (e.target as Element).closest(`.${GRIP}`))
    return;
  start = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    from: offset.value,
    at: e.timeStamp,
  };
}
function move(e: PointerEvent) {
  if (!start || e.pointerId !== start.id)
    return;
  const dx = start.x - e.clientX;
  if (!dragging.value) {
    if (props.draggable && e.timeStamp - start.at >= HOLD_MS) {
      start = null;
      return;
    }
    if (Math.abs(dx) < SLACK || Math.abs(dx) < Math.abs(e.clientY - start.y))
      return;
    dragging.value = true;
    moved = true;
    row.value?.setPointerCapture(e.pointerId);
  }
  offset.value = Math.max(0, start.from + dx);
}
function up() {
  if (dragging.value) {
    if (armed.value)
      emit("remove");
    offset.value = !armed.value && offset.value > OPEN / 2
      ? OPEN
      : 0;
  }
  start = null;
  dragging.value = false;
}
/** The browser took the gesture (a scroll): as it was. */
function cancel() {
  if (dragging.value)
    offset.value = 0;
  start = null;
  dragging.value = false;
}
/** The click that ends a slide does not go to the element; one on an open row closes it. */
function click(e: MouseEvent) {
  if (!moved && !offset.value)
    return;
  e.stopPropagation();
  e.preventDefault();
  if (!moved)
    offset.value = 0;
  moved = false;
}
onClickOutside(row, () => (offset.value = 0));
</script>

<template>
  <div
    ref="row"
    class="relative rounded-item"
    :class="{ 'touch-pan-y overflow-hidden': !disabled }"
    :data-vaul-no-drag="disabled ? undefined : ''"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
  >
    <div
      v-if="!disabled"
      class="absolute inset-y-0 end-0 flex justify-end overflow-hidden rounded-item bg-error text-inverted"
      :class="{ 'transition-[width] duration-200 motion-reduce:transition-none': !dragging }"
      :style="{ width: `${offset}px` }"
    >
      <button
        type="button"
        class="flex shrink-0 items-center justify-center text-xs font-semibold"
        :class="[thin ? 'gap-1' : 'flex-col gap-0.5', { 'underline underline-offset-2': armed }]"
        :style="{ width: `${OPEN}px` }"
        :aria-label="`${action ?? 'Quitar del culto'}: ${label}`"
        data-order-remove
        @focus="offset ||= OPEN"
        @click="emit('remove'); offset = 0"
      >
        <UIcon name="i-tabler-trash" :class="thin ? 'size-4' : 'size-5'" aria-hidden="true" />
        Quitar
      </button>
    </div>
    <div
      class="relative"
      :class="{ 'transition-transform duration-200 motion-reduce:transition-none': !dragging }"
      :style="offset ? { transform: `translateX(${-offset}px)` } : undefined"
      @click.capture="click"
    >
      <slot />
    </div>
  </div>
</template>
