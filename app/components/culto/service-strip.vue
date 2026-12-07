<script lang="ts" setup>
import type { DropdownMenuItem } from "@nuxt/ui";

import { VueDraggable } from "vue-draggable-plus";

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
//
// Dragged, a thumbnail changes places, as in the order: into a section, out
// of one or into another; a section, by its box, only between the others
// (the same blocks as the order, see pages/culto/index.vue). On a touch
// screen a drag starts after a short press, so a swipe still scrolls.
// At the right end, always in sight, «Añadir»: the order's same grid.
type StripItem = { key: string; kind: "item"; entry: ItemScreens };
export type StripBlock
  = | StripItem
    | { key: string; kind: "section"; section: CultoSection; items: StripItem[] };

const props = defineProps<{
  selectedId: string | null;
  /** The name under a thumbnail («Sal 46:1-7», «Bienvenida»). */
  name: (entry: ItemScreens) => string;
  /** What «Añadir» offers (at the end of the service). */
  addItems?: DropdownMenuItem[][];
}>();
const emit = defineEmits<{
  choose: [id: string];
  /** «Todas las pantallas»: the grid of every screen. */
  grid: [];
  /** A drag ended: the order as it is now in `blocks`. */
  moved: [event: { item?: HTMLElement }];
}>();
const blocks = defineModel<StripBlock[]>("blocks", { required: true });
const GROUP = { name: "strip", pull: true, put: true };
const SECTION_GROUP = {
  name: "strip",
  pull: true,
  put: (_to: unknown, _from: unknown, dragged: HTMLElement) => !!dragged.dataset.itemId,
};
const DRAG = {
  "animation": 150,
  "force-fallback": true,
  "fallback-tolerance": 4,
  "delay": 180,
  "delay-on-touch-only": true,
  "ghost-class": "strip-ghost",
  "chosen-class": "strip-chosen",
};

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
  for (const block of blocks.value) {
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
  const all = blocks.value.flatMap(entriesOf);
  return {
    items: all.length,
    screens: all.reduce((n, e) => n + e.screens.length, 0),
  };
});

// The chosen one stays in view.
watch(() => props.selectedId, (id) => {
  if (!id)
    return;
  nextTick(() => revealInline(strip.value, strip.value?.querySelector(`[data-strip-item="${CSS.escape(id)}"]`), 16, true));
});

// On the desktop, a button in each faded edge that still has more: a mouse
// without a sideways wheel can't otherwise reach what is past it (the
// scrollbar is hidden). It moves the strip by most of its width, keeping a
// thumbnail of the view before as context. On the phone, the swipe.
const canPrev = ref(false);
const canNext = ref(false);
function measure() {
  const el = strip.value;
  if (!el)
    return;
  canPrev.value = el.scrollLeft > 4;
  canNext.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
}
function page(dir: -1 | 1) {
  const el = strip.value;
  if (el)
    el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 120), behavior: "smooth" });
}
let resize: ResizeObserver | undefined;
onMounted(() => {
  measure();
  resize = new ResizeObserver(measure);
  if (strip.value) {
    resize.observe(strip.value);
    const row = strip.value.firstElementChild;
    if (row)
      resize.observe(row);
  }
});
onBeforeUnmount(() => resize?.disconnect());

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
    <header class="flex flex-wrap items-center gap-x-2 px-3.5 pt-2">
      <h2 id="strip-title" class="flex items-center gap-1.5 text-sm font-bold text-highlighted">
        <UIcon name="i-tabler-layout-board-split" class="size-4.5 text-primary" aria-hidden="true" />
        Mapa del culto
      </h2>
      <span class="text-xs text-muted tabular-nums" data-strip-count>
        {{ counts.items }} {{ counts.items === 1 ? 'elemento' : 'elementos' }} · {{ counts.screens }} {{ counts.screens === 1 ? 'pantalla' : 'pantallas' }}
      </span>
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        class="ms-auto"
        icon="i-tabler-layout-grid"
        label="Todas las pantallas"
        title="Ver todas las pantallas del culto a la vez"
        data-strip-grid
        @click="emit('grid')"
      />
    </header>
    <!-- The thumbnails scroll; «Añadir», in a column of its own beside them,
      never moves and nothing passes under it. -->
    <div class="flex items-stretch">
      <div class="relative min-w-0 flex-1">
        <div
          ref="strip"
          v-scroll-fade-x
          class="strip-scroll overflow-x-auto"
          @wheel="onWheel"
          @scroll.passive="measure"
        >
          <!-- Room around for the ring of the chosen one, the lift on hover and
        a section's name on its edge: the scroll would cut them. Every
        thumbnail on the same line, in a section or not. -->
          <div class="flex w-max items-end gap-3 px-3.5 pt-5 pb-2">
            <VueDraggable
              v-model="blocks"
              role="list"
              class="flex items-end gap-3"
              :group="GROUP"
              v-bind="DRAG"
              @end="e => emit('moved', e)"
            >
              <!-- One element per block (no <template>): the drag counts nodes. -->
              <div
                v-for="block in blocks"
                :key="`strip-${block.key}`"
                role="listitem"
                :data-item-id="block.kind === 'item' ? block.entry.item.id : undefined"
                :class="block.kind === 'section'
                  ? ['strip-section relative cursor-grab rounded-item px-2.5 pt-3 pb-2', `moment--${momentTone(block.section.moment)}`]
                  : 'pb-2'"
                :aria-label="block.kind === 'section' ? `Sección ${block.section.title}` : undefined"
                :title="block.kind === 'section' ? `Arrastrar la sección ${block.section.title}` : undefined"
              >
                <template v-if="block.kind === 'section'">
                  <!-- Its name once, on the edge of its box, as a fieldset's legend:
                the box says they go together, the name what they are, and it
                takes no line of its own over the strip (NN/g: common region,
                aesthetic and minimalist design). -->
                  <span class="strip-section__name absolute -top-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-full bg-default px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-(--m-label)" aria-hidden="true">{{ block.section.title }}</span>
                  <VueDraggable
                    v-model="block.items"
                    role="list"
                    class="flex min-w-16 gap-3"
                    :group="SECTION_GROUP"
                    v-bind="DRAG"
                    :empty-insert-threshold="24"
                    @end="e => emit('moved', e)"
                  >
                    <div
                      v-for="{ entry } in block.items"
                      :key="`strip-${entry.item.id}`"
                      role="listitem"
                      :data-item-id="entry.item.id"
                    >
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
                  </VueDraggable>
                </template>
                <CultoStripThumb
                  v-else
                  :entry="block.entry"
                  :name="name(block.entry)"
                  :position="positions.get(block.entry.item.id) ?? 0"
                  :on="block.entry.item.id === selectedId"
                  :tone="itemLook(block.entry.item).tone"
                  :label="spokenLabel(block.entry)"
                  @choose="emit('choose', block.entry.item.id)"
                />
              </div>
            </VueDraggable>
          </div>
        </div>
        <!-- Over the faded edges, outside the scroll (its mask would fade them
        too); desktop only, and only on the side that has more. -->
        <UButton
          v-if="canPrev"
          icon="i-tabler-chevron-left"
          color="neutral"
          variant="outline"
          size="sm"
          class="strip-nav absolute start-1.5 top-1/2 z-10 hidden -translate-y-1/2 rounded-full shadow-card lg:inline-flex"
          aria-label="Ver los elementos anteriores"
          title="Anteriores"
          data-strip-prev
          @click="page(-1)"
        />
        <UButton
          v-if="canNext"
          icon="i-tabler-chevron-right"
          color="neutral"
          variant="outline"
          size="sm"
          class="strip-nav absolute end-1.5 top-1/2 z-10 hidden -translate-y-1/2 rounded-full shadow-card lg:inline-flex"
          aria-label="Ver los elementos siguientes"
          title="Siguientes"
          data-strip-next
          @click="page(1)"
        />
      </div>
      <!-- As big as a thumbnail and on its line: a frame, and its word under
        it. On the phone, a thin one (the + alone, as tall as a thumbnail), so
        the strip keeps the room. -->
      <div v-if="addItems" class="strip-add flex shrink-0 items-end border-s border-default px-2 pt-5 pb-2 sm:px-3.5">
        <div class="pb-2">
          <CultoAddGrid :items="addItems" label="Añadir al final del culto" :content="{ side: 'top', align: 'end' }">
            <button
              type="button"
              class="strip-add__button group flex w-10 flex-col gap-2.5 text-start sm:w-32"
              aria-label="Añadir al final del culto"
              title="Añadir al final del culto: himno, cita, diapositivas o una pantalla"
              data-strip-add
            >
              <span class="grid h-18 w-full place-items-center rounded-tile border-2 border-dashed border-accented text-muted transition-colors group-hover:border-primary group-hover:text-primary sm:h-auto sm:aspect-video">
                <UIcon name="i-tabler-plus" class="size-5 sm:size-7" />
              </span>
              <!-- On the phone it only keeps the line of the names, unseen. -->
              <span class="truncate px-0.5 text-xs leading-tight font-semibold text-muted group-hover:text-primary max-sm:invisible">Añadir</span>
            </button>
          </CultoAddGrid>
        </div>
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
.strip-ghost {
  opacity: 0.35;
}
.strip-chosen {
  cursor: grabbing;
}
.strip-section__name {
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--m-seg) 30%, transparent);
}
</style>
