<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";

import { itemLook, rowTitle, spokenLabel } from "~/utils/culto/moment";
import { pendingOf } from "~/utils/culto/pending";

// One element in the order of a service: its tile, title and kind, and,
// when chosen, the arrows that move it (NN/g, WCAG 2.2 · 2.5.7: the
// alternative to dragging by the handle, which assistive technology skips).
const props = defineProps<{
  entry: ItemScreens;
  selected: boolean;
  canUp: boolean;
  canDown: boolean;
  /** Class of the drag handle: the order's or a section's list. */
  handle: string;
  /** Just added: lit for a moment. */
  flash?: boolean;
  /** Messages over the screen that show by themselves with it. */
  messages?: number;
  /** The order shrunk: only its handle and its tile (its name, on hover and for screen readers). */
  compact?: boolean;
}>();
const emit = defineEmits<{
  choose: [];
  step: [delta: -1 | 1];
}>();

const look = computed(() => itemLook(props.entry.item));
/**
 * What is left to fill in (a template's hymn without its number, a reading
 * without its passage, a sermon without its title): waiting, not wrong.
 */
const pending = computed(() => pendingOf(props.entry.item));
/** A hymn or a reading still empty is named by what it waits for. */
const empty = computed(() => Boolean(pending.value) && (props.entry.item.kind === "hymn" || props.entry.item.kind === "reading"));
const title = computed(() => empty.value
  ? pending.value!
  : rowTitle(props.entry));
const spoken = computed(() => pending.value
  ? `${spokenLabel(props.entry)}. Por completar: ${pending.value}`
  : spokenLabel(props.entry));
</script>

<template>
  <div
    class="flex items-center gap-1 rounded-item border transition-colors"
    :class="[selected ? 'border-primary bg-primary/10' : pending ? 'border-dashed border-warning bg-default hover:bg-elevated/60' : 'border-default bg-default hover:bg-elevated/60', { 'row-flash': flash }]"
    :data-pending="pending ?? undefined"
  >
    <span
      class="self-stretch flex items-center ps-2 cursor-grab touch-none opacity-50 hover:opacity-100"
      :class="handle"
      aria-hidden="true"
      title="Arrastrar para mover"
    >
      <UIcon name="i-tabler-grip-vertical" class="size-5" />
    </span>
    <button
      v-if="compact"
      type="button"
      class="relative pe-1.5 py-1.5"
      :aria-current="selected ? 'true' : undefined"
      :aria-label="spoken"
      :title="`${title} · ${look.label}`"
      data-order-choose
      @click="emit('choose')"
    >
      <CultoMomentTile :item="entry.item" />
      <UIcon
        v-if="entry.status === 'error' && !pending"
        name="i-tabler-alert-triangle"
        class="absolute -top-0.5 -end-0.5 size-4 rounded-full bg-default text-warning"
        :aria-label="entry.error"
      />
    </button>
    <button
      v-else
      type="button"
      class="flex-1 min-w-0 flex items-center gap-3 ps-1 py-2.5 text-start"
      :aria-current="selected ? 'true' : undefined"
      data-order-choose
      @click="emit('choose')"
    >
      <CultoMomentTile :item="entry.item" />
      <span class="flex-1 min-w-0 flex flex-col">
        <span class="font-semibold truncate" :class="empty ? 'text-warning' : 'text-highlighted'">{{ title }}</span>
        <span class="text-xs text-muted truncate">
          <span class="font-semibold text-(--m-label)" :class="`moment--${look.tone}`">{{ look.label }}</span>
          <template v-if="entry.status === 'ready'"> · {{ entry.screens.length }} {{ entry.screens.length === 1 ? 'pantalla' : 'pantallas' }}</template>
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
    <div v-if="selected && !compact" class="flex flex-col pe-1">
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
