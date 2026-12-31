<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";

// An element's first slide, small, in the order of the service: the same in
// the editor and in the live console (NN/g: consistency; recognition over
// recall). Until it has one, its tile says what it is.
defineProps<{ entry: ItemScreens; ring?: "on-air" | "selected" }>();
</script>

<template>
  <span
    class="order-thumb block aspect-video shrink-0 overflow-hidden rounded-tile"
    :class="ring === 'on-air' ? 'ring-2 ring-error' : ring === 'selected' ? 'ring-2 ring-primary' : 'ring-1 ring-default'"
    aria-hidden="true"
  >
    <span v-if="entry.screens[0]" class="pointer-events-none block">
      <CultoScreen :screen="entry.screens[0]" />
    </span>
    <span v-else class="grid size-full place-items-center bg-elevated">
      <CultoMomentTile :item="entry.item" size="sm" />
    </span>
  </span>
</template>
