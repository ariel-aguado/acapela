<script lang="ts" setup>
import type { FlatScreen, ItemScreens } from "~/composables/use-culto-screens";

import { markFound } from "~/utils/culto/found-words";
import { plainCase, rowTitle, spokenLabel } from "~/utils/culto/moment";
import { matchesCombo, SLIDES_FIND } from "~/utils/culto/shortcuts";
import { elementText, matchesWords, nearWords, normalizeSlideText, slideText } from "~/utils/culto/slide-search";

// Every slide of the service, from «Ver todas» in the order: the same dialog
// in the editor and live (NN/g: consistency), each element's slides under its
// tile and name, with their size and «Quitar». Live, tapping one projects it,
// marked as in the strip under «Al aire» (on air in red, the next one dashed,
// the ones shown dimmed), and the page opens and closes it with its
// transition (see setSlides in pages/culto/vivo.vue). In the editor, tapping
// one chooses its element.
const props = withDefaults(defineProps<{
  open: boolean;
  /** Animated by the dialog itself, where the page's transition is not available. */
  transition?: boolean;
  entries: ItemScreens[];
  flat: FlatScreen[];
  /** Live: the one on air and the one → shows, as places in `flat`. */
  live?: { index: number; next: number };
  /** In the editor: the element chosen. */
  selectedId?: string | null;
}>(), { transition: true });
const emit = defineEmits<{
  "update:open": [open: boolean];
  /** A slide, as its place in `flat`, or none in an element without slides. */
  "choose": [itemId: string, at?: number];
  "removeItem": [itemId: string];
}>();

/** The slides' size, kept for both pages; on a phone, three, two or one across. */
const SIZES = [
  { label: "Pequeñas", value: "s", cls: "grid-cols-[repeat(auto-fill,minmax(min(9rem,29%),1fr))]" },
  { label: "Medianas", value: "m", cls: "grid-cols-[repeat(auto-fill,minmax(min(13rem,44%),1fr))]" },
  { label: "Grandes", value: "l", cls: "grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))]" },
];
const size = useLocalStorage("cultoGridSize", "m");
const columns = computed(() => (SIZES.find(s => s.value === size.value) ?? SIZES[1]!).cls);

function look(itemId: string, at: number) {
  if (!props.live) {
    return itemId === props.selectedId
      ? "ring-3 ring-primary"
      : "ring-1 ring-default hover:ring-2 hover:ring-primary";
  }
  if (at === props.live.index)
    return "ring-3 ring-error";
  if (at === props.live.next)
    return "outline-2 outline-dashed outline-offset-1 outline-primary";
  return at < props.live.index
    ? "opacity-45 hover:opacity-80"
    : "ring-1 ring-default hover:ring-2 hover:ring-primary";
}
function current(itemId: string, at: number) {
  return props.live
    ? at === props.live.index
    : itemId === props.selectedId;
}

/** «Deshacer», over the dialog, does not close it. */
function keepForUndo(e: Event) {
  const target = (e as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent?.target;
  if (target instanceof Element && target.closest("[data-undo-toast]"))
    e.preventDefault();
}

const groups = computed(() => {
  const slides = new Map<string, { s: FlatScreen; at: number }[]>();
  props.flat.forEach((s, at) => {
    const list = slides.get(s.itemId);
    if (list) {
      list.push({ s, at });
    }
    else {
      slides.set(s.itemId, [
        { s, at },
      ]);
    }
  });
  return props.entries.map((entry, i) => ({ entry, n: i + 1, slides: slides.get(entry.item.id) ?? [] }));
});

// ------------------------------------------------------------ the search
// A word of an element's name brings all its slides; one of a slide's text,
// that slide.
const query = ref("");
const field = useTemplateRef<{ focus: () => void }>("field");
watch(() => props.open, open => open && (query.value = ""), { flush: "sync" });

/** Every text, normalized once; only with the dialog in use. */
const index = computed(() => groups.value.map((group) => {
  const name = normalizeSlideText(elementText(group.entry));
  return {
    ...group,
    name,
    texts: group.slides.map(({ s }) => `${name} ${normalizeSlideText(slideText(s.screen))}`),
  };
}));
const words = computed(() => normalizeSlideText(query.value).split(" ").filter(Boolean));
const shown = computed(() => {
  if (!words.value.length)
    return groups.value.map(g => ({ ...g, total: g.slides.length }));
  return index.value
    .map(({ entry, n, slides, name, texts }) => ({
      entry,
      n,
      slides: slides.filter((_, i) => matchesWords(texts[i]!, words.value)),
      total: slides.length,
      named: matchesWords(name, words.value),
    }))
    .filter(g => g.slides.length || g.named);
});
function slidesWord(n: number) {
  return n === 1
    ? "1 diapositiva"
    : `${n} diapositivas`;
}
const count = computed(() => words.value.length
  ? `${shown.value.reduce((n, g) => n + g.slides.length, 0)} de ${slidesWord(props.flat.length)}`
  : slidesWord(props.flat.length));
/** Nothing found: what was perhaps meant, from the words of the slides. */
const near = computed(() => {
  if (!words.value.length || shown.value.length)
    return [];
  const vocabulary = new Map<string, string>();
  for (const { entry, slides } of groups.value) {
    for (const text of [
      elementText(entry),
      ...slides.map(({ s }) => slideText(s.screen)),
    ]) {
      for (const word of text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
        vocabulary.set(normalizeSlideText(word), word.toLowerCase());
    }
  }
  const keys = [
    ...vocabulary.keys(),
  ];
  const wrong = words.value.findIndex(w => !keys.some(k => k.startsWith(w)));
  return wrong < 0
    ? []
    : nearWords(words.value[wrong]!, vocabulary).map(word => words.value.map((w, i) => i === wrong
        ? word
        : vocabulary.get(w) ?? w).join(" "));
});
/** Enter goes to the first one found, without choosing it. */
function focusFirst() {
  if (words.value.length)
    document.querySelector<HTMLElement>("[data-slides-grid] [data-slide]")?.focus();
}
useEventListener("keydown", (e: KeyboardEvent) => {
  if (!props.open || !matchesCombo(e, SLIDES_FIND) || (e.target as HTMLElement).closest?.("input, textarea"))
    return;
  e.preventDefault();
  field.value?.focus();
});
// What was found is marked on the slides, and on the name of their element.
watch([
  shown,
  () => props.open,
], async () => {
  await nextTick();
  markFound(props.open && words.value.length
    ? document.querySelectorAll("[data-slides-grid] :is([data-slide-screen], [data-slides-name], .moment-tile)")
    : [], words.value);
}, { flush: "post" });
onBeforeUnmount(() => markFound([], []));
// Another search starts from its first result.
watch(words, async () => {
  await nextTick();
  const grid = document.querySelector<HTMLElement>("[data-slides-grid]");
  if (grid?.parentElement)
    grid.parentElement.scrollTop = 0;
});

/** It opens at the one on air (or chosen), which takes the focus: Enter leaves it as it is. */
function focusCurrent(e: Event) {
  const on = document.querySelector<HTMLElement>("[data-slides-grid] li [aria-current=true]");
  if (!on)
    return;
  e.preventDefault();
  on.scrollIntoView({ block: "center" });
  on.focus({ preventScroll: true });
}
</script>

<template>
  <UModal
    :open="open"
    :transition="transition"
    title="Todas las diapositivas"
    :content="{ onOpenAutoFocus: focusCurrent, onInteractOutside: keepForUndo }"
    :ui="{ content: 'max-w-none sm:h-[calc(100dvh-4rem)] sm:w-[calc(100vw-4rem)]' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-6" data-slides-grid>
        <template v-if="entries.length">
          <div class="flex items-center gap-2">
            <span class="text-sm text-muted max-sm:sr-only">Tamaño</span>
            <div class="flex gap-1 rounded-full bg-(--well-bg) p-1 max-sm:flex-1" role="radiogroup" aria-label="Tamaño de las diapositivas">
              <button
                v-for="s in SIZES"
                :key="s.value"
                type="button"
                role="radio"
                :aria-checked="size === s.value"
                class="rounded-full px-3 py-1 text-sm font-medium max-sm:flex-1 max-sm:py-2"
                :class="size === s.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-highlighted'"
                :data-slides-size="s.value"
                @click="size = s.value"
              >
                {{ s.label }}
              </button>
            </div>
          </div>
          <!-- It stays in sight while the slides scroll. -->
          <div class="slides-find sticky top-0 z-10 -mt-2">
            <AppSearchField
              ref="field"
              v-model="query"
              class="max-w-2xl"
              placeholder="Busca en las diapositivas…"
              :count="count"
              :combo="SLIDES_FIND"
              @enter="focusFirst"
            />
          </div>
        </template>
        <p v-else class="text-sm text-muted">
          El culto no tiene elementos.
        </p>
        <div v-if="entries.length && !shown.length" class="flex flex-col items-center gap-3 py-10 text-center" data-slides-none>
          <p class="text-highlighted">
            Ninguna diapositiva tiene «{{ query.trim() }}».
          </p>
          <div v-if="near.length" class="flex flex-wrap items-center justify-center gap-2 text-sm text-muted">
            <span>¿Quisiste decir…?</span>
            <UButton
              v-for="word in near"
              :key="word"
              color="neutral"
              variant="outline"
              size="sm"
              class="rounded-full"
              :label="word"
              data-slides-near
              @click="query = word"
            />
          </div>
        </div>
        <!-- The whole row lights up with the mouse on it and shows its «Quitar»,
          and turns red from it: what goes is seen before pressing it. -->
        <section
          v-for="{ entry, n, slides, total } in shown"
          :key="entry.item.id"
          class="slides-row -mx-2 -my-2 flex flex-col gap-2.5 rounded-item p-2 transition-colors hover:bg-elevated/60 has-[[data-item-remove]:focus-visible]:bg-error/10 has-[[data-item-remove]:hover]:bg-error/10"
          :data-grid-item="entry.item.id"
          :aria-label="`${n}. ${spokenLabel(entry)}`"
        >
          <h3 class="flex min-w-0 items-center gap-2 text-sm font-bold text-highlighted">
            <span class="shrink-0 tabular-nums text-muted">{{ n }}</span>
            <CultoMomentTile :item="entry.item" size="sm" />
            <span class="truncate" data-slides-name>{{ plainCase(rowTitle(entry)) }}</span>
            <span class="shrink-0 text-xs font-normal tabular-nums text-muted">{{ slides.length < total ? `${slides.length} de ${slidesWord(total)}` : slidesWord(total) }}</span>
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-tabler-trash"
              label="Quitar"
              class="slides-remove ms-auto shrink-0 text-muted hover:text-error"
              :aria-label="`Quitar ${spokenLabel(entry)} del culto`"
              :data-item-remove="entry.item.id"
              @click="emit('removeItem', entry.item.id)"
            />
          </h3>
          <ul v-if="slides.length" class="grid gap-3" :class="columns">
            <li v-for="{ s, at } in slides" :key="s.key">
              <button
                type="button"
                class="relative block w-full overflow-hidden rounded-tile transition-opacity focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary"
                :class="look(entry.item.id, at)"
                :aria-current="current(entry.item.id, at) ? 'true' : undefined"
                :aria-label="`${live ? 'Proyectar' : 'Elegir'} la diapositiva ${s.index + 1} de ${spokenLabel(entry)}`"
                :data-slide="at"
                @click="emit('choose', entry.item.id, at)"
              >
                <span class="pointer-events-none block" data-slide-screen><CultoScreen :screen="s.screen" /></span>
                <span
                  class="absolute bottom-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums text-white"
                  :class="at === live?.index ? 'bg-error' : 'bg-black/70'"
                  aria-hidden="true"
                >{{ at === live?.index ? `${s.index + 1} · Al aire` : s.index + 1 }}</span>
              </button>
            </li>
          </ul>
          <button
            v-else-if="!live"
            type="button"
            class="rounded-tile border border-dashed border-warning bg-warning/10 p-3 text-start text-sm text-warning"
            @click="emit('choose', entry.item.id)"
          >
            {{ entry.status === 'loading' ? 'Preparando…' : (entry.error ?? 'Sin diapositivas') }}
          </button>
          <p v-else class="text-sm text-muted">
            {{ entry.status === 'loading' ? 'Preparando…' : (entry.error ?? 'Sin diapositivas') }}
          </p>
        </section>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
/* What scrolls behind the field does not show around it. */
.slides-find::before {
  position: absolute;
  z-index: -1;
  inset: -1rem -0.75rem -0.75rem;
  background: linear-gradient(var(--ui-bg) calc(100% - 0.75rem), transparent);
  content: "";
  pointer-events: none;
}

/* «Quitar» only with the mouse over its row or the keyboard on it; on touch,
   where there is no hover, always. Its place is kept, so nothing moves. */
@media (hover: hover) {
  .slides-row:not(:hover) .slides-remove:not(:focus-visible) {
    opacity: 0;
  }
}
</style>
