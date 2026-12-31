<script setup lang="ts">
import { VueDraggable } from "vue-draggable-plus";

import type { ItemScreens, ManagedScreen } from "~/composables/use-culto-screens";
import type { TextField } from "~~/lib/culto";

import { plainCase, rowTitle } from "~/utils/culto/moment";

// The slides of one element: its name and what can be done with the chosen
// one, that slide as large as fits, and all of them under it, to choose, put
// in another order or go through (← →, on into the next element). Changes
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
      { label: "Empezar una diapositiva nueva en:", type: "label" as const },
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
      title: "Preparando las diapositivas…",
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
  return { icon: "i-tabler-layout-cards", title: "Todavía no hay diapositivas", text: "Completa el contenido en el panel de al lado." };
});

/** Which one of them is on the stage. */
const place = computed(() => active.value?.hidden
  ? "Oculta"
  : visible.value.length === 1
    ? "1 diapositiva"
    : `Diapositiva ${active.value
      ? projectedNumber(active.value)
      : 0} de ${visible.value.length}`);
</script>

<template>
  <section class="flex min-w-0 flex-col gap-3" aria-label="Diapositivas del elemento" data-screen-manager>
    <!-- Its name, which slide, and what can be done with it (NN/g: actions
      next to their object). -->
    <header class="flex min-h-10 flex-wrap items-center gap-x-2.5">
      <!-- With its tile, as over what is on air in the live console. -->
      <div class="flex min-w-0 items-center gap-2">
        <CultoMomentTile :item="entry.item" size="sm" />
        <h2 class="min-w-0 truncate font-bold text-highlighted">
          {{ plainCase(rowTitle(entry)) }}
        </h2>
      </div>
      <span
        v-if="entry.all.length"
        class="shrink-0 text-sm tabular-nums text-muted"
        aria-live="polite"
        data-screen-place
      >{{ place }}</span>
      <div v-if="active" class="ms-auto flex shrink-0 items-center gap-0.5">
        <UButton
          v-if="changed"
          size="sm"
          color="neutral"
          variant="ghost"
          square
          icon="i-tabler-restore"
          aria-label="Restablecer orden, cortes y ocultas"
          title="Restablecer orden, cortes y ocultas"
          data-slide-reset
          @click="culto.resetScreens(itemId)"
        />
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          :icon="active.hidden ? 'i-tabler-eye' : 'i-tabler-eye-off'"
          :label="active.hidden ? 'Mostrar' : 'Ocultar'"
          title="Que no se proyecte, o que vuelva a salir (X)"
          data-slide-hide
          @click="culto.toggleHidden(itemId, active.key)"
        />
        <UButton
          v-if="active.joinId"
          size="sm"
          color="neutral"
          variant="ghost"
          icon="i-tabler-arrow-merge-left"
          title="Unir con la anterior (U)"
          data-slide-join
          label="Unir con la anterior"
          @click="culto.setBreak(itemId, active.joinId, false)"
        />
        <UDropdownMenu v-if="active.cuts?.length" :items="cutItems(active)">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-tabler-separator"
            label="Partir…"
            title="Empezar otra diapositiva dentro de esta (S)"
            data-slide-cut
          />
        </UDropdownMenu>
      </div>
    </header>

    <div v-if="active" class="edit-slide relative overflow-hidden rounded-panel text-white shadow-card ring-1 ring-default" :class="{ 'bg-[#17151d]': active.hidden }">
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

    <!-- No slides yet: the stage keeps its size and says what it waits for
      (NN/g: visibility of system status, empty states that guide). -->
    <div v-else class="edit-slide relative grid aspect-video place-items-center rounded-panel border-2 border-dashed border-accented bg-default p-6 text-center">
      <div class="relative flex max-w-sm flex-col items-center gap-3" aria-live="polite">
        <span class="grid size-14 place-items-center rounded-item bg-primary/10 text-primary">
          <UIcon :name="waiting.icon" class="size-7" :class="{ 'animate-spin': waiting.spin }" />
        </span>
        <p class="text-lg font-semibold">
          {{ waiting.title }}
        </p>
        <p class="text-sm text-muted">
          {{ waiting.text }}
        </p>
        <UButton
          v-if="waiting.action"
          size="md"
          class="mt-1"
          :icon="waiting.actionIcon"
          :label="waiting.action"
          @click="emit('complete')"
        />
      </div>
    </div>

    <div
      ref="strip"
      v-scroll-fade-x
      class="no-bar -mx-1 min-w-0 shrink-0 overflow-x-auto"
      role="group"
      :title="canReorder ? 'Arrastra para cambiar el orden' : undefined"
      :aria-label="canReorder ? 'Diapositivas: ← → para recorrerlas, arrastra para cambiar el orden' : 'Diapositivas: ← → para recorrerlas'"
      @keydown.left.prevent="step(-1)"
      @keydown.right.prevent="step(1)"
    >
      <VueDraggable
        :model-value="[...entry.all]"
        :disabled="!canReorder"
        class="flex w-max gap-2.5 p-1"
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
          class="relative w-28 shrink-0 overflow-hidden rounded-tile transition-opacity"
          :class="[
            screen.key === active?.key ? 'ring-3 ring-primary' : 'ring-1 ring-default opacity-80 hover:opacity-100',
            { grayscale: screen.hidden },
          ]"
          :data-screen="screen.key"
          :aria-current="screen.key === active?.key ? 'true' : undefined"
          :aria-label="screen.hidden ? 'Diapositiva oculta' : `Diapositiva ${projectedNumber(screen)}`"
          @click="choose(screen)"
        >
          <span class="pointer-events-none block">
            <CultoScreen :screen="screen.screen" />
          </span>
          <span
            class="absolute bottom-1 left-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.68rem] font-bold tabular-nums"
            :class="screen.key === active?.key ? 'bg-primary text-inverted' : 'bg-black/70 text-white'"
            aria-hidden="true"
          >
            <UIcon v-if="screen.hidden" name="i-tabler-eye-off" class="size-3" />
            <template v-else>{{ projectedNumber(screen) }}</template>
          </span>
        </button>
      </VueDraggable>
    </div>
  </section>
</template>

<style>
/* On a computer the chosen slide is as large as its column lets it be, with
   its thumbnails under it; on a phone, as wide as the page. */
.edit-slide {
  width: 100%;
}
@container edit-stage (min-width: 1px) {
  .edit-slide {
    width: min(100cqw - 2px, max((100cqh - 9.5rem) * 16 / 9, 20rem));
  }
}
</style>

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
