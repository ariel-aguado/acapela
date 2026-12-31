<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";

import { kindLabel, plainCase, rowTitle, spokenLabel } from "~/utils/culto/moment";
import { pendingOf } from "~/utils/culto/pending";
import { quietHold } from "~/utils/culto/touch-drag";

// One element in the order of a service: its first slide, title and kind (as
// in the live console), and,
// when chosen, the arrows that move it (NN/g, WCAG 2.2 · 2.5.7: the
// alternative to dragging by the handle, which assistive technology skips).
const props = defineProps<{
  entry: ItemScreens;
  selected: boolean;
  canUp: boolean;
  canDown: boolean;
  /** Class that says which list drags it: the order's or a section's (see touch-drag.ts). */
  handle: string;
  /** Just added: lit for a moment. */
  flash?: boolean;
  /** Messages over the screen that show by themselves with it. */
  messages?: number;
}>();
const emit = defineEmits<{
  choose: [];
  step: [delta: -1 | 1];
}>();

/**
 * What is left to fill in (a template's hymn without its number, a reading
 * without its passage, a sermon without its title): waiting, not wrong.
 */
const pending = computed(() => pendingOf(props.entry.item));
/** A hymn or a reading still empty is named by what it waits for. */
const empty = computed(() => Boolean(pending.value) && (props.entry.item.kind === "hymn" || props.entry.item.kind === "reading"));
const title = computed(() => empty.value
  ? pending.value!
  : plainCase(rowTitle(props.entry)));
const spoken = computed(() => pending.value
  ? `${spokenLabel(props.entry)}. Por completar: ${pending.value}`
  : spokenLabel(props.entry));
</script>

<template>
  <div
    class="order-row flex items-center rounded-item border transition-colors"
    :class="[handle, selected ? 'border-transparent bg-primary/12' : pending ? 'border-dashed border-warning hover:bg-elevated' : 'border-transparent hover:bg-elevated', { 'row-flash': flash }]"
    :data-pending="pending ?? undefined"
    @contextmenu="quietHold"
  >
    <span
      class="order-row__grip flex cursor-grab touch-none items-center justify-center self-stretch text-muted"
      aria-hidden="true"
      title="Arrastrar para mover"
    >
      <UIcon name="i-tabler-grip-vertical" class="order-row__dots size-4" />
    </span>
    <button
      type="button"
      class="flex min-w-0 flex-1 items-center gap-3 py-2 pe-2 text-start"
      :aria-current="selected ? 'true' : undefined"
      data-order-choose
      @click="emit('choose')"
    >
      <CultoOrderThumb :entry="entry" class="w-21" :ring="selected ? 'selected' : undefined" />
      <span class="flex-1 min-w-0 flex flex-col">
        <span class="truncate text-[0.9375rem] font-semibold leading-5" data-row-title :class="empty ? 'text-warning' : 'text-highlighted'">{{ title }}</span>
        <span class="truncate text-xs leading-5 text-muted">
          <span>{{ kindLabel(entry.item) }}</span>
          <template v-if="entry.status === 'ready'"> · {{ entry.screens.length }} {{ entry.screens.length === 1 ? 'diapositiva' : 'diapositivas' }}</template>
          <template v-if="pending && !empty"> · <span class="text-warning">{{ pending.toLowerCase() }}</span></template>
          <template v-if="entry.item.inserted"> · insertado en vivo</template>
          <template v-if="messages"> · {{ messages === 1 ? '1 mensaje' : `${messages} mensajes` }}</template>
        </span>
      </span>
      <UIcon
        v-if="entry.status === 'error' && !pending"
        name="i-tabler-alert-triangle"
        class="size-5 text-warning shrink-0"
        :aria-label="entry.error"
      />
      <UIcon
        v-else-if="entry.status === 'loading'"
        name="i-tabler-loader-2"
        class="size-4 animate-spin opacity-60 shrink-0"
        aria-label="Preparando"
      />
    </button>
    <div v-if="selected" class="flex flex-col pe-1">
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        square
        icon="i-tabler-chevron-up"
        :disabled="!canUp"
        :aria-label="`Subir: ${spoken}`"
        :data-move-for="entry.item.id"
        data-move="up"
        @click="emit('step', -1)"
      />
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        square
        icon="i-tabler-chevron-down"
        :disabled="!canDown"
        :aria-label="`Bajar: ${spoken}`"
        :data-move-for="entry.item.id"
        data-move="down"
        @click="emit('step', 1)"
      />
    </div>
  </div>
</template>

<style>
/* Held to be dragged: nothing in it is selected, nor its picture offered. */
.order-row {
  -webkit-touch-callout: none;
  user-select: none;
}
/* The handle: always in sight and the size of a finger, except on a computer
   without a touch screen, where it shows with the mouse over its row (some
   phones say they have hover: it is not enough to hide it). */
.order-row__grip {
  width: 2.5rem;
}
.order-row__dots {
  width: 1.375rem;
  height: 1.375rem;
}
@media (min-width: 64rem) and (hover: hover) and (pointer: fine) {
  .order-row__grip {
    width: 1rem;
  }
  .order-row__dots {
    width: 1rem;
    height: 1rem;
  }
}
@media (min-width: 64rem) and (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .order-row__grip {
    opacity: 0;
    transition: opacity 120ms ease;
  }
  .order-li:hover > .order-row > .order-row__grip {
    opacity: 1;
  }
}
</style>
