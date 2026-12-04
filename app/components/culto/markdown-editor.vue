<script setup lang="ts">
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { StyleLine } from "~/utils/culto/line-style";
import type { Background } from "~~/lib/culto";

import { markdownDownload, talksFromFiles } from "~/utils/culto/import-slides";
import { hasOwnLineStyle } from "~/utils/culto/line-style";
import { appendToSlide, MARKDOWN_TEMPLATE, pageLines, parseDeck, setSlideMeta, slideAtLine, slidePage } from "~/utils/culto/markdown";

// The slides in Markdown, in one screen of three parts (the same as
// SúperBiblia's audience editor): the slides on the left, the view of the
// chosen one in the middle and the text (one, «---» between slides) on the
// right. The cursor in the text chooses the slide; touching a slide on the
// left takes the cursor to its text. «Ajustes» (layout, picture, alignment,
// background, letters) opens in a panel over the text, so the view stays in
// sight while it changes.
const props = defineProps<{
  /** The element's screens, as they are projected. */
  entry: ItemScreens;
  /** Its name, for the downloaded file. */
  title: string;
  /** The element's background, which a slide without its own has. */
  inherited?: Background;
}>();
const text = defineModel<string>({ required: true });
/** The slide where the cursor is (DeckSlide.index). */
const slideIndex = defineModel<number>("slide", { default: 0 });

const area = useTemplateRef<HTMLTextAreaElement>("area");
const deck = computed(() => parseDeck(text.value));
const slide = computed(() => deck.value.slides.find(s => s.index === slideIndex.value) ?? null);

/** The screens a slide becomes (more than one if its text does not fit). */
function screensOf(index: number) {
  return props.entry.all.filter(s => s.key === `s${index}` || s.key.includes(`:s${index}:`));
}
/** Its number among the slides (1, 2…). */
function position(index: number): number {
  return deck.value.slides.findIndex(s => s.index === index) + 1;
}
function slideTitle(index: number): string {
  const s = deck.value.slides.find(x => x.index === index);
  if (!s)
    return "";
  return (/^#{1,3} (\S.*)$/m.exec(s.content)?.[1]
    ?? /^>\s*(\S.*)$/m.exec(s.content)?.[1]
    ?? s.content.split("\n").find(l => l.trim() && !l.trim().startsWith("<"))
    ?? (s.meta.image
      ? "Imagen"
      : "Vacía")).replace(/[*_`\\]/g, "").trim().slice(0, 60);
}
const isHidden = (meta: Record<string, unknown>) => meta.hide === true || meta.disabled === true;

// ------------------------------------------------------------ where it is
function followCursor() {
  const el = area.value;
  if (!el)
    return;
  const line = el.value.slice(0, el.selectionStart).split("\n").length - 1;
  const found = slideAtLine(deck.value, line);
  if (found)
    slideIndex.value = found.index;
}

/** First line of a slide in the text (its frontmatter, if it has one). */
function firstLine(index: number): number | null {
  const s = deck.value.slides.find(x => x.index === index);
  return s
    ? Math.max(0, (s.lines.meta?.from ?? s.lines.from) - (s.lines.opened
        ? 1
        : 0))
    : null;
}

/** Where, in px from the top of the text, a line starts (with the rows that wrap). */
function lineTop(el: HTMLTextAreaElement, line: number): number {
  const style = getComputedStyle(el);
  const mirror = document.createElement("div");
  for (const prop of [
    "fontFamily",
    "fontSize",
    "fontWeight",
    "lineHeight",
    "letterSpacing",
    "wordSpacing",
    "tabSize",
    "paddingTop",
    "paddingLeft",
    "paddingRight",
  ] as const)
    mirror.style[prop] = style[prop];
  Object.assign(mirror.style, {
    position: "absolute",
    visibility: "hidden",
    top: "0",
    left: "-9999px",
    boxSizing: "border-box",
    width: `${el.clientWidth}px`,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  });
  mirror.textContent = `${el.value.split("\n").slice(0, line).join("\n")}${line
    ? "\n"
    : ""}`;
  const mark = document.createElement("span");
  mark.textContent = "​";
  mirror.append(mark);
  document.body.append(mirror);
  const top = mark.offsetTop;
  mirror.remove();
  return top;
}

/** The cursor at the start of a slide's text, in sight. */
function goToSlide(index: number) {
  const s = deck.value.slides.find(x => x.index === index);
  const el = area.value;
  slideIndex.value = index;
  if (!s || !el)
    return;
  const lines = text.value.split("\n");
  const pos = lines.slice(0, s.lines.from).join("\n").length + (s.lines.from
    ? 1
    : 0);
  // The cursor before the focus: on taking it, the text reads where the
  // cursor is (followCursor) and would otherwise choose the slide before.
  el.setSelectionRange(pos, pos);
  el.focus({ preventScroll: true });
  const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 24;
  el.scrollTo({
    top: Math.max(0, lineTop(el, firstLine(index) ?? 0) - lineHeight * 1.5),
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

// The slide where the cursor is, marked in the text (a band behind its
// rows), to see which part of the text is the chosen one.
const band = ref<{ top: number; height: number } | null>(null);
const scrollTop = ref(0);
function measureBand() {
  const el = area.value;
  const s = slide.value;
  const from = s
    ? firstLine(s.index)
    : null;
  if (!el || !s || from === null || deck.value.slides.length < 2) {
    band.value = null;
    return;
  }
  const top = lineTop(el, from);
  const next = deck.value.slides.find(x => x.index > s.index);
  const end = next
    ? lineTop(el, firstLine(next.index)!)
    : el.scrollHeight - Number.parseFloat(getComputedStyle(el).paddingBottom);
  band.value = {
    top,
    height: Math.max(0, end - top),
  };
}
watch([slideIndex, text], () => nextTick(measureBand));
useResizeObserver(area, measureBand);

// The chosen slide, in sight in the strip (on a phone and a tablet it goes sideways).
watch(slideIndex, (index) => {
  nextTick(() => document.querySelector(`[data-markdown-rail-slide="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
}, { immediate: true });

onMounted(() => {
  if (slide.value)
    nextTick(() => goToSlide(slide.value!.index));
  else if (deck.value.slides.length)
    goToSlide(deck.value.slides[0]!.index);
});

/** Per slide: its first screen, how many it takes and its marks. */
const rail = computed(() => deck.value.slides.map((s) => {
  const screens = screensOf(s.index);
  return {
    index: s.index,
    n: position(s.index),
    title: slideTitle(s.index),
    screen: screens[0]?.screen ?? null,
    pages: screens.length,
    hidden: isHidden(s.meta),
    letters: hasOwnLineStyle(s.meta),
  };
}));
const viewScreens = computed(() => slide.value
  ? screensOf(slide.value.index)
  : []);

// ------------------------------------------------------------ this slide
/** Keys of its frontmatter set, keeping the text's cursor where it was. */
function setMeta(key: string, value: string | null, index = slide.value?.index) {
  if (index === undefined)
    return;
  const el = area.value;
  const keep = el?.selectionStart ?? 0;
  const before = text.value.length;
  text.value = setSlideMeta(text.value, index, key, value || null);
  nextTick(() => {
    const shift = text.value.length - before;
    el?.setSelectionRange(keep + shift, keep + shift);
  });
}
// «Letras»: the chosen line, and where it is kept (the presentation, at the
// top of the first slide; or this slide).
const letterLine = ref<StyleLine>("title");
const letterLines = computed(() => slide.value
  ? pageLines(slidePage(slide.value, "h:"))
  : []);
function setLetters(key: string, value: string | null, wholeDeck: boolean) {
  setMeta(key, value, wholeDeck
    ? deck.value.slides[0]?.index
    : slide.value?.index);
}
// ------------------------------------------------------------ actions
const note = ref("");
const undo = shallowRef<string | null>(null);
function newSlide() {
  const body = text.value.replace(/\s+$/, "");
  text.value = `${body}${body
    ? "\n\n---\n\n"
    : ""}## `;
  nextTick(() => {
    const el = area.value!;
    el.focus();
    el.setSelectionRange(text.value.length, text.value.length);
    el.scrollTop = el.scrollHeight;
    followCursor();
  });
}
function useTemplate() {
  undo.value = text.value;
  text.value = MARKDOWN_TEMPLATE;
  note.value = "Plantilla puesta: cámbiala por tu texto.";
  nextTick(() => goToSlide(deck.value.slides[0]?.index ?? 0));
}
function undoChange() {
  if (undo.value === null)
    return;
  text.value = undo.value;
  undo.value = null;
  note.value = "";
}

// «Agregar»: a split button. The frequent one in sight (new slide); the
// arrow opens the rest (NN/g: nothing frequent hidden in a menu).
const addOpen = ref(false);
const addMenu = useTemplateRef<HTMLElement>("addMenu");
const addToggle = useTemplateRef<HTMLButtonElement>("addToggle");
function menuItems(): HTMLButtonElement[] {
  return [
    ...addMenu.value?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [],
  ];
}
function toggleAdd() {
  addOpen.value = !addOpen.value;
  if (addOpen.value)
    nextTick(() => menuItems()[0]?.focus());
}
function closeAdd(focusToggle = false) {
  addOpen.value = false;
  if (focusToggle)
    addToggle.value?.focus();
}
// With the menu open, Escape closes it (not the editor).
function onAddEscape(e: KeyboardEvent) {
  if (!addOpen.value)
    return;
  e.stopPropagation();
  closeAdd(true);
}
function onAddFocusOut(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null))
    addOpen.value = false;
}
function menuKeys(e: KeyboardEvent) {
  const items = menuItems();
  const at = items.indexOf(document.activeElement as HTMLButtonElement);
  const step = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key];
  if (step) {
    e.preventDefault();
    items[(at + step + items.length) % items.length]?.focus();
  }
  else if (e.key === "Home" || e.key === "End") {
    e.preventDefault();
    items[e.key === "Home"
      ? 0
      : items.length - 1]?.focus();
  }
}
function fromMenu(action: () => void) {
  addOpen.value = false;
  action();
}

// «Imagen en esta diapositiva»: one of the gallery, one brought before or
// new photos, at the end of the chosen slide's text.
const pictureOpen = ref(false);
function onPicture(refs: string[]) {
  pictureOpen.value = false;
  const pictures = refs.map(ref => `![](${ref})`).join("\n\n");
  if (slide.value) {
    text.value = appendToSlide(text.value, slide.value.index, pictures);
  }
  else {
    text.value = `${text.value.replace(/\s+$/, "")}${text.value.trim()
      ? "\n\n---\n\n"
      : ""}${pictures}\n`;
  }
  note.value = refs.length === 1
    ? "Imagen agregada."
    : `${refs.length} imágenes agregadas.`;
}

// «Abrir .md o .zip»: it replaces the text (with «Deshacer»).
const fileInput = useTemplateRef<HTMLInputElement>("fileInput");
async function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = [
    ...input.files ?? [],
  ];
  input.value = "";
  try {
    const { talks } = await talksFromFiles(files);
    const talk = talks[0];
    if (!talk) {
      note.value = "No vino ningún archivo .md.";
      return;
    }
    undo.value = text.value;
    text.value = talk.markdown;
    note.value = talk.missing.length
      ? `Faltan imágenes: ${talk.missing.join(", ")}. Elígelas junto con el .md, o en un .zip con él.`
      : "Texto abierto.";
    nextTick(() => goToSlide(deck.value.slides[0]?.index ?? 0));
  }
  catch (err) {
    note.value = `No se pudo leer: ${err instanceof Error
      ? err.message
      : String(err)}`;
  }
}

const downloading = ref(false);
async function download() {
  downloading.value = true;
  try {
    // With pictures of this device: a .zip with them.
    const { blob, name } = await markdownDownload(props.title || deckTitle(), text.value);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    note.value = `Se descargó «${name}».`;
  }
  finally {
    downloading.value = false;
  }
}
function deckTitle() {
  return slideTitle(deck.value.slides[0]?.index ?? 0) || "diapositivas";
}

const guideOpen = ref(false);

const counts = computed(() => {
  const all = deck.value.slides.length;
  if (!all)
    return "Sin diapositivas todavía";
  const hidden = deck.value.slides.filter(s => isHidden(s.meta)).length;
  const screens = props.entry.all.length;
  return `${all} ${all === 1
    ? "diapositiva"
    : "diapositivas"} · ${screens} ${screens === 1
    ? "pantalla"
    : "pantallas"}${hidden
    ? ` · ${hidden} sin proyectar`
    : ""}`;
});
/** On a phone, the view or the text (both do not fit). */
const phoneTab = ref<"view" | "text">("view");

// ------------------------------------------------------------ Bible quote
// «Cita bíblica»: looked up, it goes where the text's cursor was (or is copied).
const verseOpen = ref(false);
function openVerse() {
  phoneTab.value = "text";
  verseOpen.value = true;
}
function closeVerse() {
  verseOpen.value = false;
  nextTick(() => area.value?.focus({ preventScroll: true }));
}
/** The last line with text of a slide (to leave the cursor there). */
function appendedEnd(source: string, index: number): number {
  const s = parseDeck(source).slides.find(x => x.index === index);
  return s
    ? s.lines.to
    : source.split("\n").length;
}
function insertVerse(markdown: string) {
  const el = area.value;
  const at = el?.selectionStart ?? text.value.length;
  const line = text.value.slice(0, at).split("\n").length - 1;
  const current = slideAtLine(deck.value, line);
  const meta = current?.lines.meta;
  let next: string;
  let cursor: number;
  if (current && meta && line <= meta.to) {
    // In the header («---», layout:…): at the end of that slide's text.
    next = appendToSlide(text.value, current.index, markdown);
    cursor = next.split("\n").slice(0, appendedEnd(next, current.index)).join("\n").length;
  }
  else {
    const before = text.value.slice(0, at).replace(/[ \t]+$/, "");
    const rest = text.value.slice(at).replace(/^[ \t]+/, "");
    const lead = !before
      ? ""
      : before.endsWith("\n\n")
        ? ""
        : before.endsWith("\n")
          ? "\n"
          : "\n\n";
    const tail = !rest
      ? "\n"
      : rest.startsWith("\n\n")
        ? ""
        : rest.startsWith("\n")
          ? "\n"
          : "\n\n";
    next = `${before}${lead}${markdown}${tail}${rest}`;
    cursor = before.length + lead.length + markdown.length;
  }
  text.value = next;
  verseOpen.value = false;
  undo.value = null;
  note.value = "Cita insertada.";
  nextTick(() => {
    if (!el)
      return;
    el.setSelectionRange(cursor, cursor);
    el.focus({ preventScroll: true });
    followCursor();
  });
}

// ------------------------------------------------------------ the guides
// On a computer, two guides (as in the service editor): between the strip
// and the view, and between the view and the text. At first (0) the three
// parts are as wide; dragging a guide fixes its own in px, and a double
// click shares them out equally again.
const layout = useLocalStorage("markdown-editor-layout", { rail: 0, text: 0 });
const grid = useTemplateRef<HTMLElement>("grid");
const textBox = useTemplateRef<HTMLElement>("textBox");
const railBox = useTemplateRef<HTMLElement>("railBox");
const { width: gridWidth } = useElementSize(grid);
const { width: textNow } = useElementSize(textBox, undefined, { box: "border-box" });
const { width: railNow } = useElementSize(railBox, undefined, { box: "border-box" });
const wide = useMediaQuery("(min-width: 1001px)");
const RAIL = { min: 200, max: 520 };
const TEXT_MIN = 280;
const VIEW_MIN = 360;
const HANDLES = 40;
const within = (v: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, v)));
const third = computed(() => Math.round((gridWidth.value - HANDLES) / 3));
const railMax = computed(() => Math.max(RAIL.min, Math.min(RAIL.max, gridWidth.value - HANDLES - VIEW_MIN - TEXT_MIN)));
const railWidth = computed({
  get: () => layout.value.rail
    ? within(layout.value.rail, RAIL.min, railMax.value)
    : Math.round(railNow.value),
  set: (v: number) => {
    layout.value = { ...layout.value, rail: v };
  },
});
const textMax = computed(() => Math.max(TEXT_MIN, gridWidth.value - HANDLES - railWidth.value - VIEW_MIN));
const textWidth = computed({
  get: () => layout.value.text
    ? within(layout.value.text, TEXT_MIN, textMax.value)
    : Math.round(textNow.value),
  set: (v: number) => {
    layout.value = { ...layout.value, text: v };
  },
});
const gridStyle = computed(() => wide.value
  ? {
      gridTemplateColumns: `${layout.value.rail
        ? `${railWidth.value}px`
        : "minmax(0, 0.8fr)"} auto minmax(0, 1.1fr) auto ${layout.value.text
        ? `${textWidth.value}px`
        : "minmax(0, 1.1fr)"}`,
    }
  : undefined);

// ------------------------------------------------------------ settings
// The chosen slide's settings (layout, background, letters…) in a panel
// beside it that does not cover the view: something changes and it is seen
// at once. «Ajustes», above the view (next to what it changes: one button,
// NN/g); it follows the slide that is chosen.
const settingsOpen = ref(false);
const settingsHead = useTemplateRef<HTMLElement>("settingsHead");
let settingsFrom: HTMLElement | null = null;
function openSettings(e?: Event) {
  settingsFrom = (e?.currentTarget as HTMLElement | null) ?? null;
  settingsOpen.value = true;
  // On a phone the view goes at the top and the settings below, in a sheet.
  phoneTab.value = "view";
  nextTick(() => settingsHead.value?.focus());
}
function closeSettings() {
  settingsOpen.value = false;
  nextTick(() => settingsFrom?.isConnected && settingsFrom.focus());
}
// With the settings open, Escape closes them (not the editor).
function onSettingsEscape(e: KeyboardEvent) {
  if (!settingsOpen.value || addOpen.value)
    return;
  e.stopPropagation();
  closeSettings();
}
const phone = useMediaQuery("(max-width: 640px)");
// On a phone the settings go with the view: open, the view is seen; going
// to the text closes them.
watch(phone, (small) => {
  if (small && settingsOpen.value)
    phoneTab.value = "view";
});
watch(phoneTab, (tab) => {
  if (phone.value && tab === "text" && settingsOpen.value)
    settingsOpen.value = false;
});
// The panel goes over the text: where the text is in the grid is measured.
const textRect = ref<{ top: number; left: number; width: number; height: number } | null>(null);
function measureText() {
  const el = textBox.value;
  textRect.value = el
    ? {
        top: el.offsetTop,
        left: el.offsetLeft,
        width: el.offsetWidth,
        height: el.offsetHeight,
      }
    : null;
}
useResizeObserver(grid, measureText);
useResizeObserver(textBox, measureText);
const drawerStyle = computed(() => phone.value || !textRect.value
  ? undefined
  : {
      top: `${textRect.value.top}px`,
      left: `${textRect.value.left}px`,
      width: `${textRect.value.width}px`,
      height: `${textRect.value.height}px`,
    });

// A line touched in the view chooses it in «Letras» (and opens «Ajustes»).
const LINE_OF: [string, StyleLine][] = [
  [".page-eyebrow", "eyebrow"],
  [".page-title", "title"],
  [".page-reference", "reference"],
  [".page-body", "body"],
];
function onPick(e: MouseEvent) {
  const target = e.target as HTMLElement;
  const hit = LINE_OF.find(([selector]) => target.closest(selector));
  if (!hit)
    return;
  letterLine.value = hit[1];
  if (!settingsOpen.value)
    openSettings();
}
</script>

<template>
  <div class="me" data-markdown-editor @keydown.esc="onSettingsEscape">
    <div
      ref="grid"
      class="me-grid"
      :data-tab="phoneTab"
      :data-settings="settingsOpen ? '' : undefined"
      :style="gridStyle"
    >
      <section ref="railBox" class="me-col me-rail-col" aria-labelledby="me-h-rail">
        <header class="me-head">
          <h2 id="me-h-rail">
            Diapositivas
          </h2>
          <span class="me-count" data-markdown-count="rail">
            <b>{{ rail.length }}</b>
          </span>
        </header>
        <nav v-scroll-fade class="me-rail" aria-labelledby="me-h-rail">
          <button
            v-for="item in rail"
            :key="item.index"
            type="button"
            class="me-pair"
            :class="{ 'me-on': item.index === slideIndex, 'me-hidden': item.hidden }"
            :aria-current="item.index === slideIndex ? 'true' : undefined"
            :data-markdown-rail-slide="item.index"
            @click="goToSlide(item.index)"
          >
            <span class="me-pair-name"><b>{{ item.n }}</b>{{ item.title }}</span>
            <span class="me-thumb">
              <CultoScreen v-if="item.screen" :screen="item.screen" />
              <span v-else class="me-thumb-none">{{ item.hidden ? 'No se proyecta' : 'Preparando…' }}</span>
              <span
                v-if="item.letters"
                class="me-own-letters"
                title="Letras propias"
                aria-hidden="true"
              >Aa</span>
              <span v-if="item.pages > 1" class="me-pages">{{ item.pages }} pantallas</span>
            </span>
          </button>
          <p v-if="!rail.length" class="me-note me-rail-empty">
            Aquí aparece cada diapositiva cuando escribas el texto.
          </p>
        </nav>
      </section>

      <CultoResizeHandle
        v-model="railWidth"
        class="me-handle"
        label="Ancho de la lista de diapositivas"
        :min="RAIL.min"
        :max="railMax"
        :initial="third"
      />

      <div
        v-scroll-fade
        class="me-view"
        role="region"
        aria-labelledby="me-h-view"
      >
        <header class="me-head me-view-head">
          <h2 id="me-h-view">
            Vista
          </h2>
          <span v-if="slide" class="me-count" data-markdown-count="view">Diapositiva <b>{{ position(slide.index) }}</b> de {{ deck.slides.length }}</span>
          <UButton
            v-if="slide"
            color="neutral"
            :variant="settingsOpen ? 'soft' : 'outline'"
            icon="i-tabler-adjustments-horizontal"
            label="Ajustes"
            class="me-settings-btn"
            aria-controls="me-settings"
            :aria-expanded="settingsOpen"
            data-markdown-settings
            @click="settingsOpen ? closeSettings() : openSettings($event)"
          />
        </header>
        <div class="me-tabs me-seg" role="tablist" aria-label="Ver">
          <button
            type="button"
            role="tab"
            :aria-selected="phoneTab === 'view'"
            :aria-checked="phoneTab === 'view'"
            @click="phoneTab = 'view'"
          >
            Vista
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="phoneTab === 'text'"
            :aria-checked="phoneTab === 'text'"
            @click="phoneTab = 'text'"
          >
            Texto
          </button>
        </div>
        <template v-if="slide">
          <div
            v-for="(s, i) in viewScreens"
            :key="s.key"
            class="me-stage"
            :data-pick="letterLine"
            data-markdown-preview
            @click="onPick"
          >
            <span v-if="viewScreens.length > 1" class="me-stage-n">Pantalla {{ i + 1 }} de {{ viewScreens.length }}</span>
            <CultoScreen :screen="s.screen" />
          </div>
          <div v-if="!viewScreens.length" class="me-stage me-stage-none">
            {{ isHidden(slide.meta) ? 'Esta diapositiva no se proyecta: está marcada «No proyectar» en Ajustes.' : entry.status === 'error' ? entry.error : 'Preparando la vista…' }}
          </div>
          <p class="me-note">
            <template v-if="viewScreens.length > 1">
              Su texto no cabe en una pantalla: sigue en {{ viewScreens.length }}.
            </template>
            Toca una línea (título, texto…) para cambiar sus letras.
          </p>
        </template>
        <div v-else class="me-empty">
          <p class="me-note">
            Escribe en el texto: cada «---» solo en una línea empieza otra diapositiva. O empieza con la plantilla, que muestra cómo se escribe cada diseño.
          </p>
          <div class="me-empty-actions">
            <UButton
              icon="i-tabler-template"
              label="Empezar con la plantilla"
              data-markdown-template
              @click="useTemplate"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-plus"
              label="Nueva diapositiva"
              @click="newSlide"
            />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-file-upload"
              label="Abrir .md o .zip"
              @click="fileInput?.click()"
            />
          </div>
        </div>
      </div>

      <CultoResizeHandle
        v-model="textWidth"
        class="me-handle"
        label="Ancho del texto"
        reverse
        :min="TEXT_MIN"
        :max="textMax"
        :initial="third"
      />

      <div ref="textBox" class="me-text">
        <header class="me-head">
          <h2 id="me-h-text">
            Texto
          </h2>
          <span class="me-count" data-markdown-count="text">Markdown</span>
          <UButton
            color="neutral"
            :variant="verseOpen ? 'soft' : 'outline'"
            icon="i-tabler-book"
            label="Cita bíblica"
            class="me-verse-btn"
            :aria-expanded="verseOpen"
            data-markdown-verse-open
            @mousedown.prevent
            @click="verseOpen ? (verseOpen = false) : openVerse()"
          />
        </header>
        <label for="me-markdown" class="me-text-hint">Cada «---» solo en una línea empieza otra diapositiva</label>
        <CultoMarkdownVerse v-if="verseOpen" @insert="insertVerse" @close="closeVerse" />
        <div class="me-area">
          <div
            v-if="band"
            class="me-band"
            aria-hidden="true"
            data-markdown-band
            :style="{ top: `${band.top}px`, height: `${band.height}px`, transform: `translateY(${-scrollTop}px)` }"
          />
          <textarea
            id="me-markdown"
            ref="area"
            v-model="text"
            v-scroll-fade
            spellcheck="true"
            data-markdown-text
            @click="followCursor"
            @keyup="followCursor"
            @focus="followCursor"
            @scroll="scrollTop = ($event.target as HTMLTextAreaElement).scrollTop"
          />
        </div>
      </div>

      <aside
        v-if="settingsOpen"
        id="me-settings"
        class="me-drawer"
        :style="drawerStyle"
        aria-labelledby="me-h-settings"
        data-markdown-settings-panel
      >
        <header class="me-head">
          <h2 id="me-h-settings" ref="settingsHead" tabindex="-1">
            Ajustes
          </h2>
          <span v-if="slide" class="me-count">Diapositiva <b>{{ position(slide.index) }}</b></span>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-tabler-x"
            class="me-drawer-close"
            aria-label="Cerrar los ajustes"
            title="Cerrar"
            data-markdown-settings-close
            @click="closeSettings"
          />
        </header>
        <div v-scroll-fade class="me-drawer-body">
          <template v-if="slide">
            <CultoMarkdownSlide
              v-model="text"
              :index="slide.index"
              :inherited="inherited"
              bare
            />
            <CultoMarkdownLetters
              v-model:line="letterLine"
              :head="deck.head"
              :meta="slide.meta"
              :first="slide.index === deck.slides[0]?.index"
              :present="letterLines"
              @set="setLetters"
            />
          </template>
          <p v-else class="me-note">
            Escribe una diapositiva para ajustarla.
          </p>
        </div>
      </aside>
    </div>

    <input
      ref="fileInput"
      type="file"
      accept=".md,.markdown,text/markdown,text/plain,.zip,application/zip,image/*"
      multiple
      class="hidden"
      data-markdown-file
      @change="onFile"
    >

    <div class="me-bar">
      <p class="me-status" role="status" data-markdown-status>
        {{ note || counts }}<template v-if="undo !== null">
          <button
            type="button"
            class="me-link"
            data-markdown-undo
            @click="undoChange"
          >
            Deshacer
          </button>
        </template>
      </p>
      <div class="me-add" @focusout="onAddFocusOut" @keydown.esc="onAddEscape">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-tabler-plus"
          class="me-add-main"
          aria-label="Nueva diapositiva"
          data-markdown-new
          @click="newSlide"
        >
          <span class="me-label">Nueva diapositiva</span>
        </UButton>
        <button
          ref="addToggle"
          type="button"
          class="me-add-more"
          aria-label="Más formas de agregar"
          aria-haspopup="menu"
          :aria-expanded="addOpen"
          data-markdown-add-menu
          @click="toggleAdd"
        >
          <UIcon name="i-tabler-chevron-up" class="size-5" />
        </button>
        <div
          v-if="addOpen"
          ref="addMenu"
          class="me-menu"
          role="menu"
          aria-label="Agregar"
          @keydown="menuKeys"
        >
          <button type="button" role="menuitem" @click="fromMenu(newSlide)">
            <UIcon name="i-tabler-plus" class="size-5" />
            <span><b>Nueva diapositiva</b><small>Al final del texto</small></span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-markdown-add-image
            @click="fromMenu(() => (pictureOpen = true))"
          >
            <UIcon name="i-tabler-photo-plus" class="size-5" />
            <span><b>Imagen en esta diapositiva</b><small>De la galería o tus fotos, dentro del texto</small></span>
          </button>
          <button type="button" role="menuitem" @click="fromMenu(openVerse)">
            <UIcon name="i-tabler-book" class="size-5" />
            <span><b>Cita bíblica</b><small>Búscala y va donde está el cursor</small></span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-markdown-open-file
            @click="fromMenu(() => fileInput?.click())"
          >
            <UIcon name="i-tabler-file-upload" class="size-5" />
            <span><b>Abrir .md o .zip</b><small>Reemplaza el texto (se puede deshacer)</small></span>
          </button>
        </div>
      </div>
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-tabler-help-circle"
        class="me-compact"
        aria-label="Cómo se escribe"
        @click="guideOpen = true"
      >
        <span class="me-label">Cómo se escribe</span>
      </UButton>
      <UButton
        icon="i-tabler-download"
        class="me-download"
        :loading="downloading"
        :disabled="!deck.slides.length"
        data-markdown-download
        @click="download"
      >
        Descargar<span class="me-long"> .md</span>
      </UButton>
    </div>

    <UModal v-model:open="pictureOpen" title="Imagen en esta diapositiva" description="Va al final del texto de la diapositiva elegida.">
      <template #body>
        <CultoPicturePicker multiple @pick="onPicture" />
      </template>
    </UModal>
    <USlideover
      v-model:open="guideOpen"
      side="right"
      title="Diapositivas en Markdown"
      description="Cómo escribir las diapositivas del sermón, paso a paso."
      :ui="{ content: 'max-w-3xl' }"
    >
      <template #body>
        <CultoMarkdownGuide />
      </template>
    </USlideover>
  </div>
</template>

<style>
.me {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  color: var(--ui-text);
}
.me-grid {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) auto minmax(0, 1.1fr) auto minmax(0, 1.1fr);
}
/* The headers of the three parts, at the same height: title and counter. */
.me-head {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 8px 8px 8px 16px;
}
.me-head h2 {
  margin: 0;
  min-width: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--ui-text-highlighted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.me-count {
  flex: none;
  margin-inline-end: auto;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border);
  font-size: 12px;
  color: var(--ui-text-muted);
  white-space: nowrap;
}
.me-count b {
  color: var(--ui-text-highlighted);
  font-weight: 700;
}
.me-col {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.me-view-head {
  position: sticky;
  top: -16px;
  z-index: 2;
  margin: -16px -16px 0;
  background: var(--ui-bg);
}
.me-rail {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.me-rail-empty {
  padding: 8px 2px;
}
.me-pair {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  padding: 8px;
  border-radius: 12px;
  border: 1.5px solid transparent;
  font-size: 13px;
  line-height: 1.3;
}
.me-pair:hover {
  background: var(--ui-bg-elevated);
}
.me-pair:focus-visible {
  outline: 3px solid var(--ui-primary);
}
.me-pair.me-on {
  border-color: var(--ui-primary);
  background: var(--ui-bg-elevated);
}
.me-pair.me-hidden {
  opacity: 0.55;
}
.me-pair-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--ui-text-highlighted);
}
.me-pair-name b {
  color: var(--ui-text-muted);
  margin-inline-end: 6px;
}
.me-thumb {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 8px;
  pointer-events: none;
}
.me-thumb-none {
  display: grid;
  place-items: center;
  height: 100%;
  border: 1px dashed var(--ui-border-accented);
  border-radius: 8px;
  color: var(--ui-text-muted);
  font-size: 12px;
}
.me-own-letters,
.me-pages {
  position: absolute;
  top: 4px;
  padding: 0 5px;
  border-radius: 6px;
  background: rgb(0 0 0 / 0.6);
  font-size: 11px;
  font-weight: 700;
}
.me-own-letters {
  right: 4px;
  color: #f29a5c;
}
.me-pages {
  left: 4px;
  color: #fff;
}
.me-view {
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.me-tabs {
  display: none !important;
}
.me-stage {
  position: relative;
  flex: none;
}
.me-stage-n {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--ui-text-muted);
}
.me-stage-none {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  padding: 16px;
  border-radius: 10px;
  border: 1px dashed var(--ui-border-accented);
  color: var(--ui-text-muted);
  text-align: center;
  font-size: 14px;
}
/* «Letras»: each line is touched to choose it; the chosen one, framed. */
.me-stage :is(.page-eyebrow, .page-title, .page-reference, .page-body) {
  cursor: pointer;
  border-radius: 8px;
  outline: 5px dashed transparent;
  outline-offset: 14px;
}
.me-stage :is(.page-eyebrow, .page-title, .page-reference, .page-body):hover {
  outline-color: rgb(255 255 255 / 0.35);
}
.me-stage[data-pick="eyebrow"] .page-eyebrow,
.me-stage[data-pick="title"] .page-title,
.me-stage[data-pick="reference"] .page-reference,
.me-stage[data-pick="body"] .page-body {
  outline-color: #f29a5c;
}
.me-note {
  margin: 0;
  font-size: 14px;
  color: var(--ui-text-muted);
}
.me-empty {
  display: grid;
  gap: 12px;
}
.me-empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.me-settings-btn,
.me-verse-btn {
  flex: none;
}
/* The settings panel: over the text, without covering the view or the strip. */
.me-drawer {
  position: absolute;
  z-index: 6;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--ui-bg);
  border-inline-start: 1px solid var(--ui-border);
  box-shadow: -12px 0 32px rgb(0 0 0 / 0.25);
}
.me-drawer h2:focus {
  outline: none;
}
.me-drawer-close {
  flex: none;
  margin-inline-start: auto;
}
.me-drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 16px 20px;
  display: grid;
  align-content: start;
  gap: 14px;
}
/* Choices side by side, as one control (radios). */
.me-seg {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px;
  border-radius: 12px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border);
}
.me-seg button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  flex: 1 1 auto;
  min-height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  text-align: center;
  font-size: 14px;
  color: var(--ui-text-muted);
}
.me-seg button:hover {
  color: var(--ui-text-highlighted);
}
.me-seg button[aria-checked="true"] {
  background: var(--ui-text-highlighted);
  color: var(--ui-bg);
  font-weight: 600;
}
.me-seg button:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
.me-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-top: 1px solid var(--ui-border);
}
.me-status {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 14px;
  color: var(--ui-text-muted);
}
.me-link {
  all: unset;
  cursor: pointer;
  margin-inline-start: 6px;
  color: var(--ui-primary);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  padding: 10px 2px;
}
.me-link:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
.me-add {
  position: relative;
  display: inline-flex;
}
.me-add-main {
  border-start-end-radius: 0;
  border-end-end-radius: 0;
}
.me-add-more {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: grid;
  place-items: center;
  min-width: 40px;
  border-radius: 0 var(--ui-radius, 6px) var(--ui-radius, 6px) 0;
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  margin-inline-start: -1px;
  color: var(--ui-text);
}
.me-add-more:hover {
  background: var(--ui-bg-elevated);
}
.me-add-more:focus-visible {
  outline: 3px solid var(--ui-primary);
}
.me-add-more[aria-expanded="true"] {
  box-shadow: inset 0 0 0 1px var(--ui-primary);
  background: color-mix(in srgb, var(--ui-primary) 14%, transparent);
}
.me-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  inset-inline-end: 0;
  z-index: 5;
  width: min(330px, calc(100vw - 24px));
  padding: 6px;
  display: grid;
  gap: 2px;
  border-radius: 14px;
  background: var(--ui-bg);
  border: 1px solid var(--ui-border);
  box-shadow: 0 16px 40px rgb(0 0 0 / 0.3);
}
.me-menu button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-height: 44px;
  padding: 10px 12px;
  border-radius: 10px;
  color: var(--ui-text-highlighted);
}
.me-menu button > :first-child {
  flex: none;
  color: var(--ui-primary);
  margin-top: 1px;
}
.me-menu button:hover,
.me-menu button:focus-visible {
  background: var(--ui-bg-elevated);
}
.me-menu button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}
.me-menu b {
  display: block;
  font-size: 15px;
  font-weight: 600;
}
.me-menu small {
  display: block;
  font-size: 13px;
  color: var(--ui-text-muted);
}
.me-text {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.me-text-hint {
  padding: 0 16px 4px;
  font-size: 13px;
  color: var(--ui-text-muted);
}
.me-area {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}
.me-band {
  position: absolute;
  inset-inline: 6px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--ui-primary) 10%, transparent);
  border-inline-start: 3px solid var(--ui-primary);
  pointer-events: none;
  transition:
    top 200ms ease,
    height 200ms ease;
}
.me-text textarea {
  position: relative;
  flex: 1;
  min-height: 0;
  border: 0;
  resize: none;
  background: transparent;
  color: var(--ui-text-highlighted);
  font:
    14px/1.65 ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
  padding: 8px 14px 14px;
  overflow-y: auto;
}
.me-text textarea:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: -3px;
}
@media (prefers-reduced-motion: reduce) {
  .me-band {
    transition: none;
  }
}
@media (max-width: 1000px) {
  .me-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .me-handle {
    display: none !important;
  }
  .me-view {
    border-inline-end: 1px solid var(--ui-border);
  }
  .me-rail-col {
    grid-column: 1 / -1;
    border-bottom: 1px solid var(--ui-border);
  }
  .me-rail-col .me-head {
    min-height: 40px;
    padding-block: 4px 0;
  }
  .me-rail {
    flex-direction: row;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .me-pair {
    flex: none;
    width: 200px;
  }
}
@media (max-width: 640px) {
  .me-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  /* On a phone, a sheet below: the view stays above, in sight. */
  .me-drawer {
    position: fixed;
    inset: auto 0 0;
    height: 55dvh;
    border-inline-start: 0;
    border-top: 1px solid var(--ui-border);
    border-radius: 18px 18px 0 0;
    box-shadow: 0 -12px 32px rgb(0 0 0 / 0.3);
  }
  /* With the sheet open, the view goes up (the strip and the tabs hide). */
  .me-grid[data-settings] .me-rail-col,
  .me-grid[data-settings] .me-tabs {
    display: none !important;
  }
  .me-tabs {
    display: flex !important;
  }
  .me-view {
    border-inline-end: 0;
  }
  .me-grid[data-tab="view"] .me-text,
  .me-grid[data-tab="text"] .me-view > :not(.me-tabs) {
    display: none;
  }
  .me-grid[data-tab="text"] {
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  .me-grid[data-tab="text"] .me-view {
    overflow: visible;
  }
  .me-text textarea {
    font-size: 16px;
  }
  .me-pair {
    width: 132px;
  }
  /* The notice above; below, in one row: add, guide and download. */
  .me-bar {
    gap: 6px;
    padding: 8px 10px;
  }
  .me-status {
    flex-basis: 100%;
  }
  .me-label,
  .me-long {
    display: none;
  }
  .me-download {
    flex: 1;
    justify-content: center;
  }
}
</style>
