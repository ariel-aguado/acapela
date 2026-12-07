<script setup lang="ts">
import { VueDraggable } from "vue-draggable-plus";

import type { ItemScreens, ManagedScreen } from "~/composables/use-culto-screens";
import type { TextField } from "~~/lib/culto";

import { itemLook, rowTitle } from "~/utils/culto/moment";

// The screens of one element, as in SúperBiblia's screen manager (drag to
// change their order, hide one, join it to the previous one, or start a new
// screen inside it), laid out as its study tour stage (Arqueología del NT):
// one card with the chosen screen large, its actions under it, and a strip
// of all the element's screens below, with the count and the next element
// on its right, so the whole service can be gone through from here. Changes
// are kept with the element and survive re-flows.
const props = defineProps<{
  entry: ItemScreens;
  /** The element after this one, for «Siguiente». */
  next?: ItemScreens | null;
  /** The element before this one, for «Anterior» (always there to go back). */
  prev?: ItemScreens | null;
}>();
const emit = defineEmits<{
  /** Choose the next element. */
  next: [];
  /** Choose the previous element (← on its first screen). */
  prev: [];
  /** Go to the field that gives it its screens (a reading's passage). */
  complete: [];
  /** A text of the screen touched in the preview: edit it (its field and its «Aa»). */
  editField: [field: TextField];
}>();

// Edit on the screen (Canva): a designed screen's texts are touched on the
// preview itself, and the editor goes to that text with its style open.
const ON_SCREEN: [string, TextField][] = [
  [".page-eyebrow", "eyebrow"],
  [".page-title", "title"],
  [".page-reference", "reference"],
  [".page-body", "body"],
];
const editable = computed(() => props.entry.item.kind === "screen");
const screenItem = computed(() => props.entry.item.kind === "screen"
  ? props.entry.item
  : null);
// One touch: the floating bar by that text (its look). Two, or «Escribir»
// on the bar: its field in the editor (what it says).
const previewRef = useTemplateRef<HTMLElement>("previewRef");
const floating = ref<{ field: TextField; top: number; left: number } | null>(null);
function hitOf(event: MouseEvent): [Element, TextField] | null {
  if (!editable.value || !(event.target instanceof Element))
    return null;
  for (const [selector, field] of ON_SCREEN) {
    const el = event.target.closest(selector);
    if (el)
      return [el, field];
  }
  return null;
}
async function onPreviewClick(event: MouseEvent) {
  const hit = hitOf(event);
  const box = previewRef.value?.getBoundingClientRect();
  if (!hit || !box) {
    floating.value = null;
    return;
  }
  const text = hit[0].getBoundingClientRect();
  // Under the text, or over it when it is low on the screen; inside the preview.
  const below = text.bottom - box.top + 10;
  const top = below + 56 > box.height
    ? Math.max(4, text.top - box.top - 56)
    : below;
  floating.value = {
    field: hit[1],
    top,
    left: Math.max(4, text.left - box.left),
  };
  // Then inside the preview, now that its width is known.
  await nextTick();
  const bar = previewRef.value?.querySelector<HTMLElement>("[data-floating-style]");
  if (bar && floating.value)
    floating.value.left = Math.max(4, Math.min(floating.value.left, box.width - bar.offsetWidth - 4));
}
function onPreviewDouble(event: MouseEvent) {
  const hit = hitOf(event);
  if (hit)
    writeField(hit[1]);
}
function writeField(field: TextField) {
  floating.value = null;
  emit("editField", field);
}
watch(() => props.entry.item.id, () => {
  floating.value = null;
});
onClickOutside(previewRef, () => {
  floating.value = null;
});
onKeyStroke("Escape", () => {
  floating.value = null;
});

const culto = useCultoStore();
const itemId = computed(() => props.entry.item.id);
const look = computed(() => itemLook(props.entry.item));

// The screen on the stage, by its stable key; the first one when the
// element changes or the chosen one is gone (re-flowed away).
const activeKey = ref<string | null>(null);
const active = computed<ManagedScreen | null>(() =>
  props.entry.all.find(s => s.key === activeKey.value) ?? props.entry.all[0] ?? null,
);
// ← from the first screen goes to the previous element, on its last one.
let landOnLast = false;
watch(itemId, () => {
  activeKey.value = landOnLast
    ? props.entry.all.at(-1)?.key ?? null
    : null;
  landOnLast = false;
});

// A hymn's verses keep the songbook's order: they can be hidden, never
// dragged, so it is not changed by accident.
const canReorder = computed(() => props.entry.item.kind !== "hymn" && props.entry.all.length > 1);

const visible = computed(() => props.entry.all.filter(s => !s.hidden));
const hiddenCount = computed(() => props.entry.all.length - visible.value.length);
const changed = computed(() => {
  const item = props.entry.item;
  return !!(item.screenOrder?.length || item.hidden?.length || (item.breaks && Object.keys(item.breaks).length));
});

/** Number among the projected screens (hidden ones have none). */
function projectedNumber(screen: ManagedScreen) {
  return visible.value.indexOf(screen) + 1;
}

function saveOrder(list: ManagedScreen[]) {
  culto.setScreenOrder(itemId.value, list.map(s => s.key));
}

function cutItems(screen: ManagedScreen) {
  return [
    [
      { label: "Empezar una pantalla nueva en:", type: "label" as const },
    ],
    (screen.cuts ?? []).map(cut => ({
      label: cut.label,
      onSelect: () => culto.setBreak(itemId.value, cut.id, true),
    })),
  ];
}

const stripRef = useTemplateRef<HTMLElement>("strip");

// The editor asks for one (the slide where its cursor is).
const screenFocus = useScreenFocus();
watch(screenFocus, (focus) => {
  if (!focus || focus.itemId !== itemId.value || !props.entry.all.some(s => s.key === focus.key))
    return;
  activeKey.value = focus.key;
  nextTick(() => revealInline(stripRef.value, stripRef.value?.querySelector(`[data-screen="${CSS.escape(focus.key)}"]`)));
});

function choose(screen: ManagedScreen) {
  activeKey.value = screen.key;
}

const activeIndex = computed(() => active.value
  ? props.entry.all.indexOf(active.value)
  : 0);
const atStart = computed(() => activeIndex.value <= 0);
const atEnd = computed(() => activeIndex.value >= props.entry.all.length - 1);

/** ← → on the strip (and its arrows) go through the screens. */
function step(delta: number, focus = true) {
  const list = props.entry.all;
  const at = active.value
    ? list.indexOf(active.value)
    : 0;
  const target = list[Math.max(0, Math.min(list.length - 1, at + delta))];
  if (!target)
    return;
  activeKey.value = target.key;
  if (focus)
    nextTick(() => stripRef.value?.querySelector<HTMLElement>(`[data-screen="${CSS.escape(target.key)}"]`)?.focus());
}

// ← → anywhere in the editor, as in the presenter: through the screens of
// the element, and on to the next or back to the previous element at its
// ends. Not while typing, nor where the arrows already mean something (a
// choice of options, a list, a menu, an open dialog), nor on the strip,
// which moves its own focus.
const ARROWS_TAKEN = "input, textarea, select, [contenteditable=''], [contenteditable='true'], [role=radiogroup], [role=radio], [role=listbox], [role=option], [role=menu], [role=menuitem], [role=tablist], [role=slider], [role=spinbutton], [role=dialog]";
function stepAcross(delta: number) {
  const list = props.entry.all;
  const at = active.value
    ? list.indexOf(active.value)
    : 0;
  if (delta > 0 && at >= list.length - 1) {
    if (props.next)
      emit("next");
    return;
  }
  if (delta < 0 && at <= 0) {
    landOnLast = true;
    emit("prev");
    // No element before: nothing changed, forget it.
    nextTick(() => {
      landOnLast = false;
    });
    return;
  }
  activeKey.value = list[at + delta]!.key;
}
useEventListener(window, "keydown", (event: KeyboardEvent) => {
  if ((event.key !== "ArrowLeft" && event.key !== "ArrowRight") || event.defaultPrevented
    || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  const target = event.target as HTMLElement | null;
  if (target?.closest(ARROWS_TAKEN) || stripRef.value?.contains(target)
    || document.querySelector("[role=dialog][data-state=open], [role=dialog]:not([data-state])")) {
    return;
  }
  event.preventDefault();
  stepAcross(event.key === "ArrowRight"
    ? 1
    : -1);
});

// The chosen thumbnail stays in view inside the strip (sideways only: the
// page stays where it is).
watch(() => active.value?.key, (key) => {
  nextTick(() => revealInline(stripRef.value, stripRef.value?.querySelector(`[data-screen="${CSS.escape(key ?? "")}"]`)));
});

/** What the stage waits for when the element has no screens yet. */
const waiting = computed(() => {
  const { item, status, error } = props.entry;
  if (status === "loading") {
    return {
      icon: "i-tabler-loader-2",
      spin: true,
      title: "Preparando las pantallas…",
      text: "Se reparten a la medida del proyector.",
    };
  }
  if (item.kind === "reading" && !item.reference.trim()) {
    return {
      icon: "i-tabler-book-2",
      title: "Elige la cita",
      text: "Escríbela en «Cita», en el panel de al lado (Juan 3:16, sal23 1-6, 1co 13…), o búscala con «Elegir».",
      action: "Elegir la cita",
      actionIcon: "i-tabler-pencil",
    };
  }
  // A template's hymn, still without its number: waiting, not wrong.
  if (item.kind === "hymn" && !item.songId) {
    return {
      icon: "i-tabler-music",
      title: item.todo ?? "Elige el himno",
      text: "Escribe su número, una palabra del título o una frase de la letra en «Himno», en el panel de al lado.",
      action: "Elegir el himno",
      actionIcon: "i-tabler-pencil",
    };
  }
  if (item.kind === "reading" && status === "error") {
    return {
      icon: "i-tabler-alert-triangle",
      title: "No reconozco esa cita",
      text: `«${item.reference}»: revisa el libro, el capítulo y los versículos.`,
      action: "Corregir la cita",
      actionIcon: "i-tabler-pencil",
    };
  }
  if (status === "error")
    return { icon: "i-tabler-alert-triangle", title: "No se pudo preparar", text: error ?? "" };
  if (item.kind === "slides")
    return { icon: "i-tabler-presentation", title: "Todavía no hay diapositivas", text: "Agrégalas con «Agregar PDF o imágenes», en el panel de al lado." };
  if (item.kind === "markdown")
    return { icon: "i-tabler-markdown", title: "Todavía no hay diapositivas", text: "Escríbelas en Markdown en el panel de al lado." };
  return { icon: "i-tabler-layout-cards", title: "Todavía no hay pantallas", text: "Completa el contenido en el panel de al lado." };
});

const nextLook = computed(() => (props.next
  ? itemLook(props.next.item)
  : null));
const prevLook = computed(() => (props.prev
  ? itemLook(props.prev.item)
  : null));
const prevTitle = computed(() => (props.prev
  ? rowTitle(props.prev)
  : ""));
const nextTitle = computed(() => {
  const n = props.next;
  if (!n)
    return "";
  return n.item.kind === "hymn"
    ? n.label.replace(`${n.item.songId} · `, "")
    : n.label;
});
</script>

<template>
  <section class="stage flex flex-col overflow-hidden rounded-item text-white" aria-label="Pantallas del elemento">
    <!-- The chosen screen, large -->
    <div v-if="active" class="relative">
      <div
        ref="previewRef"
        class="relative"
        :class="{ 'opacity-35 grayscale': active.hidden, 'edit-on-screen': editable }"
        :title="editable && !floating ? 'Toca un texto para cambiar cómo se ve; dos veces, para escribir' : undefined"
        :data-edit-on-screen="editable ? '' : undefined"
        @click="onPreviewClick"
        @dblclick="onPreviewDouble"
      >
        <CultoScreen :screen="active.screen" />
        <CultoFloatingStyle
          v-if="floating && screenItem"
          :item="screenItem"
          :field="floating.field"
          class="absolute z-10"
          :style="{ top: `${floating.top}px`, left: `${floating.left}px` }"
          @write="writeField(floating.field)"
          @close="floating = null"
        />
      </div>
      <!-- Nothing over it: the preview is what the projector will show. Which
        element it is, the panel's title says; which screen, the count under
        it (NN/g: aesthetic and minimalist design, one place for each fact). -->
      <span v-if="active.hidden" class="pointer-events-none absolute inset-0 grid place-items-center text-base font-bold">
        Oculta · no se proyecta
      </span>
    </div>

    <!-- No screens yet: the stage keeps its size and says what it waits
      for (NN/g: visibility of system status, empty states that guide). -->
    <div v-else class="relative grid aspect-video place-items-center p-6 text-center">
      <div class="pointer-events-none absolute inset-3 rounded-item border-2 border-dashed border-white/15" aria-hidden="true" />
      <p class="absolute top-3 left-3 inline-flex max-w-[85%] items-center gap-2 rounded-full bg-black/60 py-1 ps-1 pe-3.5 text-sm font-semibold">
        <CultoMomentTile :item="entry.item" size="sm" />
        <span class="truncate">{{ look.label }}</span>
      </p>
      <div class="relative flex max-w-sm flex-col items-center gap-3" aria-live="polite">
        <span class="grid size-14 place-items-center rounded-item bg-white/10">
          <UIcon :name="waiting.icon" class="size-7" :class="{ 'animate-spin': waiting.spin }" />
        </span>
        <p class="text-lg font-semibold">
          {{ waiting.title }}
        </p>
        <p class="text-sm text-white/70">
          {{ waiting.text }}
        </p>
        <UButton
          v-if="waiting.action"
          size="md"
          class="mt-1 bg-(--color-tangerine-400) text-(--color-tangerine-950) hover:bg-(--color-tangerine-300)"
          :icon="waiting.actionIcon"
          :label="waiting.action"
          @click="emit('complete')"
        />
      </div>
    </div>

    <!-- What can be done with it -->
    <div v-if="active" class="flex flex-wrap items-center gap-1.5 px-3 pt-3">
      <UButton
        size="sm"
        color="neutral"
        variant="soft"
        class="bg-white/10 text-white hover:bg-white/18"
        :icon="active.hidden ? 'i-tabler-eye' : 'i-tabler-eye-off'"
        :label="active.hidden ? 'Mostrar' : 'Ocultar'"
        @click="culto.toggleHidden(itemId, active.key)"
      />
      <UButton
        v-if="active.joinId"
        size="sm"
        color="neutral"
        variant="soft"
        class="bg-white/10 text-white hover:bg-white/18"
        icon="i-tabler-arrow-merge-left"
        label="Unir con la anterior"
        @click="culto.setBreak(itemId, active.joinId, false)"
      />
      <UDropdownMenu v-if="active.cuts?.length" :items="cutItems(active)">
        <UButton
          size="sm"
          color="neutral"
          variant="soft"
          class="bg-white/10 text-white hover:bg-white/18"
          icon="i-tabler-separator"
          label="Partir…"
        />
      </UDropdownMenu>
    </div>

    <!-- All its screens: a heading with where we are and how many there
      are, arrows to go through them, and the thumbnails at a fixed size from
      the left, a list that scrolls sideways when they do not fit; the one
      cut at the edge says there are more (NN/g: horizontal scrolling needs
      visible cues and a count, not to make users guess what is left). -->
    <div v-if="entry.all.length" class="mt-3 border-t border-white/10 pt-2.5">
      <div class="flex items-center gap-2 ps-3 pe-2">
        <p class="flex min-w-0 flex-1 items-baseline gap-2 whitespace-nowrap text-sm">
          <span class="font-semibold">Pantallas</span>
          <span class="font-semibold tabular-nums text-white/85" aria-live="polite">
            <template v-if="active && !active.hidden">{{ projectedNumber(active) }} / {{ visible.length }}</template>
            <template v-else>{{ visible.length }}</template>
          </span>
        </p>
        <UButton
          v-if="changed"
          size="xs"
          color="neutral"
          variant="ghost"
          class="text-white/80 hover:bg-white/10 hover:text-white"
          square
          icon="i-tabler-restore"
          aria-label="Restablecer orden, cortes y ocultas"
          title="Restablecer orden, cortes y ocultas"
          @click="culto.resetScreens(itemId)"
        />
        <template v-if="entry.all.length > 1 || prev || next">
          <UButton
            size="xs"
            color="neutral"
            variant="soft"
            square
            class="bg-white/10 text-white hover:bg-white/18 disabled:bg-white/5 disabled:text-white/30 disabled:opacity-100"
            icon="i-tabler-chevron-left"
            :aria-label="atStart ? 'Elemento anterior' : 'Pantalla anterior'"
            :disabled="atStart && !prev"
            @click="stepAcross(-1)"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="soft"
            square
            class="bg-white/10 text-white hover:bg-white/18 disabled:bg-white/5 disabled:text-white/30 disabled:opacity-100"
            icon="i-tabler-chevron-right"
            :aria-label="atEnd ? 'Elemento siguiente' : 'Pantalla siguiente'"
            :disabled="atEnd && !next"
            @click="stepAcross(1)"
          />
        </template>
      </div>
      <div
        ref="strip"
        v-scroll-fade-x
        class="no-bar min-w-0 overflow-x-auto"
        role="group"
        :aria-label="canReorder ? 'Pantallas: ← → para recorrerlas, arrastra para cambiar el orden' : 'Pantallas: ← → para recorrerlas'"
        @keydown.left.prevent="step(-1)"
        @keydown.right.prevent="step(1)"
      >
        <VueDraggable
          :model-value="[...entry.all]"
          :disabled="!canReorder"
          class="flex w-max gap-2.5 px-3 pt-2 pb-3"
          :animation="150"
          :force-fallback="true"
          :delay="150"
          :delay-on-touch-only="true"
          ghost-class="drag-ghost"
          chosen-class="drag-chosen"
          @update:model-value="saveOrder"
        >
          <button
            v-for="screen in entry.all"
            :key="screen.key"
            type="button"
            class="relative w-32 shrink-0 overflow-hidden rounded-tile transition-opacity"
            :class="[
              screen.key === active?.key ? 'outline-3 outline-offset-2 outline-(--color-tangerine-400)' : 'opacity-60 hover:opacity-95',
              { grayscale: screen.hidden },
            ]"
            :data-screen="screen.key"
            :aria-current="screen.key === active?.key ? 'true' : undefined"
            :aria-label="screen.hidden ? 'Pantalla oculta' : `Pantalla ${projectedNumber(screen)}`"
            @click="choose(screen)"
          >
            <span class="pointer-events-none block">
              <CultoScreen :screen="screen.screen" />
            </span>
            <span
              class="absolute bottom-1 left-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.68rem] font-bold tabular-nums"
              :class="screen.key === active?.key ? 'bg-(--color-tangerine-400) text-(--color-tangerine-950)' : 'bg-black/70 text-white'"
              aria-hidden="true"
            >
              <UIcon v-if="screen.hidden" name="i-tabler-eye-off" class="size-3" />
              <template v-else>{{ projectedNumber(screen) }}</template>
            </span>
          </button>
        </VueDraggable>
      </div>
      <p v-if="hiddenCount || canReorder" class="-mt-1 px-3 pb-3 text-xs text-white/55">
        <template v-if="hiddenCount">
          {{ hiddenCount }} {{ hiddenCount === 1 ? 'oculta' : 'ocultas' }}
        </template>
        <template v-if="hiddenCount && canReorder">
          ·
        </template>
        <template v-if="canReorder">
          arrastra para ordenar
        </template>
      </p>
    </div>

    <!-- Back and forward through the service, as in the presenter: the next
      element across the whole width, with its first screen small (enough to
      tell what comes, not to read every line: the screen above is the work), and under it a slim «Anterior», always there (even on the last
      element), so the whole service can be walked back to its start. -->
    <div v-if="next || prev" class="mt-auto flex flex-col gap-2 px-3 pb-3">
      <button
        v-if="next"
        type="button"
        class="group flex min-w-0 items-stretch gap-3 rounded-item bg-white/8 p-1.5 text-start ring-1 ring-white/10 transition-colors hover:bg-white/14 hover:ring-white/25"
        :aria-label="`Siguiente: ${nextLook?.label} · ${nextTitle}`"
        @click="emit('next')"
      >
        <span class="flex min-w-0 flex-1 flex-col justify-between gap-1.5 py-0.5 ps-1.5">
          <span class="min-w-0">
            <span class="block text-[0.68rem] font-semibold uppercase tracking-wider text-white/60">{{ nextLook?.label }}</span>
            <span class="mt-0.5 flex min-w-0 items-start gap-2">
              <CultoMomentTile :item="next.item" size="sm" class="mt-0.5 shrink-0" />
              <span class="line-clamp-2 text-[0.95rem] font-semibold leading-snug">{{ nextTitle }}</span>
            </span>
          </span>
          <!-- «Siguiente», as in the presenter (NN/g: consistency; the name
            and the screen beside it say where it goes). -->
          <span class="inline-flex items-center gap-1.5 self-start rounded-full bg-(--color-tangerine-400) px-3 py-1 text-xs font-bold text-(--color-tangerine-950)" aria-hidden="true">
            Siguiente
            <kbd class="ms-0.5 rounded border border-(--color-tangerine-950)/30 px-1 font-sans text-[0.65rem]">→</kbd>
          </span>
        </span>
        <span class="w-[42%] max-w-56 shrink-0 self-center overflow-hidden rounded-item ring-1 ring-white/15">
          <CultoScreen v-if="next.screens[0]" :screen="next.screens[0]" />
          <span v-else class="grid aspect-video place-items-center bg-white/10">
            <CultoMomentTile :item="next.item" />
          </span>
        </span>
      </button>
      <button
        v-if="prev"
        type="button"
        class="flex min-w-0 items-center gap-2.5 rounded-item bg-white/8 px-3 py-2 text-start text-sm text-white/80 ring-1 ring-white/10 transition-colors hover:bg-white/14 hover:text-white hover:ring-white/25"
        :aria-label="`Anterior: ${prevLook?.label} · ${prevTitle}`"
        @click="emit('prev')"
      >
        <UIcon name="i-tabler-arrow-left" class="size-4.5 shrink-0" aria-hidden="true" />
        <span class="shrink-0 font-bold">Anterior</span>
        <CultoMomentTile :item="prev.item" size="sm" />
        <span class="min-w-0 truncate">{{ prevTitle }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
/* Edit on the screen: each text of a designed screen says it can be
   touched (the stage is 1920 px wide, scaled down: thick lines). */
.edit-on-screen :deep(.page-eyebrow),
.edit-on-screen :deep(.page-title),
.edit-on-screen :deep(.page-reference),
.edit-on-screen :deep(.page-body) {
  cursor: text;
  border-radius: 12px;
  outline: 6px dashed transparent;
  outline-offset: 14px;
  transition: outline-color 120ms ease;
}
.edit-on-screen:hover :deep(.page-eyebrow),
.edit-on-screen:hover :deep(.page-title),
.edit-on-screen:hover :deep(.page-reference),
.edit-on-screen:hover :deep(.page-body) {
  outline-color: rgb(255 255 255 / 0.28);
}
.edit-on-screen :deep(.page-eyebrow:hover),
.edit-on-screen :deep(.page-title:hover),
.edit-on-screen :deep(.page-reference:hover),
.edit-on-screen :deep(.page-body:hover) {
  outline-color: rgb(255 255 255 / 0.85);
}
/* A dark stage, like the projector's surroundings, in both themes. */
.stage {
  background: #17151d;
}
.no-bar {
  scrollbar-width: none;
}
.no-bar::-webkit-scrollbar {
  display: none;
}
</style>
