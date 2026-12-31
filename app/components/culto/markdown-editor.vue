<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

import { VueDraggable } from "vue-draggable-plus";

import type { ItemScreens } from "~/composables/use-culto-screens";
import type { DeckArrangement } from "~/utils/culto/deck-order";
import type { StyleLine } from "~/utils/culto/line-style";
import type { Background, ScreenTransition } from "~~/lib/culto";

import { rearrangeDeck, rearrangeKeys } from "~/utils/culto/deck-order";
import { markdownDownload, talksFromFiles } from "~/utils/culto/import-slides";
import { hasOwnLineStyle } from "~/utils/culto/line-style";
import { appendToSlide, backgroundValue, pageLines, parseDeck, setSlideMeta, slideAtLine, slidePage } from "~/utils/culto/markdown";
import { DECK_KEYS, kbdsOf, kbdText } from "~/utils/culto/shortcuts";
import { addItemAfter, elementAt, letterLineOf, removeElement, slideElements } from "~/utils/culto/slide-elements";
import { COMMON_MODELS } from "~/utils/culto/slide-models";
import { modelText, PLACEHOLDER, placeholderCount } from "~/utils/culto/slide-templates";
import { DECK_DRAG, quietHold } from "~/utils/culto/touch-drag";

// The slides of a presentation, on a table laid out as the service's own
// (NN/g: consistency): the slides on the left, in their order; the chosen
// one large in the middle, with the designs it can have under it and what
// can be added at the foot; and on the right what changes in it, in three
// tabs: «Diapositiva» (only this one), «Presentación» (all of them) and
// «Texto» (the Markdown both are written in, the only source).
//
// Three rules keep each thing in one place: the «Añadir» bar makes new
// slides, the panel changes what there is, and «Opciones» is for files.
//
// On a phone the panel, the designs and what can be added are sheets under
// the slide, which stays in sight; writing, the text keeps the screen.
const props = defineProps<{
  /** The element's screens, as they are projected. */
  entry: ItemScreens;
  /** Its name, over the table and for the downloaded file. */
  title: string;
  /** Every change is kept at once (not live, where it is only proposed). */
  saved?: boolean;
  /** The rest of the element (its name, its notes…) is behind this editor. */
  details?: boolean;
  /** Its section's background, when the presentation has none; and how it is said. */
  inherited?: Background;
  inheritedNote?: string;
}>();
const emit = defineEmits<{
  close: [];
  /** To the rest of the element's settings. */
  details: [];
  /** What the service keeps by slide, after moving or removing some. */
  arrange: [kept: DeckArrangement];
}>();
const text = defineModel<string>({ required: true });
/** The slide where the cursor is (DeckSlide.index). */
const slideIndex = defineModel<number>("slide", { default: 0 });
/** The element's background, which a slide without its own has. */
const background = defineModel<Background | undefined>("background");
/** What is behind its slides: its own, or its section's. */
const shownBackground = computed(() => background.value ?? props.inherited);
const transition = defineModel<ScreenTransition | undefined>("transition");
/** The letters' size, in percent. */
const scale = defineModel<number>("scale", { default: 100 });

const root = useTemplateRef<HTMLElement>("root");
const area = useTemplateRef<HTMLTextAreaElement>("area");
const textBox = useTemplateRef<HTMLElement>("textBox");
const deck = computed(() => parseDeck(text.value));
const slide = computed(() => deck.value.slides.find(s => s.index === slideIndex.value) ?? null);
const phone = useMediaQuery("(max-width: 640px)");
const wide = useMediaQuery("(min-width: 1000px)");
const mouse = useMediaQuery("(pointer: fine)");

/** The element chosen on the slide (see slide-elements.ts); none: all of it. */
const selectedElement = ref<string | null>(null);
const elements = computed(() => slide.value
  ? slideElements(text.value, slide.value)
  : []);
/** Where a Bible quote being looked up will go. */
const verse = ref<null | "cursor" | "here" | "new">(null);
// The notice, at the foot, a while.
const note = ref("");
const noteUndo = ref(false);
/** The text the notice's «Deshacer» is about. */
let noteFor: string | null = null;

/** The screens a slide becomes: one for each click, and more if it does not fit. */
function screensOf(index: number) {
  return props.entry.all.filter(s => s.key === `s${index}` || s.key.includes(`:s${index}:`));
}
/** Those screens by page: the clicks of one page are the same page. */
function pagesOf(index: number) {
  const pages = new Map<string, ReturnType<typeof screensOf>>();
  for (const s of screensOf(index)) {
    const key = s.key.replace(/@\d+$/, "");
    pages.set(key, [
      ...pages.get(key) ?? [],
      s,
    ]);
  }
  return [
    ...pages.values(),
  ];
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
      : "Vacía")).replace(/\[\[|\]\]|[*_`\\]/g, "").trim().slice(0, 60);
}
const isHidden = (meta: Record<string, unknown>) => meta.hide === true || meta.disabled === true;
/**
 * The speaker's screen a slide goes with, as SúperBiblia writes it
 * (`atril: División 1`); old keys («div.…», «title») are not shown.
 */
function atrilName(meta: Record<string, unknown>): string {
  const value = typeof meta.atril === "string"
    ? meta.atril.trim()
    : "";
  return value && !value.includes(".") && !["title", "reading", "proposition"].includes(value)
    ? value
    : "";
}
/** A slide's name: its speaker's screen, or its title. */
function slideName(index: number): string {
  const s = deck.value.slides.find(x => x.index === index);
  return (s && atrilName(s.meta)) || slideTitle(index);
}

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

/**
 * The cursor at the start of a slide's text, in sight. With `focus` the
 * text takes the focus (the arrows over a phone's keyboard); without it
 * the focus stays where it is and the phone's keyboard does not open.
 */
function goToSlide(index: number, focus = false) {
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
  if (focus)
    el.focus({ preventScroll: true });
  if (!el.clientHeight)
    return;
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
  if (!el || !s || from === null || deck.value.slides.length < 2 || !el.clientWidth) {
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

onMounted(() => {
  const first = slide.value ?? deck.value.slides[0];
  if (first)
    nextTick(() => goToSlide(first.index));
});

// ------------------------------------------------------------ the table
// What each person leaves as they like it, on this device: the widths, the
// tab and the text beside the panel.
type Tab = "slide" | "deck" | "text";
const RAIL = { min: 168, max: 340, initial: 216 };
const SIDE = { min: 300, max: 560, initial: 348 };
const table = useLocalStorage<{ rail: number; side: number; tab: Tab; pinned: boolean }>("slides-table", {
  rail: RAIL.initial,
  side: SIDE.initial,
  tab: "slide",
  pinned: false,
}, { mergeDefaults: true });
const { width: rootWidth } = useElementSize(root);
const canPin = computed(() => wide.value && rootWidth.value >= 1280);
const pinned = computed(() => canPin.value && table.value.pinned);
const tab = ref<Tab>(table.value.tab);
/** On a phone, what is open under the slide; none: all the slides. */
const sheet = ref<null | "add" | "design" | "style" | "text">(null);

const tabNow = computed<Tab>(() => {
  if (phone.value) {
    return sheet.value === "text"
      ? "text"
      : tab.value === "text"
        ? "slide"
        : tab.value;
  }
  if (pinned.value && tab.value === "text")
    return "slide";
  // Nothing yet: only the text, to write or paste it.
  return slide.value || pinned.value
    ? tab.value
    : "text";
});
const textShown = computed(() => pinned.value || tabNow.value === "text");
const sideShown = computed(() => !phone.value || sheet.value === "style" || sheet.value === "text");
const tabs = computed(() => ([
  { id: "slide", label: "Diapositiva" },
  { id: "deck", label: "Presentación" },
  { id: "text", label: "Texto" },
] as { id: Tab; label: string }[]).filter(t => t.id !== "text" || (!phone.value && !pinned.value)));
/** Chosen by hand: it opens there the next time. */
function chooseTab(id: Tab) {
  tab.value = id;
  selectedElement.value = null;
  table.value = { ...table.value, tab: id };
}
function onTabKey(e: KeyboardEvent) {
  const by = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
  if (!by)
    return;
  e.preventDefault();
  e.stopPropagation();
  const list = tabs.value;
  const next = list[(list.findIndex(t => t.id === tabNow.value) + by + list.length) % list.length]!;
  chooseTab(next.id);
  nextTick(() => document.querySelector<HTMLElement>(`[data-markdown-tab="${next.id}"]`)?.focus());
}
function togglePin() {
  table.value = { ...table.value, pinned: !table.value.pinned };
  if (!table.value.pinned)
    tab.value = "text";
}
function toggleSheet(which: NonNullable<typeof sheet.value>) {
  sheet.value = sheet.value === which
    ? null
    : which;
  if (sheet.value === "style")
    tab.value = "slide";
}
// The text was not in sight: it is taken to the chosen slide.
watch(textShown, (on) => {
  if (on)
    nextTick(() => slide.value && goToSlide(slide.value.index));
});
const railWidth = computed({
  get: () => Math.min(RAIL.max, Math.max(RAIL.min, table.value.rail)),
  set: (rail: number) => (table.value = { ...table.value, rail }),
});
const sideWidth = computed({
  get: () => Math.min(SIDE.max, Math.max(SIDE.min, table.value.side)),
  set: (side: number) => (table.value = { ...table.value, side }),
});
const TEXT_WIDTH = 340;
const gridStyle = computed(() => wide.value
  ? { gridTemplateColumns: `${railWidth.value}px auto minmax(0, 1fr) auto ${sideWidth.value + (pinned.value
      ? TEXT_WIDTH
      : 0)}px` }
  : undefined);
const sideStyle = computed(() => pinned.value
  ? { gridTemplateColumns: `${TEXT_WIDTH}px minmax(0, 1fr)` }
  : undefined);

// ------------------------------------------------------------ the slides
/** Per slide: how it looks, how many screens it takes and its marks. */
const rail = computed(() => deck.value.slides.map((s, i) => {
  const pages = pagesOf(s.index);
  return {
    index: s.index,
    n: i + 1,
    title: slideTitle(s.index),
    // With its clicks, all of it in sight.
    screen: pages[0]?.at(-1)?.screen ?? null,
    pages: pages.length,
    clicks: pages.reduce((n, p) => n + p.length - 1, 0),
    hidden: isHidden(s.meta),
    letters: hasOwnLineStyle(s.meta),
    atril: atrilName(s.meta),
    toChange: placeholdersIn(s.index),
  };
}));
/** The same list, as it is while one is dragged. */
const dragged = ref<typeof rail.value>([]);
watch(rail, items => (dragged.value = [
  ...items,
]), { immediate: true });
function onDragEnd(e: { newIndex?: number }) {
  const order = dragged.value.map(i => i.index);
  if (order.some((index, i) => index !== rail.value[i]?.index))
    reorder(order, order[e.newIndex ?? 0]!);
}
watch(slideIndex, (index) => {
  nextTick(() => document.querySelector(`[data-markdown-rail-slide="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
}, { immediate: true });

// The chosen one, large: its first page with all its clicks in sight.
const stagePages = computed(() => slide.value
  ? pagesOf(slide.value.index)
  : []);
const stagePage = ref(0);
watch(slideIndex, () => (stagePage.value = 0));
const stageScreen = computed(() => (stagePages.value[stagePage.value] ?? stagePages.value[0])?.at(-1) ?? null);

const viewScreens = computed(() => stageScreen.value
  ? [stageScreen.value]
  : []);

// ------------------------------------------------------------ one to another
const at = computed(() => deck.value.slides.findIndex(s => s.index === slideIndex.value));
function step(by: number, focus = false) {
  const next = deck.value.slides[at.value + by];
  if (next)
    goToSlide(next.index, focus);
}
let swipe: { x: number; y: number } | null = null;
let swiped = false;
function onStageDown(e: PointerEvent) {
  swipe = { x: e.clientX, y: e.clientY };
}
function onStageUp(e: PointerEvent) {
  if (!swipe)
    return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 48 || Math.abs(dy) > Math.abs(dx) * 0.6)
    return;
  swiped = true;
  setTimeout(() => (swiped = false), 0);
  step(dx < 0
    ? 1
    : -1);
}
// Swiping with the mouse does not choose a line of «Letras».
function onStageClick(e: MouseEvent) {
  if (swiped)
    e.stopPropagation();
}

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

// ------------------------------------------------------------ undo and redo
// One history for everything: what is written and what is done with a
// button, with what the service keeps by slide. Letters typed one after
// the other are one step.
type Moment = { text: string; kept: DeckArrangement };
const past = shallowRef<Moment[]>([]);
const future = shallowRef<Moment[]>([]);
const HISTORY = 100;
function keptNow(): DeckArrangement {
  const { screenOrder, hidden, breaks } = props.entry.item;
  return { screenOrder, hidden, breaks };
}
let going = false;
let lastTyped = 0;
/** What was kept before a change that also rearranges it. */
let keptBefore: DeckArrangement | null = null;
watch(text, (now, before) => {
  const kept = keptBefore ?? keptNow();
  keptBefore = null;
  if (going) {
    going = false;
    return;
  }
  const typing = !!document.activeElement?.matches("input, textarea") && Math.abs(now.length - before.length) < 3;
  const same = typing && Date.now() - lastTyped < 900 && past.value.length > 0;
  lastTyped = typing
    ? Date.now()
    : 0;
  future.value = [];
  if (!same) {
    past.value = [
      ...past.value,
      { text: before, kept },
    ].slice(-HISTORY);
  }
  // The notice's «Deshacer» was for the change before this one.
  if (noteFor !== null && noteFor !== now)
    note.value = "";
}, { flush: "sync" });
function travel(from: typeof past, to: typeof past) {
  const moment = from.value.at(-1);
  if (!moment)
    return;
  from.value = from.value.slice(0, -1);
  to.value = [
    ...to.value,
    {
      text: text.value,
      kept: keptNow(),
    },
  ];
  going = moment.text !== text.value;
  lastTyped = 0;
  note.value = "";
  const place = at.value;
  text.value = moment.text;
  emit("arrange", moment.kept);
  nextTick(() => {
    const slides = deck.value.slides;
    const back = slides[Math.min(Math.max(0, place), slides.length - 1)];
    if (back)
      goToSlide(back.index);
  });
}
const undo = () => travel(past, future);
const redo = () => travel(future, past);
function onTextKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey)
    return;
  const key = e.key.toLowerCase();
  if (key !== "z" && key !== "y")
    return;
  e.preventDefault();
  if (key === "y" || e.shiftKey)
    redo();
  else
    undo();
}

// The notices show a while, with «Deshacer» when it can be undone.
let noteTimer: ReturnType<typeof setTimeout> | undefined;
function tell(message: string, undoable = false) {
  // Once the change is in: it would take the notice away.
  nextTick(() => {
    clearTimeout(noteTimer);
    note.value = message;
    noteUndo.value = undoable;
    noteFor = undoable
      ? text.value
      : null;
    noteTimer = setTimeout(() => (note.value = ""), undoable
      ? 10000
      : 5000);
  });
}
watch(note, value => !value && (noteFor = null));
onBeforeUnmount(() => clearTimeout(noteTimer));

// ------------------------------------------------------------ order
/** The slides in another order (see rearrangeDeck), and the one that stays chosen. */
function rearrange(order: number[], place: number, message: string, moved = false) {
  keptBefore = keptNow();
  const kept = rearrangeKeys(keptBefore, order, moved);
  text.value = rearrangeDeck(text.value, order);
  emit("arrange", kept);
  selectedElement.value = null;
  nextTick(() => {
    const now = deck.value.slides[Math.min(place, deck.value.slides.length - 1)];
    if (now)
      goToSlide(now.index);
  });
  tell(message, true);
}
const orderNow = () => deck.value.slides.map(s => s.index);
function reorder(order: number[], moved: number) {
  const place = order.indexOf(moved);
  rearrange(order, place, `Ahora es la diapositiva ${place + 1}.`, true);
}
function moveSlide(by: -1 | 1) {
  const order = orderNow();
  const from = at.value;
  if (from < 0 || from + by < 0 || from + by >= order.length)
    return;
  const [moved] = order.splice(from, 1);
  order.splice(from + by, 0, moved!);
  reorder(order, moved!);
}
function duplicateSlide(index = slide.value?.index) {
  const order = orderNow();
  const from = order.indexOf(index ?? -1);
  if (from < 0)
    return;
  order.splice(from + 1, 0, order[from]!);
  rearrange(order, from + 1, "Diapositiva duplicada.");
}
function removeSlide(index = slide.value?.index) {
  const order = orderNow();
  const from = order.indexOf(index ?? -1);
  if (from < 0)
    return;
  // The one being looked at stays; if it is the one that goes, the next.
  const place = from < at.value
    ? at.value - 1
    : at.value;
  order.splice(from, 1);
  rearrange(order, place, `Diapositiva ${from + 1} quitada.`);
}
/** From the list: all of it, also when it is the one that was being changed. */
function chooseSlide(index: number) {
  selectedElement.value = null;
  goToSlide(index);
}
const allOpen = ref(false);
const rehearsing = ref(false);
function rehearse() {
  if (props.entry.screens.length)
    rehearsing.value = true;
}

// ------------------------------------------------------------ new slides
const wizardOpen = ref(false);
function onWizard(result: { markdown: string; background?: Background }) {
  text.value = result.markdown;
  if (result.background)
    background.value = result.background;
  tell("Plantilla puesta: cambia los textos de ejemplo.", true);
  sheet.value = null;
  nextTick(() => goToSlide(deck.value.slides[0]?.index ?? 0));
}
const modelsOpen = ref(false);
/**
 * One or more slides after the chosen one (or at the end): `chunk` as it
 * goes after the text before it, starting with its «---». It is left
 * chosen, with its first text to change ready to be written.
 */
function insertChunk(chunk: string) {
  const next = slide.value
    ? deck.value.slides[at.value + 1]
    : undefined;
  let from: number;
  if (next) {
    const lines = text.value.split("\n");
    const before = lines.slice(0, firstLine(next.index)!).join("\n").replace(/\s+$/, "");
    const rest = lines.slice(firstLine(next.index)!).join("\n");
    keptBefore = keptNow();
    const order = orderNow();
    // What is kept of the ones after it goes with them.
    order.splice(at.value + 1, 0, -1);
    emit("arrange", rearrangeKeys(keptBefore, order, false));
    text.value = `${before}\n\n${chunk}\n\n${rest}`;
    from = before.length + 2;
  }
  else {
    const body = text.value.replace(/\s+$/, "");
    // The first slide: no «---» before it, unless it has a frontmatter.
    const first = body
      ? chunk
      : chunk.replace(/^---\n\n/, "");
    text.value = `${body}${body
      ? "\n\n"
      : ""}${first}\n`;
    from = body.length + (body
      ? 2
      : 0);
  }
  sheet.value = null;
  nextTick(() => {
    const line = text.value.slice(0, Math.min(text.value.length, from + chunk.length - 1)).split("\n").length - 1;
    const made = slideAtLine(deck.value, line);
    if (made)
      goToSlide(made.index);
    // The slide's change lets go of the element chosen before.
    nextTick(() => !phone.value && chooseElement(elements.value.find(e => e.value.includes("[["))?.id));
  });
}
/** A model's text as a chunk: «---», its frontmatter (if any) and its text. */
function asChunk(model: string): string {
  return model.startsWith("---\n")
    ? model
    : `---\n\n${model}`;
}
function onModel(markdown: string, label: string) {
  insertChunk(asChunk(markdown));
  tell(`«${label}» añadida.`, true);
}
/** The bar: the models used the most; the rest, in «Más». */
const ADD = [
  {
    id: "portada",
    label: "Portada",
    icon: "i-tabler-layout-board",
    tint: "violet",
  },
  {
    id: "seccion",
    label: "Punto",
    icon: "i-tabler-separator",
    tint: "orange",
  },
  {
    id: "verse",
    label: "Cita bíblica",
    icon: "i-tabler-book",
    tint: "aqua",
  },
  {
    id: "puntos",
    label: "Lista",
    icon: "i-tabler-list-details",
    tint: "blue",
  },
  {
    id: "frase",
    label: "Frase",
    icon: "i-tabler-letter-case",
    tint: "pink",
  },
  {
    id: "imagen",
    label: "Imagen",
    icon: "i-tabler-photo",
    tint: "lime",
  },
];
function add(id: string) {
  if (id === "verse") {
    verse.value = "new";
    return;
  }
  const model = COMMON_MODELS.find(m => m.id === id);
  if (model)
    onModel(modelText(model), model.label);
}
/** On a phone, at the foot: the four things that are done. */
const BOTTOM = [
  { id: "add", label: "Añadir", icon: "i-tabler-circle-plus" },
  { id: "design", label: "Diseño", icon: "i-tabler-layout-board-split" },
  { id: "style", label: "Estilo", icon: "i-tabler-adjustments-horizontal" },
  { id: "text", label: "Texto", icon: "i-tabler-markdown" },
] as const;
function blankSlide() {
  onModel("## [[Título]]", "Diapositiva en blanco");
}

// ------------------------------------------------------------ texts to change
/** The texts to change (`[[…]]`): how many, and the next one chosen in the text. */
const toChange = computed(() => placeholderCount(text.value));
function placeholdersIn(index: number): number {
  const s = deck.value.slides.find(x => x.index === index);
  if (!s)
    return 0;
  const lines = text.value.split("\n");
  return placeholderCount(lines.slice(s.lines.meta?.from ?? s.lines.from, s.lines.to).join("\n"));
}
/** The next one: chosen in the text and in the view, to write over it. */
function nextPlaceholder() {
  const el = area.value;
  if (!el)
    return;
  const all = [
    ...text.value.matchAll(PLACEHOLDER),
  ];
  const found = all.find(m => m.index! >= el.selectionEnd) ?? all[0];
  if (!found)
    return;
  const line = text.value.slice(0, found.index).split("\n").length - 1;
  const where = slideAtLine(deck.value, line);
  if (where)
    goToSlide(where.index);
  el.setSelectionRange(found.index!, found.index! + found[0].length);
  if (textShown.value && !phone.value) {
    el.focus({ preventScroll: true });
    el.scrollTop = Math.max(0, lineTop(el, line) - 72);
    return;
  }
  nextTick(() => {
    // Twice the same words on a slide: the one of this line.
    const target = elements.value.find(e => e.lines.includes(line)) ?? elements.value.find(e => e.value.includes(found[0]));
    chooseElement(target?.id, true);
    // Choosing it in the panel does not lose the place in the text.
    el.setSelectionRange(found.index!, found.index! + found[0].length);
  });
}

// «Guardar como modelo» (this slide) and «Guardar como plantilla» (all of it).
const { saveModel, saveTemplate } = useSlideTemplates();
const saveOpen = ref<"model" | "template" | null>(null);
const saveName = ref("");
function openSave(kind: "model" | "template") {
  saveName.value = kind === "model"
    ? (slide.value
        ? slideTitle(slide.value.index).replace(/\[\[|\]\]/g, "")
        : "")
    : props.title;
  saveOpen.value = kind;
}
function save() {
  if (saveOpen.value === "model" && slide.value) {
    saveModel(text.value, slide.value.index, saveName.value);
    tell(`Modelo «${saveName.value || "Mi modelo"}» guardado: está en «Más», «Mis modelos».`);
  }
  else if (saveOpen.value === "template") {
    const bg = background.value
      ? backgroundValue(background.value)
      : undefined;
    saveTemplate(text.value, bg, saveName.value);
    tell(`Plantilla «${saveName.value || "Mi plantilla"}» guardada: está en «Presentación», «Ver todas», «Mías».`);
  }
  saveOpen.value = null;
}

// ------------------------------------------------------------ one more thing on it
const pictureOpen = ref(false);
function onPicture(refs: string[]) {
  pictureOpen.value = false;
  if (!slide.value)
    return;
  text.value = appendToSlide(text.value, slide.value.index, refs.map(ref => `![](${ref})`).join("\n\n"));
  tell(refs.length === 1
    ? "Imagen añadida."
    : `${refs.length} imágenes añadidas.`, true);
}
/** A title, a text, a point or a tag on the chosen slide, ready to be written. */
function addElement(kind: "heading" | "text" | "item" | "eyebrow") {
  const s = slide.value;
  if (!s)
    return;
  const items = elements.value.filter(e => e.kind === "item");
  if (kind === "eyebrow") {
    text.value = setSlideMeta(text.value, s.index, "eyebrow", "[[Etiqueta]]");
  }
  else if (kind === "heading") {
    const lines = text.value.split("\n");
    lines.splice(s.lines.from, 0, "", "## [[Título]]", "");
    text.value = lines.join("\n");
  }
  else if (kind === "item" && items.length) {
    text.value = addItemAfter(text.value, items.at(-1)!).text;
  }
  else {
    text.value = appendToSlide(text.value, s.index, kind === "item"
      ? "- [[Un punto]]"
      : "[[Un texto]]");
  }
  nextTick(() => {
    goToSlide(s.index);
    chooseElement(elements.value.filter(e => e.kind === kind).at(-1)?.id, true);
  });
}
const elementMenu = computed(() => {
  const has = (kind: string) => elements.value.some(e => e.kind === kind);
  return [
    ...(has("heading")
      ? []
      : [
          {
            label: "Título",
            icon: "i-tabler-heading",
            id: "heading",
            run: () => addElement("heading"),
          },
        ]),
    {
      label: "Texto",
      icon: "i-tabler-align-left",
      id: "text",
      run: () => addElement("text"),
    },
    {
      label: "Punto",
      icon: "i-tabler-list",
      id: "item",
      run: () => addElement("item"),
    },
    ...(has("eyebrow")
      ? []
      : [
          {
            label: "Etiqueta",
            icon: "i-tabler-tag",
            id: "eyebrow",
            run: () => addElement("eyebrow"),
          },
        ]),
    {
      label: "Imagen",
      icon: "i-tabler-photo-plus",
      id: "image",
      run: () => (pictureOpen.value = true),
    },
    {
      label: "Cita bíblica",
      icon: "i-tabler-book",
      id: "verse",
      run: () => (verse.value = "here"),
    },
  ];
});
/** The slides' own backgrounds, out of the text: the presentation's in all. */
function backgroundForAll() {
  text.value = [
    ...deck.value.slides,
  ].reverse().reduce((source, s) => s.meta.background === undefined
    ? source
    : setSlideMeta(source, s.index, "background", null), text.value);
  tell("Todas llevan ahora el fondo de la presentación.", true);
}

// ------------------------------------------------------------ files
// «Abrir .md, .html o .zip»: it replaces the text (with «Deshacer»).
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
      tell("No vino ningún archivo .md ni .html.");
      return;
    }
    text.value = talk.markdown;
    tell(talk.missing.length
      ? `Faltan imágenes: ${talk.missing.join(", ")}. Elígelas junto con el archivo, o en un .zip con él.`
      : "Archivo abierto.", true);
    nextTick(() => goToSlide(deck.value.slides[0]?.index ?? 0));
  }
  catch (err) {
    tell(`No se pudo leer: ${err instanceof Error
      ? err.message
      : String(err)}`);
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
    tell(`Se descargó «${name}».`);
  }
  finally {
    downloading.value = false;
  }
}
function deckTitle() {
  return slideTitle(deck.value.slides[0]?.index ?? 0) || "diapositivas";
}

const counts = computed(() => {
  const all = deck.value.slides.length;
  if (!all)
    return "Sin diapositivas todavía";
  const hidden = deck.value.slides.filter(s => isHidden(s.meta)).length;
  return `${all} ${all === 1
    ? "diapositiva"
    : "diapositivas"}${hidden
    ? ` · ${hidden} sin proyectar`
    : ""}`;
});

// ------------------------------------------------------------ Bible quote
// Looked up, it goes where the text's cursor is, on the chosen slide or in
// a new one: from where it was asked.
const verseDialog = computed({
  get: () => verse.value === "here" || verse.value === "new",
  set: (on: boolean) => {
    if (!on)
      verse.value = null;
  },
});
function toggleVerse() {
  verse.value = verse.value
    ? null
    : "cursor";
}
function closeVerse() {
  const written = verse.value === "cursor";
  verse.value = null;
  if (written)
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
  const to = verse.value;
  if (to === "new") {
    verse.value = null;
    insertChunk(asChunk(markdown));
    tell("Cita añadida.", true);
    return;
  }
  if (to === "here" && slide.value) {
    verse.value = null;
    text.value = appendToSlide(text.value, slide.value.index, markdown);
    tell("Cita añadida.", true);
    return;
  }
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
  verse.value = null;
  tell("Cita insertada.", true);
  nextTick(() => {
    if (!el)
      return;
    el.setSelectionRange(cursor, cursor);
    el.focus({ preventScroll: true });
    followCursor();
  });
}

// ------------------------------------------------------------ elements
// Each element of the slide (its tag, title, a paragraph, a point, a quote,
// a picture) is chosen by touching it in the view, as in Canva: it is
// marked there and the panel shows its field with its letters.
/**
 * An element changed in the panel: the text is written anew, which would
 * take its cursor to the end (and choose the last slide); it stays at the
 * start of the slide being changed.
 */
function onElementText(value: string) {
  const index = slideIndex.value;
  text.value = value;
  nextTick(() => {
    if (deck.value.slides.some(s => s.index === index))
      goToSlide(index);
  });
}
const current = computed(() => elements.value.find(e => e.id === selectedElement.value) ?? null);
/** The line of «Letras» the chosen one is drawn with; none in a picture. */
const currentLine = computed(() => {
  const line = current.value
    ? letterLineOf(current.value, viewLayout())
    : null;
  return line && letterLines.value.includes(line)
    ? line
    : null;
});
watch(currentLine, line => line && (letterLine.value = line));
watch(slideIndex, () => (selectedElement.value = null), { flush: "sync" });
/** Chosen, with its field in sight (and ready to write, but not over a phone's slide). */
function chooseElement(id: string | undefined, write = mouse.value) {
  if (!id)
    return;
  selectedElement.value = id;
  tab.value = "slide";
  if (phone.value)
    sheet.value = "style";
  if (write)
    nextTick(() => document.querySelector<HTMLElement>("[data-element-field]")?.focus({ preventScroll: true }));
}
function removeCurrent() {
  if (!current.value || !slide.value || current.value.kind === "background")
    return;
  onElementText(removeElement(text.value, slide.value, current.value));
  selectedElement.value = null;
}
function viewLayout() {
  return String(viewScreens.value[0]?.screen && "layout" in viewScreens.value[0].screen
    ? viewScreens.value[0].screen.layout
    : "");
}
const PICKABLE = ".page-eyebrow, .page-title, .page-reference, .page-body li, .page-body p, .page-body img, .page-body h1, .page-body h2, .page-body h3, .page-body h4, .page-body blockquote, .page-body .md-diagram";
/** The chosen element, outlined in the view (found again after each change). */
function markSelected() {
  const stages = document.querySelectorAll<HTMLElement>(".me-stage");
  for (const stage of stages) {
    for (const old of stage.querySelectorAll(".me-sel"))
      old.classList.remove("me-sel");
    if (!selectedElement.value)
      continue;
    // The background: the whole view, outlined inside.
    if (selectedElement.value.startsWith("background-")) {
      stage.querySelector(".projection-frame")?.classList.add("me-sel");
      continue;
    }
    const layout = viewLayout();
    for (const node of stage.querySelectorAll<HTMLElement>(PICKABLE)) {
      if (node.parentElement?.closest(".me-sel"))
        continue;
      if (elementAt(node, elements.value, layout)?.id === selectedElement.value)
        node.classList.add("me-sel");
    }
  }
}
let markFrame = 0;
function scheduleMark() {
  cancelAnimationFrame(markFrame);
  markFrame = requestAnimationFrame(markSelected);
}
watch([selectedElement, viewScreens, elements], () => nextTick(scheduleMark), { flush: "post" });
// The view is drawn again on its own (fitting, pictures): marked again then.
const viewBox = useTemplateRef<HTMLElement>("viewBox");
useMutationObserver(viewBox, (records) => {
  if (records.some(r => r.type === "childList" || r.type === "characterData"))
    scheduleMark();
}, { childList: true, subtree: true, characterData: true });
onBeforeUnmount(() => cancelAnimationFrame(markFrame));

// A line touched in the view chooses it in «Letras» (and opens «Ajustes»).
const LINE_OF: [string, StyleLine][] = [
  [".page-eyebrow", "eyebrow"],
  [".page-title", "title"],
  [".page-reference", "reference"],
  [".page-body", "body"],
];
function onPick(e: MouseEvent) {
  const target = e.target as HTMLElement;
  const layout = viewLayout();
  const el = target.closest(PICKABLE)
    ? elementAt(target, elements.value, layout)
    : undefined;
  const hit = LINE_OF.find(([selector]) => target.closest(selector));
  // Not a thing on it, nor one of its lines: what is under them, its background.
  const background = !el && (!hit || (hit[1] === "body" && !target.closest(PICKABLE)))
    ? elements.value.find(e => e.kind === "background")
    : undefined;
  if (!el && !hit && !background)
    return;
  selectedElement.value = (el ?? background)?.id ?? null;
  const line = el
    ? letterLineOf(el, layout)
    : background
      ? null
      : hit![1];
  if (line && letterLines.value.includes(line))
    letterLine.value = line;
  chooseElement((el ?? background)?.id);
}

// Escape: first what is chosen, then the sheet; then the editor.
function onEscape(e: KeyboardEvent) {
  if (selectedElement.value)
    selectedElement.value = null;
  else if (phone.value && sheet.value)
    sheet.value = null;
  else
    return;
  e.stopPropagation();
}

// ------------------------------------------------------------ options and keys
const guideOpen = ref(false);
const keysOpen = ref(false);
const optionsOpen = ref(false);
const options = computed<DropdownMenuItem[][]>(() => [
  ...(wide.value
    ? []
    : [
        [
          {
            label: "Probar",
            icon: "i-tabler-player-play",
            disabled: !props.entry.screens.length,
            onSelect: rehearse,
          },
          {
            label: "Rehacer",
            icon: "i-tabler-arrow-forward-up",
            disabled: !future.value.length,
            onSelect: redo,
          },
          ...(props.details
            ? [
                {
                  label: "Nombre, notas y sección…",
                  icon: "i-tabler-adjustments-horizontal",
                  onSelect: () => emit("details"),
                },
              ]
            : []),
        ],
      ]),
  [
    {
      "label": "Empezar con una plantilla…",
      "icon": "i-tabler-template",
      "onSelect": () => (wizardOpen.value = true),
      "data-markdown-template": "",
    },
    {
      "label": "Abrir .md, .html o .zip…",
      "icon": "i-tabler-file-upload",
      "onSelect": () => fileInput.value?.click(),
      "data-markdown-open-file": "",
    },
    {
      "label": "Descargar .md",
      "icon": "i-tabler-download",
      "disabled": !deck.value.slides.length || downloading.value,
      "onSelect": () => void download(),
      "data-markdown-download": "",
    },
  ],
  [
    {
      "label": "Guardar esta como modelo…",
      "icon": "i-tabler-bookmark-plus",
      "disabled": !slide.value,
      "onSelect": () => openSave("model"),
      "data-markdown-save-model": "",
    },
    {
      "label": "Guardar todo como plantilla…",
      "icon": "i-tabler-device-floppy",
      "disabled": !slide.value,
      "onSelect": () => openSave("template"),
      "data-markdown-save-template": "",
    },
  ],
  [
    {
      "label": "Cómo se escribe",
      "icon": "i-tabler-help-circle",
      "onSelect": () => (guideOpen.value = true),
      "data-markdown-guide-open": "",
    },
    ...(mouse.value
      ? [
          {
            label: "Atajos de teclado",
            icon: "i-tabler-keyboard",
            kbds: kbdsOf(DECK_KEYS.help),
            onSelect: () => (keysOpen.value = true),
          },
        ]
      : []),
  ],
]);

const { bind } = useKeyShortcuts({
  // Only with this editor on top: not under a dialog of its own.
  blocked: () => {
    const dialogs = [
      ...document.querySelectorAll("[role=dialog][data-state=open]"),
    ];
    return !!dialogs.length && dialogs.at(-1) !== root.value?.closest("[role=dialog]");
  },
  menu: optionsOpen,
  undoToast: false,
});
bind([DECK_KEYS.options], () => (optionsOpen.value = true), { inMenu: false });
bind([DECK_KEYS.help], () => (keysOpen.value = true));
bind([DECK_KEYS.allSlides], () => (allOpen.value = rail.value.length > 0));
bind([DECK_KEYS.rehearse], rehearse);
bind([DECK_KEYS.add], () => (modelsOpen.value = true));
bind([DECK_KEYS.undo], undo, { inMenu: false });
bind([DECK_KEYS.redo, "ctrl+y"], redo, { inMenu: false });
bind([DECK_KEYS.duplicate], () => duplicateSlide(), { inMenu: false });
bind([DECK_KEYS.remove], () => {
  // In the panel, a key that slips takes nothing away.
  if (document.activeElement?.closest("[data-markdown-side]"))
    return;
  if (current.value && current.value.kind !== "background")
    removeCurrent();
  else
    removeSlide();
}, { inMenu: false });
const ARROWS_TAKEN = "[role=radiogroup], [role=tablist], [role=slider], [role=separator], [role=combobox], [role=listbox]";
function arrows(keys: string[], run: () => void) {
  bind(keys, () => {
    if (!document.activeElement?.closest(ARROWS_TAKEN))
      run();
  }, { inMenu: false });
}
arrows(["ArrowLeft", "ArrowUp"], () => step(-1));
arrows(["ArrowRight", "ArrowDown"], () => step(1));
arrows(["alt+ArrowLeft", "alt+ArrowUp"], () => moveSlide(-1));
arrows(["alt+ArrowRight", "alt+ArrowDown"], () => moveSlide(1));
const KEY_GROUPS = [
  {
    title: "Diapositivas",
    items: [
      {
        keys: ["↑", "↓"],
        label: "Ir a la anterior / siguiente",
      },
      {
        keys: ["Alt", "↑", "↓"],
        label: "Mover la elegida",
      },
      {
        keys: kbdsOf(DECK_KEYS.add),
        label: "Añadir una diapositiva",
      },
      {
        keys: kbdsOf(DECK_KEYS.duplicate),
        label: "Duplicar la elegida",
      },
      {
        keys: kbdsOf(DECK_KEYS.remove),
        label: "Quitar la elegida",
      },
    ],
  },
  {
    title: "La presentación",
    items: [
      {
        keys: kbdsOf(DECK_KEYS.allSlides),
        label: "Ver todas",
      },
      {
        keys: kbdsOf(DECK_KEYS.rehearse),
        label: "Probar",
      },
      {
        keys: kbdsOf(DECK_KEYS.undo),
        label: "Deshacer",
      },
      {
        keys: kbdsOf(DECK_KEYS.redo),
        label: "Rehacer",
      },
      {
        keys: kbdsOf(DECK_KEYS.options),
        label: "Opciones",
      },
    ],
  },
];

// ------------------------------------------------------------ focus mode
// On a phone, writing: over the keyboard stay the format, «Cita bíblica»
// and «Listo». The editor follows the height the keyboard leaves
// (visualViewport), so what is below stays just over it.
const textFocused = ref(false);
function onTextFocusIn() {
  textFocused.value = true;
}
function onTextFocusOut(e: FocusEvent) {
  if (!textBox.value?.contains(e.relatedTarget as Node | null))
    textFocused.value = false;
}
const focusMode = computed(() => phone.value && sheet.value === "text" && textFocused.value);
const visible = ref<{ top: number; height: number } | null>(null);
function measureVisible() {
  const vv = window.visualViewport;
  visible.value = vv
    ? { top: vv.offsetTop, height: vv.height }
    : null;
}
watch(focusMode, (on) => {
  if (on)
    measureVisible();
  nextTick(measureBand);
});
useEventListener(() => focusMode.value
  ? window.visualViewport
  : null, "resize", measureVisible);
useEventListener(() => focusMode.value
  ? window.visualViewport
  : null, "scroll", measureVisible);
const rootStyle = computed(() => focusMode.value && visible.value
  ? { top: `${visible.value.top}px`, height: `${visible.value.height}px` }
  : undefined);
function doneWriting() {
  area.value?.blur();
  verse.value = null;
  textFocused.value = false;
}
</script>

<template>
  <div
    ref="root"
    class="me"
    :class="{ 'me-focus': focusMode }"
    :style="rootStyle"
    data-markdown-editor
    @keydown.esc="onEscape"
  >
    <header class="me-top">
      <UButton
        class="me-back"
        color="neutral"
        variant="ghost"
        size="lg"
        square
        icon="i-tabler-arrow-left"
        aria-label="Cerrar"
        title="Volver al culto"
        data-markdown-close
        @click="emit('close')"
      />
      <UButton
        class="me-only-phone font-bold"
        variant="ghost"
        size="lg"
        label="Listo"
        data-markdown-ready="phone"
        @click="emit('close')"
      />
      <span class="me-name">
        <b>{{ title || "Presentación" }}</b>
        <span data-markdown-count="rail">{{ counts }}<template v-if="saved && deck.slides.length"> · Guardado</template></span>
      </span>
      <UButton
        color="neutral"
        variant="ghost"
        size="lg"
        square
        icon="i-tabler-arrow-back-up"
        aria-label="Deshacer"
        :title="`Deshacer (${kbdText(DECK_KEYS.undo)})`"
        :disabled="!past.length"
        data-markdown-history="undo"
        @click="undo"
      />
      <UButton
        class="me-only-wide"
        color="neutral"
        variant="ghost"
        size="lg"
        square
        icon="i-tabler-arrow-forward-up"
        aria-label="Rehacer"
        :title="`Rehacer (${kbdText(DECK_KEYS.redo)})`"
        :disabled="!future.length"
        data-markdown-history="redo"
        @click="redo"
      />
      <UButton
        class="me-only-phone"
        color="neutral"
        variant="ghost"
        size="lg"
        square
        icon="i-tabler-layout-grid"
        aria-label="Ver todas las diapositivas"
        :disabled="!rail.length"
        data-markdown-all-open="phone"
        @click="allOpen = true"
      />
      <UButton
        class="me-only-wide"
        color="neutral"
        variant="outline"
        size="lg"
        icon="i-tabler-player-play"
        :disabled="!entry.screens.length"
        :title="`Verla como saldrá en la pantalla, solo aquí (${kbdText(DECK_KEYS.rehearse)})`"
        data-markdown-rehearse
        @click="rehearse"
      >
        Probar <CultoKeys :combo="DECK_KEYS.rehearse" />
      </UButton>
      <UDropdownMenu
        v-model:open="optionsOpen"
        :items="options"
        :content="{ align: 'end' }"
        :ui="{ itemTrailingKbds: 'kbd-hint' }"
      >
        <UButton
          color="neutral"
          :variant="phone ? 'ghost' : 'outline'"
          size="lg"
          icon="i-tabler-dots"
          aria-label="Opciones de la presentación"
          :square="phone"
          data-markdown-add-menu
        >
          <template v-if="!phone">
            Opciones <CultoKeys :combo="DECK_KEYS.options" />
          </template>
        </UButton>
      </UDropdownMenu>
      <UButton
        class="me-not-phone"
        size="lg"
        icon="i-tabler-check"
        label="Listo"
        data-markdown-ready
        @click="emit('close')"
      />
    </header>

    <div
      class="me-grid"
      :data-sheet="sheet ?? undefined"
      :data-empty="slide ? undefined : ''"
      :style="gridStyle"
    >
      <section class="me-card me-rail-col" aria-labelledby="me-h-rail">
        <header class="me-head">
          <h2 id="me-h-rail">
            Diapositivas
          </h2>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-tabler-layout-grid"
            :disabled="!rail.length"
            :title="`Ver todas las diapositivas (${kbdText(DECK_KEYS.allSlides)})`"
            data-markdown-all-open
            @click="allOpen = true"
          >
            Ver todas
          </UButton>
        </header>
        <nav v-scroll-fade class="me-rail" aria-labelledby="me-h-rail">
          <VueDraggable
            v-model="dragged"
            tag="ol"
            class="me-list"
            v-bind="DECK_DRAG"
            @end="onDragEnd"
          >
            <li
              v-for="item in dragged"
              :key="item.index"
              class="me-item"
              :class="{ 'me-on': item.index === slideIndex }"
              @contextmenu="quietHold"
            >
              <span v-if="item.atril" class="me-group-tag" :data-markdown-group="item.atril">{{ item.atril }}</span>
              <button
                type="button"
                class="me-pair"
                :aria-current="item.index === slideIndex ? 'true' : undefined"
                :aria-label="`Diapositiva ${item.n}: ${item.title}`"
                :data-markdown-rail-slide="item.index"
                @click="chooseSlide(item.index)"
              >
                <b class="me-n">{{ item.n }}</b>
                <span class="me-thumb">
                  <CultoScreen v-if="item.screen" :screen="item.screen" />
                  <span v-else class="me-thumb-none">{{ item.hidden ? 'No se proyecta' : 'Preparando…' }}</span>
                  <span
                    v-if="item.letters"
                    class="me-tag me-tag--letters"
                    title="Letras propias"
                    aria-hidden="true"
                  >Aa</span>
                  <span v-if="item.pages > 1" class="me-tag" title="Su texto no cabe en una: al proyectar sigue en otra">Sigue en {{ item.pages }}</span>
                  <span v-else-if="item.clicks" class="me-tag">{{ item.clicks }} {{ item.clicks === 1 ? 'clic' : 'clics' }}</span>
                  <span
                    v-if="item.toChange"
                    class="me-tag me-tag--todo"
                    :title="`${item.toChange} ${item.toChange === 1 ? 'texto' : 'textos'} por cambiar`"
                    data-markdown-rail-todo
                  >Por cambiar</span>
                </span>
              </button>
              <span class="deck-acts deck-act">
                <button
                  type="button"
                  :aria-label="`Duplicar la diapositiva ${item.n}`"
                  :title="`Duplicar (${kbdText(DECK_KEYS.duplicate)})`"
                  data-markdown-duplicate
                  @click="duplicateSlide(item.index)"
                ><UIcon name="i-tabler-copy" class="size-4.5" /></button>
                <button
                  type="button"
                  :aria-label="`Quitar la diapositiva ${item.n}`"
                  :title="`Quitar (${kbdText(DECK_KEYS.remove)})`"
                  data-markdown-remove
                  @click="removeSlide(item.index)"
                ><UIcon name="i-tabler-trash" class="size-4.5" /></button>
              </span>
            </li>
          </VueDraggable>
          <p v-if="!rail.length" class="me-note">
            Aquí aparecerá cada diapositiva.
          </p>
          <button
            v-else
            type="button"
            class="me-rail-new"
            data-markdown-rail-new
            @click="modelsOpen = true"
          >
            <UIcon name="i-tabler-plus" class="size-5" />
            <span>Nueva diapositiva</span>
          </button>
        </nav>
      </section>

      <CultoResizeHandle
        v-if="wide"
        v-model="railWidth"
        label="Ancho de la lista de diapositivas"
        :min="RAIL.min"
        :max="RAIL.max"
        :initial="RAIL.initial"
      />

      <main ref="viewBox" class="me-view" aria-label="La diapositiva elegida">
        <template v-if="slide">
          <div class="me-nav" data-markdown-nav>
            <UButton
              color="neutral"
              variant="ghost"
              square
              icon="i-tabler-chevron-left"
              aria-label="Diapositiva anterior"
              :disabled="at <= 0"
              data-markdown-prev
              @click="step(-1)"
            />
            <b class="tabular-nums" aria-live="polite" data-markdown-at>{{ Math.max(1, at + 1) }} de {{ deck.slides.length }}</b>
            <UButton
              color="neutral"
              variant="ghost"
              square
              icon="i-tabler-chevron-right"
              aria-label="Diapositiva siguiente"
              :disabled="at >= deck.slides.length - 1"
              data-markdown-next
              @click="step(1)"
            />
            <span class="me-nav-name">{{ slideName(slide.index) }}</span>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-copy"
              aria-label="Duplicar esta diapositiva"
              :title="`Duplicar (${kbdText(DECK_KEYS.duplicate)})`"
              square
              data-markdown-duplicate-this
              @click="duplicateSlide()"
            />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-trash"
              class="hover:text-error"
              aria-label="Quitar esta diapositiva"
              :title="`Quitar (${kbdText(DECK_KEYS.remove)})`"
              square
              data-markdown-remove-this
              @click="removeSlide()"
            />
          </div>
          <div class="me-stage-box">
            <div
              v-if="stageScreen"
              class="me-stage"
              data-markdown-preview
              @pointerdown="onStageDown"
              @pointerup="onStageUp"
              @pointercancel="swipe = null"
              @click.capture="onStageClick"
              @click="onPick"
            >
              <CultoScreen :screen="stageScreen.screen" />
            </div>
            <div v-else class="me-stage me-stage-none">
              {{ isHidden(slide.meta) ? 'Esta diapositiva no se proyecta: está marcada «No proyectar».' : entry.status === 'error' ? entry.error : 'Preparando la vista…' }}
            </div>
          </div>
          <p v-if="stagePages.length > 1" class="me-note me-spill" data-markdown-spill>
            Su texto no cabe en una: al proyectar sigue en {{ stagePages.length }}.
            <button
              v-for="(p, i) in stagePages"
              :key="i"
              type="button"
              :aria-label="`Ver la parte ${i + 1}`"
              :aria-pressed="i === stagePage"
              @click="stagePage = i"
            >
              {{ i + 1 }}
            </button>
          </p>
          <p v-if="phone && !sheet" class="me-note me-tip">
            Toca un texto o una imagen para cambiarlo.
          </p>
          <CultoMarkdownDesigns
            v-if="!phone"
            v-model="text"
            class="me-designs"
            :index="slide.index"
            :background="shownBackground"
          />
        </template>
        <div v-else class="me-empty">
          <h2>Empieza tu presentación</h2>
          <p class="me-note">
            Con una plantilla ya diseñada, desde una diapositiva suelta, o escribiéndola en el texto.
          </p>
          <div class="me-empty-actions">
            <UButton
              size="lg"
              icon="i-tabler-template"
              label="Empezar con una plantilla"
              data-markdown-template
              @click="wizardOpen = true"
            />
            <UButton
              size="lg"
              color="neutral"
              variant="outline"
              icon="i-tabler-plus"
              label="Nueva diapositiva"
              @click="modelsOpen = true"
            />
            <UButton
              size="lg"
              color="neutral"
              variant="ghost"
              icon="i-tabler-file-upload"
              label="Abrir .md, .html o .zip"
              @click="fileInput?.click()"
            />
          </div>
        </div>
        <div
          v-if="!phone"
          class="me-add"
          role="group"
          aria-label="Añadir una diapositiva"
        >
          <span class="me-add-title" aria-hidden="true"><UIcon name="i-tabler-plus" class="size-4.5" />Añadir</span>
          <button
            v-for="a in ADD"
            :key="a.id"
            type="button"
            class="me-add-btn"
            :title="`Añadir después de esta: ${a.label}`"
            :data-markdown-add="a.id"
            @click="add(a.id)"
          >
            <CultoAddIcon :icon="a.icon" :tint="a.tint" size="md" />{{ a.label }}
          </button>
          <button
            type="button"
            class="me-add-btn"
            :title="`Todos los modelos (${kbdText(DECK_KEYS.add)})`"
            data-markdown-new
            @click="modelsOpen = true"
          >
            <CultoAddIcon icon="i-tabler-dots" size="md" />Más
          </button>
        </div>
      </main>

      <CultoResizeHandle
        v-if="wide"
        v-model="sideWidth"
        label="Ancho del panel"
        reverse
        :min="SIDE.min"
        :max="SIDE.max"
        :initial="SIDE.initial"
      />

      <aside
        v-show="sideShown"
        class="me-card me-side"
        :class="{ 'me-side--pinned': pinned }"
        :style="sideStyle"
        aria-label="Cambiar"
        data-markdown-side
        data-markdown-settings-panel
      >
        <header class="me-tabs-row">
          <div
            v-if="!phone || sheet !== 'text'"
            class="me-tabs"
            role="tablist"
            aria-label="Qué cambiar"
            @keydown="onTabKey"
          >
            <button
              v-for="t in tabs"
              :key="t.id"
              type="button"
              role="tab"
              :aria-selected="tabNow === t.id"
              :tabindex="tabNow === t.id ? 0 : -1"
              :disabled="!slide && t.id !== 'text'"
              :data-markdown-tab="t.id"
              @click="chooseTab(t.id)"
            >
              {{ t.label }}
            </button>
          </div>
          <h2 v-else class="me-sheet-title">
            Texto
          </h2>
          <UButton
            class="me-only-phone"
            color="neutral"
            variant="ghost"
            size="lg"
            square
            icon="i-tabler-x"
            aria-label="Cerrar el panel"
            data-markdown-sheet-close
            @click="sheet = null"
          />
        </header>

        <div
          v-if="slide && tabNow !== 'text'"
          :key="tabNow"
          v-scroll-fade
          class="me-panel"
          role="tabpanel"
          data-markdown-panel
        >
          <template v-if="tabNow === 'slide'">
            <button
              v-if="toChange && !current"
              type="button"
              class="me-todo"
              data-markdown-next-todo
              @click="nextPlaceholder()"
            >
              <UIcon name="i-tabler-pencil-exclamation" class="size-5 shrink-0" />
              <span><b>{{ toChange }}</b> {{ toChange === 1 ? "texto" : "textos" }} por cambiar</span>
              <span class="me-todo-go">Siguiente <UIcon name="i-tabler-arrow-right" class="size-4" /></span>
            </button>
            <CultoMarkdownElement
              v-model:selected="selectedElement"
              :model-value="text"
              :slide="slide"
              :inherited="shownBackground"
              @update:model-value="onElementText"
            />
            <CultoMarkdownLetters
              v-if="currentLine"
              v-model:line="letterLine"
              :head="deck.head"
              :meta="slide.meta"
              :first="at === 0"
              :present="letterLines"
              fixed
              @set="setLetters"
            />
            <template v-if="!current">
              <section aria-labelledby="me-h-more" class="me-more">
                <h3 id="me-h-more">
                  Añadir a esta diapositiva
                </h3>
                <div>
                  <UButton
                    v-for="e in elementMenu"
                    :key="e.id"
                    color="neutral"
                    variant="outline"
                    :icon="e.icon"
                    :label="e.label"
                    :data-markdown-add-element="e.id"
                    :data-markdown-add-image="e.id === 'image' ? '' : undefined"
                    @click="e.run()"
                  />
                </div>
              </section>
              <CultoMarkdownSlide v-model="text" :index="slide.index" />
            </template>
          </template>
          <CultoMarkdownDeck
            v-else
            v-model:line="letterLine"
            v-model:background="background"
            v-model:transition="transition"
            v-model:scale="scale"
            :inherited="inherited"
            :inherited-note="inheritedNote"
            :deck="deck"
            :present="letterLines"
            @letters="(key, value) => setLetters(key, value, true)"
            @background-for-all="backgroundForAll"
          />
        </div>

        <div
          v-show="textShown"
          ref="textBox"
          class="me-text"
          @focusin="onTextFocusIn"
          @focusout="onTextFocusOut"
        >
          <!-- Writing on a phone: where one is, with its arrows. -->
          <div v-if="focusMode && deck.slides.length" class="me-capsule" data-markdown-capsule>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-chevron-left"
              size="lg"
              aria-label="Diapositiva anterior"
              :disabled="at <= 0"
              @pointerdown.prevent
              @click="step(-1, true)"
            />
            <span>{{ Math.max(1, at + 1) }} de {{ deck.slides.length }}<template v-if="slide"> · {{ slideName(slide.index) }}</template></span>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-chevron-right"
              size="lg"
              aria-label="Diapositiva siguiente"
              :disabled="at >= deck.slides.length - 1"
              @pointerdown.prevent
              @click="step(1, true)"
            />
          </div>
          <div v-if="!focusMode" class="me-text-head">
            <UButton
              color="neutral"
              :variant="verse === 'cursor' ? 'soft' : 'outline'"
              icon="i-tabler-book"
              label="Cita bíblica"
              :aria-expanded="verse === 'cursor'"
              data-markdown-verse-open
              @mousedown.prevent
              @click="toggleVerse"
            />
            <UButton
              v-if="canPin && slide"
              class="ms-auto"
              color="neutral"
              :variant="pinned ? 'soft' : 'ghost'"
              square
              :icon="pinned ? 'i-tabler-pinned-off' : 'i-tabler-pin'"
              :aria-label="pinned ? 'Dejar de fijar el texto' : 'Fijar el texto al lado del panel'"
              :title="pinned ? 'Dejar de fijar el texto' : 'Fijar el texto al lado del panel'"
              :aria-pressed="pinned"
              data-markdown-pin
              @click="togglePin"
            />
          </div>
          <CultoMarkdownVerse v-if="verse === 'cursor'" @insert="insertVerse" @close="closeVerse" />
          <CultoMarkdownToolbar v-if="!phone" :target="area" @history="kind => kind === 'undo' ? undo() : redo()" />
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
              aria-label="Texto de las diapositivas, en Markdown"
              placeholder="Escribe aquí. Cada «---» solo en una línea empieza otra diapositiva."
              data-markdown-text
              @click="followCursor"
              @keyup="followCursor"
              @focus="followCursor"
              @keydown="onTextKey"
              @scroll="scrollTop = ($event.target as HTMLTextAreaElement).scrollTop"
            />
          </div>
          <!-- Writing on a phone: over the keyboard, just what is needed. -->
          <CultoMarkdownToolbar
            v-if="focusMode"
            docked
            :target="area"
            @history="kind => kind === 'undo' ? undo() : redo()"
          />
          <div v-if="focusMode" class="me-accessory" data-markdown-accessory>
            <UButton
              color="neutral"
              :variant="verse === 'cursor' ? 'soft' : 'outline'"
              icon="i-tabler-book"
              size="lg"
              label="Cita bíblica"
              :aria-expanded="verse === 'cursor'"
              @pointerdown.prevent
              @click="toggleVerse"
            />
            <UButton
              class="ms-auto"
              size="lg"
              label="Listo"
              data-markdown-done
              @pointerdown.prevent
              @click="doneWriting"
            />
          </div>
        </div>
      </aside>

      <!-- On a phone: what can be added and the designs, under the slide. -->
      <section
        v-if="phone && (sheet === 'add' || (sheet === 'design' && slide))"
        class="me-card me-sheet"
        :aria-label="sheet === 'add' ? 'Añadir una diapositiva' : 'Diseño'"
        :data-markdown-sheet="sheet"
      >
        <header class="me-tabs-row">
          <h2 class="me-sheet-title">
            {{ sheet === "add" ? "Añadir una diapositiva" : "Diseño" }}
          </h2>
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            square
            icon="i-tabler-x"
            aria-label="Cerrar el panel"
            data-markdown-sheet-close
            @click="sheet = null"
          />
        </header>
        <div v-scroll-fade class="me-panel">
          <div v-if="sheet === 'add'" class="me-add-grid">
            <button
              v-for="a in ADD"
              :key="a.id"
              type="button"
              class="me-add-btn"
              :data-markdown-add="a.id"
              @click="add(a.id)"
            >
              <CultoAddIcon :icon="a.icon" :tint="a.tint" />{{ a.label }}
            </button>
            <button
              type="button"
              class="me-add-btn"
              data-markdown-new
              @click="modelsOpen = true"
            >
              <CultoAddIcon icon="i-tabler-dots" />Más modelos
            </button>
          </div>
          <CultoMarkdownDesigns
            v-else-if="slide"
            v-model="text"
            :index="slide.index"
            :background="shownBackground"
            rows
          />
        </div>
      </section>
    </div>

    <nav v-if="phone" class="me-bottom" aria-label="Qué hacer">
      <button
        v-for="b in BOTTOM"
        :key="b.id"
        type="button"
        :aria-pressed="sheet === b.id"
        :disabled="!slide && (b.id === 'design' || b.id === 'style')"
        :data-markdown-bottom="b.id"
        @click="toggleSheet(b.id)"
      >
        <UIcon :name="b.icon" class="size-6" />
        {{ b.label }}
      </button>
    </nav>

    <input
      ref="fileInput"
      type="file"
      accept=".md,.markdown,text/markdown,text/plain,.html,.htm,text/html,.zip,application/zip,image/*"
      multiple
      class="hidden"
      data-markdown-file
      @change="onFile"
    >

    <!-- Over «Ver todas» too, where slides are also moved and taken out. -->
    <Teleport to="body" :disabled="!allOpen">
      <p
        v-if="note"
        class="me-toast"
        role="status"
        data-markdown-status
      >
        <span>{{ note }}</span>
        <button
          v-if="noteUndo"
          type="button"
          data-markdown-undo
          @click="undo"
        >
          Deshacer
        </button>
      </p>
    </Teleport>

    <CultoMarkdownAll
      v-model:open="allOpen"
      :items="rail"
      :chosen="slideIndex"
      @choose="index => { goToSlide(index); allOpen = false; }"
      @order="reorder"
      @duplicate="duplicateSlide"
      @remove="removeSlide"
      @undo="undo"
    />
    <CultoMarkdownRehearsal v-model:open="rehearsing" :entry="entry" :from="slideIndex" />
    <AppShortcutsHelp v-model:open="keysOpen" :groups="KEY_GROUPS" />
    <UModal
      v-model:open="verseDialog"
      :title="verse === 'new' ? 'Añadir una cita bíblica' : 'Cita bíblica en esta diapositiva'"
    >
      <template #body>
        <CultoMarkdownVerse class="me-verse-in" @insert="insertVerse" @close="verse = null" />
      </template>
    </UModal>
    <CultoSlideTemplateWizard v-model:open="wizardOpen" @use="onWizard" />
    <CultoSlideModelPicker
      v-model:open="modelsOpen"
      :markdown="text"
      :background="shownBackground"
      @pick="onModel"
      @blank="blankSlide"
    />
    <UModal
      :open="!!saveOpen"
      :title="saveOpen === 'model' ? 'Guardar como modelo' : 'Guardar como plantilla'"
      @update:open="v => { if (!v) saveOpen = null }"
    >
      <template #body>
        <AppDialogAbout>
          {{ saveOpen === 'model' ? 'Esta diapositiva queda en «Nueva diapositiva», en «Mis modelos», con su diseño y su texto, para cualquier presentación.' : 'Toda la presentación, con su fondo y sus letras, queda en «Presentación», «Ver todas», en «Mías», para empezar otras desde ella.' }}
        </AppDialogAbout>
        <form class="flex flex-col gap-4" data-markdown-save @submit.prevent="save">
          <UFormField label="Nombre">
            <UInput
              v-model="saveName"
              class="w-full"
              autofocus
              data-markdown-save-name
            />
          </UFormField>
          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              label="Cancelar"
              @click="saveOpen = null"
            />
            <UButton type="submit" icon="i-tabler-check" label="Guardar" />
          </div>
        </form>
      </template>
    </UModal>
    <UModal v-model:open="pictureOpen" title="Imagen en esta diapositiva">
      <template #body>
        <AppDialogAbout>
          Va al final del texto de la diapositiva elegida.
        </AppDialogAbout>
        <CultoPicturePicker multiple @pick="onPicture" />
      </template>
    </UModal>
    <USlideover
      v-model:open="guideOpen"
      side="right"
      title="Cómo se escribe"
      :ui="{ content: 'max-w-3xl' }"
    >
      <template #body>
        <AppDialogAbout>
          Las diapositivas en Markdown, paso a paso.
        </AppDialogAbout>
        <CultoMarkdownGuide />
      </template>
    </USlideover>
  </div>
</template>

<style>
.me {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  height: 100%;
  flex-direction: column;
  background: var(--ui-bg-muted);
}
/* Its own headings, never the slides': those are the projector's. */
.me-head h2,
.me-empty h2,
.me-sheet-title,
.me-more h3 {
  color: var(--ui-text-highlighted);
}
/* ------------------------------------------------------------ the header */
.me-top {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 64px;
  padding: calc(8px + env(safe-area-inset-top, 0px)) 14px 8px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.me-name {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.25;
}
.me-name b {
  overflow: hidden;
  color: var(--ui-text-highlighted);
  font-size: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.me-name span {
  overflow: hidden;
  color: var(--ui-text-muted);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.me .me-only-phone {
  display: none;
}
/* ------------------------------------------------------------ the table */
.me-grid {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr);
  padding: 12px;
}
.me-card {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-radius: var(--radius-panel, 16px);
  background: var(--ui-bg);
  box-shadow: var(--shadow-card, 0 0 0 1px var(--ui-border));
}
.me-rail-col {
  display: flex;
  flex-direction: column;
}
.me-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 52px;
  padding: 6px 8px 6px 14px;
  border-bottom: 1px solid var(--ui-border);
}
.me-head h2 {
  overflow: hidden;
  font-size: 14px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.me-rail {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
}
.me-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.me-item {
  position: relative;
  border-radius: 12px;
}
.me-item:hover {
  background: var(--ui-bg-elevated);
}
.me-item.me-on {
  background: color-mix(in oklab, var(--ui-primary) 12%, transparent);
}
.me-pair {
  display: grid;
  width: 100%;
  grid-template-columns: 22px minmax(0, 1fr);
  padding: 6px;
  border-radius: inherit;
  cursor: pointer;
  text-align: start;
}
.me-pair:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}
.me-n {
  padding-top: 2px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.me-on .me-n {
  color: var(--ui-primary);
}
.me-thumb {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 8px;
  box-shadow: 0 0 0 1px var(--ui-border);
  pointer-events: none;
}
.me-on .me-thumb {
  box-shadow: 0 0 0 3px var(--ui-primary);
}
.me-thumb-none {
  display: grid;
  height: 100%;
  place-items: center;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  font-size: 12px;
}
/* A part of the talk (`atril: División 1`): its name over its first slide. */
.me-group-tag {
  display: block;
  overflow: hidden;
  padding: 10px 6px 2px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.me-tag {
  position: absolute;
  bottom: 5px;
  left: 5px;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgb(0 0 0 / 0.75);
  color: #fff;
  font-size: 11px;
  font-weight: 650;
}
.me-tag--letters {
  top: 5px;
  bottom: auto;
}
.me-tag--todo {
  right: 5px;
  left: auto;
  background: #ffb676;
  color: #441907;
}
/* Duplicating and taking out, on the slide itself: with the mouse on it, or
   on the chosen one. */
.deck-acts {
  position: absolute;
  top: 11px;
  right: 11px;
  z-index: 1;
  display: flex;
  gap: 4px;
  opacity: 0;
}
.me-group-tag ~ .deck-acts {
  top: 41px;
}
.deck-card .deck-acts {
  top: 6px;
  right: 6px;
}
:is(.me-item, .deck-card):is(:hover, :focus-within) .deck-acts,
.me-on .deck-acts {
  opacity: 1;
}
@media (hover: none) {
  .deck-card .deck-acts {
    opacity: 1;
  }
}
.deck-acts button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 8px;
  background: rgb(0 0 0 / 0.75);
  color: #fff;
  cursor: pointer;
}
@media (pointer: coarse) {
  .deck-acts button {
    width: 40px;
    height: 40px;
  }
}
.deck-acts button:hover {
  background: #000;
}
.deck-acts button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.me-rail-new {
  display: flex;
  width: calc(100% - 34px);
  aspect-ratio: 16 / 9;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 8px 6px 4px 28px;
  border: 2px dashed var(--ui-border-accented);
  border-radius: 8px;
  color: var(--ui-text-muted);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
}
.me-rail-new:hover,
.me-rail-new:focus-visible {
  border-color: var(--ui-primary);
  color: var(--ui-primary);
}
/* ------------------------------------------------------------ the slide */
.me-view {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 10px;
  padding-inline: 4px;
  container-type: inline-size;
}
.me-nav {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  color: var(--ui-text-highlighted);
  font-size: 15px;
}
.me-nav b {
  white-space: nowrap;
}
.me-nav-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  padding-inline: 8px;
  color: var(--ui-text-muted);
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* As large as fits, whichever way the room is. */
.me-stage-box {
  display: grid;
  flex: 1;
  min-height: 0;
  place-items: center;
  container-type: size;
}
.me-stage {
  position: relative;
  width: min(100cqw, 100cqh * 16 / 9);
  overflow: hidden;
  border-radius: 14px;
  box-shadow: 0 0 0 1px var(--ui-border);
  touch-action: pan-y;
}
.me-stage-none {
  display: grid;
  aspect-ratio: 16 / 9;
  place-items: center;
  padding: 16px;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  font-size: 14px;
  text-align: center;
}
/* The view's elements: each one can be touched; the chosen one, outlined. */
.me-stage
  :is(
    .page-eyebrow,
    .page-title,
    .page-reference,
    .page-body,
    .page-body li,
    .page-body p,
    .page-body img,
    .page-body h1,
    .page-body h2,
    .page-body h3,
    .page-body blockquote
  ) {
  cursor: pointer;
}
.me-stage
  :is(
    .page-eyebrow,
    .page-title,
    .page-reference,
    .page-body li,
    .page-body p,
    .page-body img,
    .page-body h1,
    .page-body h2,
    .page-body h3,
    .page-body blockquote
  ) {
  border-radius: 4px;
}
.me-stage
  :is(
    .page-eyebrow,
    .page-title,
    .page-reference,
    .page-body li,
    .page-body > * > p,
    .page-body img,
    .page-body h1,
    .page-body h2,
    .page-body h3,
    .page-body .md-diagram
  ):hover {
  /* In the projector's pixels: the view draws it smaller. */
  outline: 5px dashed color-mix(in oklab, var(--ui-primary) 75%, transparent);
  outline-offset: 10px;
}
.me-stage .me-sel.me-sel,
.me-stage .me-sel.me-sel:hover {
  outline: 8px solid var(--ui-primary);
  outline-offset: 10px;
}
/* The background: the whole view, outlined inside (in the screen's pixels). */
.me-stage .projection-frame.me-sel.me-sel {
  outline: none;
}
.me-stage .projection-frame.me-sel::after {
  position: absolute;
  z-index: 2;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 3px var(--ui-primary);
  content: "";
  pointer-events: none;
}
/* A picture's column clips what goes out of it: its outline, inside. */
.me-stage img:hover,
.me-stage img.me-sel.me-sel {
  outline-offset: -8px;
}
/* In the editor, the texts to change dashed in the view (never in the projector). */
.me .md-ph {
  border-radius: 3px;
  outline: 2px dashed color-mix(in oklab, var(--ui-warning) 85%, transparent);
  outline-offset: 2px;
}
.me-note {
  color: var(--ui-text-muted);
  font-size: 14px;
}
.me-tip {
  text-align: center;
}
.me-spill {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.me-spill button {
  min-width: 32px;
  min-height: 32px;
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  cursor: pointer;
}
.me-spill button[aria-pressed="true"] {
  background: var(--ui-primary);
  color: var(--ui-bg);
}
.me-designs {
  flex: none;
}
.me-empty {
  display: grid;
  flex: 1;
  place-content: center;
  justify-items: center;
  gap: 12px;
  text-align: center;
}
.me-empty h2 {
  font-size: 22px;
  font-weight: 700;
}
.me-empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
/* What can be added, at the foot, as in the service. */
.me-add {
  display: flex;
  flex: none;
  align-self: center;
  align-items: center;
  padding: 6px 10px;
  border-radius: var(--radius-panel, 16px);
  background: var(--ui-bg);
  box-shadow:
    var(--shadow-float),
    0 0 0 1px var(--ui-border);
}
.me-add-title {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-inline: 6px 10px;
  color: var(--ui-primary);
  font-size: 14px;
  font-weight: 700;
}
.me-add-btn {
  display: flex;
  min-width: 4.75rem;
  min-height: 4.25rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 12px;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.me-add-btn:hover {
  background: var(--ui-bg-elevated);
}
.me-add-btn:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}
@container (max-width: 42rem) {
  .me-add-title {
    display: none;
  }
}
@container (max-width: 36rem) {
  .me-add {
    padding-inline: 4px;
  }
  .me-add-btn {
    min-width: 3.9rem;
    font-size: 12px;
  }
}
/* ------------------------------------------------------------ the panel */
.me-side {
  display: grid;
  grid-template: "tabs" auto "body" minmax(0, 1fr) / minmax(0, 1fr);
}
.me-side--pinned {
  grid-template-areas: "text tabs" "text body";
}
.me-tabs-row {
  display: flex;
  grid-area: tabs;
  align-items: center;
  border-bottom: 1px solid var(--ui-border);
}
.me-tabs {
  display: flex;
  flex: 1;
  padding-inline: 8px;
}
.me-tabs button {
  position: relative;
  flex: 1;
  min-height: 51px;
  color: var(--ui-text-muted);
  cursor: pointer;
  font-size: 14px;
  font-weight: 650;
}
.me-tabs button:hover {
  color: var(--ui-text-highlighted);
}
.me-tabs button:disabled {
  cursor: default;
  opacity: 0.45;
}
.me-tabs button[aria-selected="true"] {
  color: var(--ui-primary);
  box-shadow: inset 0 -3px var(--ui-primary);
}
.me-tabs button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -3px;
}
.me-panel {
  display: flex;
  grid-area: body;
  min-height: 0;
  flex-direction: column;
  gap: 18px;
  overflow-y: auto;
  padding: 14px;
}
.me-panel > * {
  flex: none;
}
.me-panel .ml {
  padding: 0;
  border: 0;
}
.me-more {
  display: grid;
  gap: 8px;
}
.me-more h3 {
  font-size: 14px;
  font-weight: 650;
}
.me-more > div {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.me-todo {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-radius: 12px;
  background: color-mix(in oklab, var(--ui-warning) 16%, transparent);
  color: var(--ui-text-highlighted);
  cursor: pointer;
  font-size: 14px;
}
.me-todo:hover {
  background: color-mix(in oklab, var(--ui-warning) 26%, transparent);
}
.me-todo:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.me-todo-go {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-inline-start: auto;
  font-weight: 700;
}
/* Used by «Letras» and «Cita bíblica» too. */
.me-seg {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-bg-elevated);
}
.me-seg button {
  display: grid;
  min-height: 38px;
  flex: 1 1 auto;
  place-items: center;
  padding: 0 12px;
  border-radius: 9px;
  color: var(--ui-text-muted);
  cursor: pointer;
  font-size: 14px;
  text-align: center;
}
.me-seg button:hover {
  color: var(--ui-text-highlighted);
}
.me-seg button:is([aria-checked="true"], [aria-selected="true"]) {
  background: var(--ui-text-highlighted);
  color: var(--ui-bg);
  font-weight: 650;
}
.me-seg button:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
/* ------------------------------------------------------------ the text */
.me-text {
  position: relative;
  display: flex;
  grid-area: body;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}
.me-side--pinned .me-text {
  grid-area: text;
  border-inline-end: 1px solid var(--ui-border);
}
.me-text-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
}
.me-area {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.me-band {
  position: absolute;
  border-radius: 8px;
  background: color-mix(in srgb, var(--ui-primary) 10%, transparent);
  border-inline-start: 3px solid var(--ui-primary);
  inset-inline: 6px;
  pointer-events: none;
  transition:
    top var(--motion-chrome, 200ms) var(--ease-chrome, ease),
    height var(--motion-chrome, 200ms) var(--ease-chrome, ease);
}
.me-text textarea {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 14px 14px;
  border: 0;
  background: transparent;
  color: var(--ui-text-highlighted);
  font:
    14px/1.65 ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
  resize: none;
}
.me-text textarea::placeholder {
  color: var(--ui-text-muted);
}
.me-text textarea:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}
.me-capsule,
.me-accessory {
  display: flex;
  align-items: center;
  gap: 8px;
}
.me-capsule {
  color: var(--ui-text-highlighted);
  font-size: 14px;
  font-weight: 600;
}
.me-capsule span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.me-accessory {
  padding: 6px 10px;
  border-top: 1px solid var(--ui-border);
}
/* The notices, over everything, with «Deshacer» if it can be undone. */
.me-toast {
  position: fixed;
  z-index: 100;
  bottom: calc(112px + env(safe-area-inset-bottom, 0px));
  left: 50%;
  display: flex;
  width: max-content;
  max-width: calc(100vw - 24px);
  min-height: 48px;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 4px 18px;
  border-radius: 24px;
  background: #18181b;
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
  color: #fff;
  font-size: 14px;
  pointer-events: auto;
  translate: -50% 0;
}
.me-toast span {
  flex: 1;
  padding-inline-end: 10px;
}
.me-toast button {
  min-height: 40px;
  padding: 0 12px;
  border-radius: 20px;
  color: #baaef3;
  cursor: pointer;
  font-weight: 700;
}
.me-toast button:focus-visible {
  outline: 2px solid #baaef3;
}
@media (prefers-reduced-motion: reduce) {
  .me-band {
    transition: none;
  }
}
/* A tablet: the slides on the left, the slide over its panel. */
@media (max-width: 999px) {
  .me .me-only-wide {
    display: none;
  }
  .me-grid {
    grid-template: "rail view" auto "rail side" minmax(0, 1fr) / 190px minmax(0, 1fr);
    gap: 12px;
  }
  .me-rail-col {
    grid-area: rail;
  }
  .me-view {
    grid-area: view;
  }
  .me-side {
    grid-area: side;
  }
  .me-stage-box {
    flex: none;
    container-type: inline-size;
  }
  .me-stage {
    width: 100cqw;
  }
  .me-rail-col .me-head h2 {
    display: none;
  }
}
/* On its side, the height is what is missing: the slide gives way. */
@media (max-width: 999px) and (min-width: 641px) and (max-height: 900px) {
  .me-stage {
    width: min(100cqw, 34dvh * 16 / 9);
  }
}
/* A phone: the slide on top; under it all of them, or the sheet that is open. */
@media (max-width: 640px) {
  .me .me-only-phone {
    display: inline-flex;
  }
  .me .me-back,
  .me .me-not-phone {
    display: none;
  }
  .me-top {
    gap: 0;
    min-height: 56px;
    padding-inline: 6px;
  }
  .me-name {
    justify-items: center;
  }
  .me-name b,
  .me-name span {
    max-width: 100%;
  }
  .me-name b {
    font-size: 15px;
  }
  .me-grid {
    grid-template: "view" auto "rest" minmax(0, 1fr) / minmax(0, 1fr);
    gap: 8px;
    padding: 6px 10px 0;
  }
  .me-rail-col,
  .me-side,
  .me-sheet {
    grid-area: rest;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }
  .me-view {
    gap: 6px;
    padding: 0;
  }
  .me-rail-col .me-head,
  .me-grid[data-sheet] .me-rail-col,
  .me-grid[data-empty] .me-rail-col {
    display: none;
  }
  .me-grid[data-empty] {
    grid-template-rows: minmax(0, 1fr) auto;
  }
  .me-grid[data-empty][data-sheet] {
    grid-template-rows: auto minmax(0, 1fr);
  }
  .me-rail {
    padding: 10px;
  }
  .me-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .me-item {
    align-self: end;
  }
  .me-pair {
    grid-template-columns: 18px minmax(0, 1fr);
    padding: 5px;
  }
  /* The chosen one has its buttons over the slide. */
  .me-item .deck-acts {
    display: none;
  }
  .me-rail-new {
    width: 100%;
    min-height: 48px;
    aspect-ratio: auto;
    flex-direction: row;
    margin: 10px 0 4px;
  }
  .me-sheet {
    display: flex;
    flex-direction: column;
  }
  .me-sheet-title {
    flex: 1;
    padding-inline-start: 14px;
    font-size: 16px;
    font-weight: 700;
  }
  .me-add-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .me-add-grid .me-add-btn {
    min-height: 92px;
    box-shadow: inset 0 0 0 1px var(--ui-border);
  }
  .me-text textarea {
    font-size: 16px;
  }
  .me-bottom {
    z-index: 1;
    display: grid;
    flex: none;
    grid-template-columns: repeat(4, 1fr);
    padding: 6px 6px calc(6px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--ui-border);
    background: var(--ui-bg);
  }
  .me-bottom button {
    display: grid;
    min-height: 54px;
    align-content: center;
    justify-items: center;
    gap: 2px;
    border-radius: 12px;
    color: var(--ui-text-muted);
    font-size: 13px;
    font-weight: 600;
  }
  .me-bottom button:disabled {
    opacity: 0.4;
  }
  .me-bottom button[aria-pressed="true"] {
    background: color-mix(in oklab, var(--ui-primary) 12%, transparent);
    color: var(--ui-primary);
  }
  .me-bottom button:focus-visible {
    outline: 2px solid var(--ui-primary);
    outline-offset: -2px;
  }
  .me-toast {
    bottom: calc(80px + env(safe-area-inset-bottom, 0px));
  }
  /* Writing, the text keeps the screen. */
  .me.me-focus {
    position: fixed;
    z-index: 30;
    height: 100dvh;
    inset: 0 0 auto;
  }
  .me-focus :is(.me-top, .me-view, .me-bottom, .me-tabs-row) {
    display: none;
  }
  .me-focus .me-grid {
    grid-template: "rest" minmax(0, 1fr) / minmax(0, 1fr);
    padding: 0;
  }
  .me-focus .me-side {
    border-radius: 0;
  }
}
</style>
