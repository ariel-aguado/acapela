<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { CultoSection } from "~~/lib/culto";

import { itemLook, momentTone, rowTitle, spokenLabel } from "~/utils/culto/moment";

// The service at a glance, above the three panels: a strip of thumbnails,
// one per element, at a standard size from the left, that grows with the
// service and scrolls sideways once it no longer fits, fading on the side
// that still has more (NN/g: horizontal scrolling needs a visible cue).
// Each thumbnail is the element's first screen, small, framed in the colour
// of its family, with its tile (the hymn's number or the moment's icon) and
// how many screens it has; its name under it. A section's elements go
// together on its tint, under its name. Each one chooses its element.
export type StripBlock
  = | { key: string; kind: "item"; entry: ItemScreens }
    | { key: string; kind: "section"; section: CultoSection; items: { entry: ItemScreens }[] };

const props = defineProps<{
  blocks: StripBlock[];
  selectedId: string | null;
  /** The name under a thumbnail («Sal 46:1-7», «Bienvenida»). */
  name: (entry: ItemScreens) => string;
}>();
const emit = defineEmits<{ choose: [id: string] }>();

const strip = useTemplateRef<HTMLElement>("strip");

/** In a section, a name that would only repeat the section's («Santa Cena»
 *  under Santa Cena) gives way to the element's own («Haced esto…»). */
function nameIn(entry: ItemScreens, section: string) {
  const own = props.name(entry);
  return own.trim().toLowerCase() === section.trim().toLowerCase()
    ? rowTitle(entry)
    : own;
}

/** Position in the whole service, from 1. */
const positions = computed(() => {
  const map = new Map<string, number>();
  let n = 0;
  for (const block of props.blocks) {
    for (const entry of entriesOf(block))
      map.set(entry.item.id, ++n);
  }
  return map;
});

function entriesOf(block: StripBlock): ItemScreens[] {
  return block.kind === "item"
    ? [block.entry]
    : block.items.map(i => i.entry);
}

/** What the header counts: elements and the screens they project. */
const counts = computed(() => {
  const all = props.blocks.flatMap(entriesOf);
  return {
    items: all.length,
    screens: all.reduce((n, e) => n + e.screens.length, 0),
  };
});

// The chosen one stays in view.
watch(() => props.selectedId, (id) => {
  if (!id)
    return;
  nextTick(() => strip.value?.querySelector(`[data-strip-item="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }));
});

// A mouse wheel (up and down only) moves it sideways.
function onWheel(e: WheelEvent) {
  const el = strip.value;
  if (!el || Math.abs(e.deltaX) > Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth)
    return;
  e.preventDefault();
  el.scrollLeft += e.deltaY;
}
</script>

<template>
  <nav aria-labelledby="strip-title" class="rounded-panel bg-default shadow-card py-1">
    <header class="flex flex-wrap items-baseline justify-center gap-x-2 px-3.5 pt-2 text-center">
      <h2 id="strip-title" class="flex items-center gap-1.5 text-sm font-bold text-highlighted">
        <UIcon name="i-tabler-layout-board-split" class="size-4.5 self-center text-primary" aria-hidden="true" />
        Mapa del culto
      </h2>
      <span class="text-xs text-muted tabular-nums" data-strip-count>
        {{ counts.items }} {{ counts.items === 1 ? 'elemento' : 'elementos' }} · {{ counts.screens }} {{ counts.screens === 1 ? 'pantalla' : 'pantallas' }}
      </span>
    </header>
    <div
      ref="strip"
      v-scroll-fade-x
      class="strip-scroll overflow-x-auto"
      @wheel="onWheel"
    >
      <!-- Room around for the ring of the chosen one, the lift on hover and
        a section's name on its edge: the scroll would cut them. Every
        thumbnail on the same line, in a section or not. -->
      <div role="list" class="flex w-max items-end gap-3 px-3.5 pt-5 pb-2">
        <template v-for="block in blocks" :key="`strip-${block.key}`">
          <div
            v-if="block.kind === 'section'"
            role="listitem"
            class="strip-section relative rounded-item px-2.5 pt-3 pb-2"
            :class="`moment--${momentTone(block.section.moment)}`"
            :aria-label="`Sección ${block.section.title}`"
          >
            <!-- Its name once, on the edge of its box, as a fieldset's legend:
              the box says they go together, the name what they are, and it
              takes no line of its own over the strip (NN/g: common region,
              aesthetic and minimalist design). -->
            <span class="strip-section__name absolute -top-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-full bg-default px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-(--m-label)" aria-hidden="true">{{ block.section.title }}</span>
            <div role="list" class="flex gap-3">
              <div v-for="{ entry } in block.items" :key="`strip-${entry.item.id}`" role="listitem">
                <CultoStripThumb
                  :entry="entry"
                  :name="nameIn(entry, block.section.title)"
                  :position="positions.get(entry.item.id) ?? 0"
                  :on="entry.item.id === selectedId"
                  :tone="itemLook(entry.item).tone"
                  :label="spokenLabel(entry)"
                  @choose="emit('choose', entry.item.id)"
                />
              </div>
            </div>
          </div>
          <div v-else role="listitem" class="pb-2">
            <CultoStripThumb
              :entry="block.entry"
              :name="name(block.entry)"
              :position="positions.get(block.entry.item.id) ?? 0"
              :on="block.entry.item.id === selectedId"
              :tone="itemLook(block.entry.item).tone"
              :label="spokenLabel(block.entry)"
              @choose="emit('choose', block.entry.item.id)"
            />
          </div>
        </template>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.strip-scroll {
  scrollbar-width: none;
}
.strip-scroll::-webkit-scrollbar {
  display: none;
}
.strip-section {
  background: color-mix(in oklab, var(--m-seg) 12%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--m-seg) 30%, transparent);
}
.strip-section__name {
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--m-seg) 30%, transparent);
}
</style>
