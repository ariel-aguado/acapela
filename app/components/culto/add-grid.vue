<script lang="ts" setup>
import type { DropdownMenuItem, PopoverProps } from "@nuxt/ui";

// What can be added, as a floating grid of big tiles (Canva's «+» on its
// pages): each kind its coloured icon and its name under it, so the choice is
// seen at a glance instead of read down a list. The same items as a menu
// (`DropdownMenuItem[][]`): a group's first `label` entry is its heading (its
// `description`, a line under it saying what they are); an
// item's `tint` (see add-icon.vue) gives its icon's colour. A tile chooses and closes.
const props = withDefaults(defineProps<{
  items: DropdownMenuItem[][];
  /** Where it opens, as a popover's content. */
  content?: PopoverProps["content"];
  /** The grid's name, for a screen reader («Añadir al final del culto»). */
  label?: string;
  /** What these are, in a line over them: in sight, since a phone has no tooltips. */
  hint?: string;
  /** From the bottom of the screen, as a drawer (on a phone), instead of floating by its button. */
  drawer?: boolean;
}>(), {
  content: () => ({ align: "center", side: "bottom" }),
  label: "Añadir",
});

const open = ref(false);
const [DefineGrid, Grid] = createReusableTemplate();

type Tile = { key: string; label: string; icon?: string; tint?: string; title?: string; item: DropdownMenuItem };
const groups = computed(() => props.items.map((group, g) => {
  const title = group.find(i => i.type === "label");
  const heading = title?.label;
  const about = title?.description as string | undefined;
  const tiles: Tile[] = group
    .filter(i => i.type !== "label" && i.type !== "separator")
    .map((item, n) => ({
      key: `${g}-${n}`,
      label: String(item.label ?? ""),
      icon: item.icon as string | undefined,
      tint: item.tint as string | undefined,
      title: (item.description as string | undefined) ?? undefined,
      item,
    }));
  return { heading, about, tiles };
}).filter(g => g.tiles.length));

function choose(tile: Tile) {
  open.value = false;
  // After the panel lets go of the focus, so a dialog it opens keeps it.
  nextTick(() => tile.item.onSelect?.(new Event("select")));
}

/** Arrows move between tiles by where they are on the screen. */
function move(event: KeyboardEvent) {
  const dir = {
    ArrowRight: [1, 0],
    ArrowLeft: [-1, 0],
    ArrowDown: [0, 1],
    ArrowUp: [0, -1],
  }[event.key];
  const here = event.target as HTMLElement | null;
  const grid = event.currentTarget as HTMLElement;
  if (!dir || !here?.matches("[data-add-tile]"))
    return;
  event.preventDefault();
  const from = here.getBoundingClientRect();
  const [dx, dy] = dir as [number, number];
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best: HTMLElement | undefined;
  let bestScore = Infinity;
  for (const el of grid.querySelectorAll<HTMLElement>("[data-add-tile]")) {
    if (el === here)
      continue;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2 - cx;
    const y = r.top + r.height / 2 - cy;
    const along = x * dx + y * dy;
    if (along <= 4)
      continue;
    const across = Math.abs(x * dy) + Math.abs(y * dx);
    const score = along + across * 3;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  best?.focus();
}
</script>

<template>
  <DefineGrid>
    <!-- Floating, its limits leave room for the panel's padding (1.5rem) and
      the gap to the screen's edges (1rem): on a phone it stays inside. -->
    <div
      class="flex flex-col p-0.5"
      :class="drawer ? 'mx-auto w-full max-w-lg gap-4' : 'max-h-[min(36rem,calc(var(--reka-popover-content-available-height,36rem)-1.5rem))] max-w-[calc(100vw-2.5rem)] gap-3 overflow-y-auto overscroll-contain'"
      role="group"
      :aria-label="label"
      data-add-grid
      @keydown="move"
    >
      <p v-if="hint" class="px-1 text-sm text-muted" data-add-hint>
        {{ hint }}
      </p>
      <section v-for="group in groups" :key="group.tiles[0]!.key" class="flex flex-col gap-1.5">
        <h3 v-if="group.heading" class="px-1 text-xs font-bold uppercase tracking-wide text-muted">
          {{ group.heading }}
        </h3>
        <p v-if="group.about" class="-mt-1 px-1 text-sm text-muted" data-add-hint>
          {{ group.about }}
        </p>
        <ul class="grid grid-cols-3 gap-2 sm:grid-cols-4">
          <li v-for="tile in group.tiles" :key="tile.key">
            <button
              type="button"
              class="add-tile group flex h-full w-full flex-col items-center gap-2 rounded-item bg-default px-1.5 pt-3 pb-2.5 text-center ring-1 ring-default"
              :class="{ 'sm:w-28': !drawer }"
              :title="tile.title ?? tile.label"
              data-add-tile
              @click="choose(tile)"
            >
              <CultoAddIcon :icon="tile.icon" :tint="tile.tint" />
              <span class="text-[0.8125rem] leading-tight font-semibold text-highlighted">{{ tile.label }}</span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </DefineGrid>
  <UDrawer
    v-if="drawer"
    v-model:open="open"
    :title="label"
    :ui="{
      content: 'max-h-[85dvh]',
      container: 'min-h-0 gap-3 overflow-hidden',
      body: '-mx-2 min-h-0 overflow-y-auto overscroll-contain px-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] [scrollbar-width:none]',
    }"
    close
  >
    <slot :open="open" />
    <template #body>
      <div v-scroll-fade.parent>
        <Grid />
      </div>
    </template>
  </UDrawer>
  <UPopover
    v-else
    v-model:open="open"
    :content="content"
    :ui="{ content: 'add-grid-panel rounded-panel bg-default/95 p-3 shadow-[var(--shadow-float)] ring-1 ring-default backdrop-blur-md' }"
  >
    <slot :open="open" />
    <template #content>
      <Grid />
    </template>
  </UPopover>
</template>

<style scoped>
.add-tile {
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.06);
  transition:
    transform 120ms ease,
    box-shadow 120ms ease;
}
.add-tile:hover {
  transform: translateY(-2px);
  box-shadow:
    0 6px 16px rgb(0 0 0 / 0.1),
    0 0 0 1px var(--ui-primary);
}
.add-tile:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .add-tile {
    transition: none;
  }
  .add-tile:hover {
    transform: none;
  }
}
</style>
