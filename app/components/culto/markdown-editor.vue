<script setup lang="ts">
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { StyleLine } from "~/utils/culto/line-style";
import type { Background } from "~~/lib/culto";

import { markdownDownload, talksFromFiles } from "~/utils/culto/import-slides";
import { hasOwnLineStyle } from "~/utils/culto/line-style";
import { appendToSlide, backgroundValue, pageLines, parseDeck, setSlideMeta, slideAtLine, slidePage } from "~/utils/culto/markdown";
import { elementAt, letterLineOf, slideElements } from "~/utils/culto/slide-elements";
import { PLACEHOLDER, placeholderCount } from "~/utils/culto/slide-templates";

// The slides in Markdown, in one screen of three parts (the same as
// SúperBiblia's audience editor): the slides on the left, the view of the
// chosen one in the middle and the text (one, «---» between slides) on the
// right. The cursor in the text chooses the slide; touching a slide on the
// left takes the cursor to its text. «Ajustes» (layout, picture, alignment,
// background, letters) opens in a panel over the text, so the view stays in
// sight while it changes.
//
// Proposal «La mesa despejada»: the same editor as SúperBiblia's
// (SermonAudienceEditor.vue), with the same parts, names and order; only
// the look changes. The strip small (on a phone and a tablet, with a grip
// of three heights), one row of tools, arrows in the view, «Agregar» in a
// sheet from below on a phone and, writing on a phone, the text with
// almost the whole screen (focus mode).
const props = defineProps<{
  /** The element's screens, as they are projected. */
  entry: ItemScreens;
  /** Its name, for the downloaded file. */
  title: string;
  /** The element's background, which a slide without its own has. */
  inherited?: Background;
}>();
const emit = defineEmits<{
  /** A template's look: the element's background. */
  background: [background: Background];
}>();
const text = defineModel<string>({ required: true });
/** The slide where the cursor is (DeckSlide.index). */
const slideIndex = defineModel<number>("slide", { default: 0 });

const area = useTemplateRef<HTMLTextAreaElement>("area");
const deck = computed(() => parseDeck(text.value));
const slide = computed(() => deck.value.slides.find(s => s.index === slideIndex.value) ?? null);
const phone = useMediaQuery("(max-width: 640px)");
/** On a phone, the view or the text (both do not fit). */
const phoneTab = ref<"view" | "text">("view");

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
 * text takes the focus (from the strip); without it (the view's arrows)
 * the focus stays where it is and the phone's keyboard does not open.
 */
function goToSlide(index: number, focus = true) {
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

// The chosen slide, in sight in the strip (on a phone and a tablet it goes sideways).
watch(slideIndex, (index) => {
  nextTick(() => document.querySelector(`[data-markdown-rail-slide="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
}, { immediate: true });

onMounted(() => {
  if (slide.value)
    nextTick(() => goToSlide(slide.value!.index, false));
  else if (deck.value.slides.length)
    goToSlide(deck.value.slides[0]!.index, false);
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
    atril: atrilName(s.meta),
    toChange: placeholdersIn(s.index),
  };
}));
/**
 * The strip in groups, as the sections in the service's strip: from a slide
 * that says its speaker's screen (`atril: División 1`) up to the next one,
 * in a box with that name on its edge; the slides before any, loose (NN/g:
 * common region, the same mark for a group in the whole app).
 */
const railBlocks = computed(() => {
  const blocks: { key: string; name: string; items: typeof rail.value }[] = [];
  for (const item of rail.value) {
    const last = blocks.at(-1);
    if (item.atril || !last) {
      blocks.push({
        key: `b${item.index}`,
        name: item.atril,
        items: [item],
      });
    }
    else {
      last.items.push(item);
    }
  }
  return blocks;
});
const viewScreens = computed(() => slide.value
  ? screensOf(slide.value.index)
  : []);

// ------------------------------------------------------------ one to another
// In the view: arrows, swiping over the slide or ← → (NN/g: the state in
// sight, without going back to the strip to see the next one).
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
function onViewKeys(e: KeyboardEvent) {
  if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey)
    return;
  if ((e.target as HTMLElement).closest("input, textarea, select, [role=radiogroup], [role=tablist], [role=separator]"))
    return;
  e.preventDefault();
  step(e.key === "ArrowRight"
    ? 1
    : -1);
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
// ------------------------------------------------------------ actions
// The notices («Plantilla puesta…», «Cita insertada») show a while over the
// bar, with «Deshacer» when it can be undone; then they go on their own.
const note = ref("");
const undo = shallowRef<string | null>(null);
let noteTimer: ReturnType<typeof setTimeout> | undefined;
watch(note, (value) => {
  clearTimeout(noteTimer);
  if (value) {
    noteTimer = setTimeout(() => {
      note.value = "";
      undo.value = null;
    }, undo.value !== null
      ? 10000
      : 5000);
  }
});
onBeforeUnmount(() => clearTimeout(noteTimer));
/** A new slide after the chosen one (or at the end), ready to write its title. */
function newSlide() {
  const next = slide.value
    ? deck.value.slides[at.value + 1]
    : undefined;
  let cursor: number;
  if (next) {
    const lines = text.value.split("\n");
    const from = firstLine(next.index)!;
    const before = lines.slice(0, from).join("\n").replace(/\s+$/, "");
    text.value = `${before}\n\n---\n\n## \n\n${lines.slice(from).join("\n")}`;
    cursor = before.length + "\n\n---\n\n## ".length;
  }
  else {
    const body = text.value.replace(/\s+$/, "");
    text.value = `${body}${body
      ? "\n\n---\n\n"
      : ""}## `;
    cursor = text.value.length;
  }
  phoneTab.value = "text";
  nextTick(() => {
    const el = area.value!;
    el.focus();
    el.setSelectionRange(cursor, cursor);
    followCursor();
    const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 24;
    el.scrollTop = Math.max(0, lineTop(el, text.value.slice(0, cursor).split("\n").length - 1) - lineHeight * 3);
  });
}
// ------------------------------------------------------------ templates
// «Empezar con una plantilla» (the wizard), «Nueva diapositiva» from a model
// (of its template, the common ones, another template's, the church's own),
// «Duplicar», the texts to change one after the other, and saving a slide
// or the whole presentation to start others from it.
const wizardOpen = ref(false);
/** The next switch to the text keeps the cursor where it is put (not the slide's start). */
let holdCursor = false;
function showText() {
  if (phoneTab.value !== "text") {
    holdCursor = true;
    phoneTab.value = "text";
  }
}
function useTemplate() {
  wizardOpen.value = true;
}
function onWizard(result: { markdown: string; background?: Background }) {
  undo.value = text.value;
  text.value = result.markdown;
  if (result.background)
    emit("background", result.background);
  note.value = "Plantilla puesta: cambia los textos de ejemplo.";
  nextTick(() => {
    goToSlide(deck.value.slides[0]?.index ?? 0);
    nextPlaceholder(0);
  });
}

const modelsOpen = ref(false);
function openModels() {
  modelsOpen.value = true;
}

/**
 * One or more slides after the chosen one (or at the end): `chunk` as it
 * goes after the text before it, starting with its «---». The cursor goes
 * to its first text to change.
 */
function insertChunk(chunk: string) {
  const next = slide.value
    ? deck.value.slides[at.value + 1]
    : undefined;
  let from: number;
  if (next) {
    const lines = text.value.split("\n");
    const line = firstLine(next.index)!;
    const before = lines.slice(0, line).join("\n").replace(/\s+$/, "");
    text.value = `${before}\n\n${chunk}\n\n${lines.slice(line).join("\n")}`;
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
  showText();
  nextTick(() => {
    const el = area.value!;
    el.focus();
    el.setSelectionRange(from + chunk.length - 1, from + chunk.length - 1);
    followCursor();
    if (!nextPlaceholder(from, false))
      el.setSelectionRange(from + chunk.length, from + chunk.length);
  });
}
/** A model's text as a chunk: «---», its frontmatter (if any) and its text. */
function asChunk(model: string): string {
  return model.startsWith("---\n")
    ? model
    : `---\n\n${model}`;
}
function onModel(markdown: string, label: string) {
  undo.value = text.value;
  insertChunk(asChunk(markdown));
  note.value = `«${label}» agregada.`;
}

/** «Duplicar»: the chosen slide again, right after it, with its frontmatter and notes. */
function duplicateSlide() {
  const s = slide.value;
  if (!s)
    return;
  const lines = text.value.split("\n");
  const from = firstLine(s.index)!;
  const next = deck.value.slides[at.value + 1];
  const to = next
    ? firstLine(next.index)!
    : lines.length;
  let chunk = lines.slice(from, to).join("\n").trim();
  // The first slide's headmatter is the presentation's: only its design is copied.
  if (at.value === 0) {
    const meta = Object.entries(s.meta)
      .filter(([k]) => [
        "layout",
        "eyebrow",
        "align",
        "heading",
        "image",
        "animate",
        "background",
      ].includes(k) || k.startsWith("style-"))
      .map(([k, v]) => `${k}: ${v}`);
    const body = lines.slice(s.lines.from, s.lines.to).join("\n").trim();
    chunk = meta.length
      ? `---\n${meta.join("\n")}\n---\n\n${body}`
      : body;
  }
  undo.value = text.value;
  insertChunk(chunk.startsWith("---")
    ? chunk
    : `---\n\n${chunk}`);
  note.value = "Diapositiva duplicada.";
}

/** The texts to change (`[[…]]`): how many, and the next one chosen in the text. */
const toChange = computed(() => placeholderCount(text.value));
function placeholdersIn(index: number): number {
  const s = deck.value.slides.find(x => x.index === index);
  if (!s)
    return 0;
  const lines = text.value.split("\n");
  return placeholderCount(lines.slice(s.lines.meta?.from ?? s.lines.from, s.lines.to).join("\n"));
}
function nextPlaceholder(from?: number, wrap = true): boolean {
  const el = area.value;
  if (!el)
    return false;
  const start = from ?? el.selectionEnd;
  const all = [
    ...text.value.matchAll(PLACEHOLDER),
  ];
  const found = all.find(m => m.index! >= start) ?? (wrap
    ? all[0]
    : undefined);
  if (!found)
    return false;
  showText();
  el.focus({ preventScroll: true });
  el.setSelectionRange(found.index!, found.index! + found[0].length);
  followCursor();
  const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 24;
  el.scrollTop = Math.max(0, lineTop(el, text.value.slice(0, found.index).split("\n").length - 1) - lineHeight * 3);
  return true;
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
    note.value = `Modelo «${saveName.value || "Mi modelo"}» guardado: está en «Nueva diapositiva», «Mis modelos».`;
  }
  else if (saveOpen.value === "template") {
    const bg = props.inherited
      ? backgroundValue(props.inherited)
      : undefined;
    saveTemplate(text.value, bg, saveName.value);
    note.value = `Plantilla «${saveName.value || "Mi plantilla"}» guardada: está en «Presentación», «Ver todas», «Mías».`;
  }
  undo.value = null;
  saveOpen.value = null;
}
function undoChange() {
  if (undo.value === null)
    return;
  text.value = undo.value;
  undo.value = null;
  note.value = "";
}

// «Agregar»: one button; on a phone it opens a sheet from below, the whole
// width, on a computer a menu beside it (NN/g: each option with its
// description, wholly in sight).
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
  const now = items.indexOf(document.activeElement as HTMLButtonElement);
  const by = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key];
  if (by) {
    e.preventDefault();
    items[(now + by + items.length) % items.length]?.focus();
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
      note.value = "No vino ningún archivo .md ni .html.";
      return;
    }
    undo.value = text.value;
    text.value = talk.markdown;
    note.value = talk.missing.length
      ? `Faltan imágenes: ${talk.missing.join(", ")}. Elígelas junto con el archivo, o en un .zip con él.`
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
// and the view, and between the view and the text. The strip starts small;
// dragging a guide fixes its own in px, and a double click puts it back.
const layout = useLocalStorage("markdown-editor-layout", { rail: 0, text: 0, railHeight: 0 }, { mergeDefaults: true });
const grid = useTemplateRef<HTMLElement>("grid");
const textBox = useTemplateRef<HTMLElement>("textBox");
const railBox = useTemplateRef<HTMLElement>("railBox");
const { width: gridWidth, height: gridHeight } = useElementSize(grid);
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

// ------------------------------------------------------------ the grip
// On a phone and a tablet the strip goes on top, sideways, with a grip
// below that leaves it at three heights: only the names, small (the one at
// first) and large. Dragged, it follows the finger and on letting go it
// stays at the nearest height; a double tap, the small one. It is kept on
// this device.
const RAIL_NAMES = 52;
const RAIL_SMALL = 116;
const railLarge = computed(() => Math.max(RAIL_SMALL + 40, Math.min(300, Math.round(gridHeight.value * 0.45))));
const railSizes = computed(() => [RAIL_NAMES, RAIL_SMALL, railLarge.value]);
const railHeight = ref(0);
function nearest(value: number) {
  return railSizes.value.reduce((best, v) => Math.abs(v - value) < Math.abs(best - value)
    ? v
    : best);
}
const savedHeight = computed(() => layout.value.railHeight
  ? nearest(layout.value.railHeight)
  : RAIL_SMALL);
const shownHeight = computed(() => railHeight.value || savedHeight.value);
/** Only the names: the strip, a row of capsules. */
const namesOnly = computed(() => shownHeight.value < RAIL_SMALL - 30);
// What is not the thumbnail: the name, the margins and the border.
const THUMB_EXTRA = 70;
const railStyle = computed(() => ({
  "--rail-h": `${shownHeight.value}px`,
  "--thumb-w": `${Math.max(64, Math.round((shownHeight.value - THUMB_EXTRA) * 16 / 9))}px`,
}));
const gridStyle = computed(() => wide.value
  ? {
      gridTemplateColumns: `${layout.value.rail
        ? `${railWidth.value}px`
        : "minmax(200px, 0.55fr)"} auto minmax(0, 1.2fr) auto ${layout.value.text
        ? `${textWidth.value}px`
        : "minmax(0, 1fr)"}`,
    }
  : railStyle.value);
let gripFrom: { y: number; h: number; moved: boolean } | null = null;
let lastTap = 0;
function onGripDown(e: PointerEvent) {
  if (e.button !== 0)
    return;
  e.preventDefault();
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  gripFrom = { y: e.clientY, h: shownHeight.value, moved: false };
}
function onGripMove(e: PointerEvent) {
  if (!gripFrom)
    return;
  const dy = e.clientY - gripFrom.y;
  if (Math.abs(dy) > 4)
    gripFrom.moved = true;
  railHeight.value = within(gripFrom.h + dy, RAIL_NAMES, railLarge.value);
}
function onGripUp() {
  if (!gripFrom)
    return;
  const { moved } = gripFrom;
  gripFrom = null;
  if (!moved) {
    railHeight.value = 0;
    // A double tap: the small one.
    if (Date.now() - lastTap < 350)
      setRailHeight(RAIL_SMALL);
    lastTap = Date.now();
    return;
  }
  setRailHeight(nearest(railHeight.value));
}
function setRailHeight(value: number) {
  railHeight.value = 0;
  layout.value = {
    ...layout.value,
    railHeight: value === RAIL_SMALL
      ? 0
      : value,
  };
  nextTick(() => document.querySelector(`[data-markdown-rail-slide="${slideIndex.value}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
}
function onGripKey(e: KeyboardEvent) {
  const sizes = railSizes.value;
  const now = sizes.indexOf(savedHeight.value);
  const next = ({
    ArrowUp: now - 1,
    ArrowDown: now + 1,
    Home: 0,
    End: sizes.length - 1,
  } as Record<string, number>)[e.key];
  if (next === undefined)
    return;
  e.preventDefault();
  e.stopPropagation();
  setRailHeight(sizes[Math.min(sizes.length - 1, Math.max(0, next))]!);
}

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
// On a phone the settings go with the view: open, the view is seen; going
// to the text closes them.
watch(phone, (small) => {
  if (small && settingsOpen.value)
    phoneTab.value = "view";
});
watch(phoneTab, (tab) => {
  const keepCursor = holdCursor;
  holdCursor = false;
  if (phone.value && tab === "text" && settingsOpen.value)
    settingsOpen.value = false;
  // The text was hidden (a phone): it is taken to the chosen slide.
  if (phone.value && tab === "text" && slide.value && !keepCursor)
    nextTick(() => goToSlide(slide.value!.index, false));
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

// Each element of the slide (its tag, title, a paragraph, a point, a quote,
// a picture) is chosen by touching it in the view, as in Canva: it is
// marked there and «Ajustes» opens with its field (markdown-element.vue);
// «Letras» goes to the line it is drawn with.
const selectedElement = ref<string | null>(null);
/**
 * An element changed in «Ajustes»: the text is written anew, which would
 * take its cursor to the end (and choose the last slide); it stays at the
 * start of the slide being changed.
 */
function onElementText(value: string) {
  const index = slideIndex.value;
  text.value = value;
  nextTick(() => {
    if (deck.value.slides.some(s => s.index === index))
      goToSlide(index, false);
  });
}
const elements = computed(() => slide.value
  ? slideElements(text.value, slide.value)
  : []);
watch(slideIndex, () => (selectedElement.value = null));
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
  if (!settingsOpen.value)
    openSettings();
}

// ------------------------------------------------------------ focus mode
// On a phone, writing: the strip folds into a capsule with the arrows, the
// bottom bar goes and over the keyboard stay Vista/Texto, «Cita bíblica»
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
const focusMode = computed(() => phone.value && phoneTab.value === "text" && textFocused.value);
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
  verseOpen.value = false;
  textFocused.value = false;
}
</script>

<template>
  <div
    class="me"
    :class="{ 'me-focus': focusMode }"
    :style="rootStyle"
    data-markdown-editor
    @keydown.esc="onSettingsEscape"
  >
    <div
      ref="grid"
      class="me-grid"
      :data-tab="phoneTab"
      :data-settings="settingsOpen ? '' : undefined"
      :data-names="namesOnly ? '' : undefined"
      :style="gridStyle"
    >
      <section ref="railBox" class="me-col me-rail-col" aria-labelledby="me-h-rail">
        <header class="me-head me-rail-head">
          <h2 id="me-h-rail">
            Diapositivas
          </h2>
          <span class="me-count" data-markdown-count="rail" :title="counts">
            <b>{{ rail.length }}</b>
          </span>
        </header>
        <nav v-scroll-fade class="me-rail" aria-labelledby="me-h-rail">
          <div
            v-for="block in railBlocks"
            :key="block.key"
            :class="block.name && !namesOnly ? 'me-group' : 'me-loose'"
            :role="block.name ? 'group' : undefined"
            :aria-label="block.name || undefined"
            :data-markdown-group="block.name || undefined"
          >
            <span v-if="block.name && !namesOnly" class="me-group-tag" aria-hidden="true">{{ block.name }}</span>
            <button
              v-for="item in block.items"
              :key="item.index"
              type="button"
              class="me-pair"
              :class="{ 'me-on': item.index === slideIndex, 'me-hidden': item.hidden }"
              :aria-current="item.index === slideIndex ? 'true' : undefined"
              :data-markdown-rail-slide="item.index"
              @click="goToSlide(item.index, !phone)"
            >
              <span class="me-pair-name"><b>{{ item.n }}</b>{{ namesOnly ? item.atril || item.title : item.title }}</span>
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
                <span
                  v-if="item.toChange"
                  class="me-to-change"
                  :title="`${item.toChange} ${item.toChange === 1 ? 'texto' : 'textos'} por cambiar`"
                  data-markdown-rail-todo
                >{{ item.toChange }}</span>
              </span>
            </button>
          </div>
          <p v-if="!rail.length" class="me-note me-rail-empty">
            Aquí aparece cada diapositiva cuando escribas el texto.
          </p>
          <button
            v-else-if="!namesOnly"
            type="button"
            class="me-rail-new"
            data-markdown-rail-new
            @click="openModels"
          >
            <UIcon name="i-tabler-plus" class="size-5" />
            <span>Nueva diapositiva</span>
          </button>
        </nav>
      </section>

      <div
        class="me-grip"
        role="separator"
        aria-orientation="horizontal"
        tabindex="0"
        aria-label="Alto de la tira de diapositivas"
        :aria-valuemin="RAIL_NAMES"
        :aria-valuemax="railLarge"
        :aria-valuenow="shownHeight"
        :aria-valuetext="namesOnly ? 'Solo los nombres' : shownHeight > RAIL_SMALL ? 'Grande' : 'Chica'"
        title="Arrastra para dar más lugar arriba o abajo; doble toque, como al principio"
        data-markdown-grip
        @pointerdown="onGripDown"
        @pointermove="onGripMove"
        @pointerup="onGripUp"
        @pointercancel="onGripUp"
        @keydown="onGripKey"
      >
        <span aria-hidden="true" />
      </div>

      <CultoResizeHandle
        v-model="railWidth"
        class="me-handle me-handle-rail"
        label="Ancho de la tira de diapositivas"
        :min="RAIL.min"
        :max="railMax"
        :initial="third"
      />

      <!-- On a phone: one row of tools. -->
      <div class="me-tools">
        <div class="me-seg" role="tablist" aria-label="Ver">
          <button
            type="button"
            role="tab"
            :aria-selected="phoneTab === 'view'"
            data-markdown-tab="view"
            @click="phoneTab = 'view'"
          >
            Vista
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="phoneTab === 'text'"
            data-markdown-tab="text"
            @click="phoneTab = 'text'"
          >
            Texto
          </button>
        </div>
        <UButton
          color="neutral"
          :variant="verseOpen ? 'soft' : 'outline'"
          icon="i-tabler-book"
          size="lg"
          aria-label="Cita bíblica"
          title="Cita bíblica"
          :aria-expanded="verseOpen"
          data-markdown-verse-open="tools"
          @mousedown.prevent
          @click="verseOpen ? (verseOpen = false) : openVerse()"
        />
        <UButton
          v-if="slide"
          color="neutral"
          :variant="settingsOpen ? 'soft' : 'outline'"
          icon="i-tabler-adjustments-horizontal"
          size="lg"
          aria-label="Ajustes"
          title="Ajustes"
          aria-controls="me-settings"
          :aria-expanded="settingsOpen"
          data-markdown-settings="tools"
          @click="settingsOpen ? closeSettings() : openSettings($event)"
        />
      </div>

      <div
        ref="viewBox"
        v-scroll-fade
        class="me-view"
        role="region"
        aria-labelledby="me-h-view"
        @keydown="onViewKeys"
      >
        <header class="me-head me-view-head">
          <h2 id="me-h-view">
            Vista
          </h2>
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
        <template v-if="slide">
          <div
            v-for="(s, i) in viewScreens"
            :key="s.key"
            class="me-stage"
            :data-pick="settingsOpen && !selectedElement ? letterLine : undefined"
            data-markdown-preview
            @pointerdown="onStageDown"
            @pointerup="onStageUp"
            @pointercancel="swipe = null"
            @click.capture="onStageClick"
            @click="onPick"
          >
            <span v-if="viewScreens.length > 1" class="me-stage-n">Pantalla {{ i + 1 }} de {{ viewScreens.length }}</span>
            <CultoScreen :screen="s.screen" />
          </div>
          <div v-if="!viewScreens.length" class="me-stage me-stage-none">
            {{ isHidden(slide.meta) ? 'Esta diapositiva no se proyecta: está marcada «No proyectar» en Ajustes.' : entry.status === 'error' ? entry.error : 'Preparando la vista…' }}
          </div>
          <div class="me-nav" data-markdown-nav>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-chevron-left"
              size="lg"
              aria-label="Diapositiva anterior"
              :disabled="at <= 0"
              data-markdown-prev
              @click="step(-1)"
            />
            <p class="me-nav-at" aria-live="polite" data-markdown-at>
              <b>{{ Math.max(1, at + 1) }} de {{ deck.slides.length }}</b>
              <span>{{ slideName(slide.index) }}</span>
            </p>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-chevron-right"
              size="lg"
              aria-label="Diapositiva siguiente"
              :disabled="at >= deck.slides.length - 1"
              data-markdown-next
              @click="step(1)"
            />
          </div>
          <div v-if="deck.slides.length > 1 && deck.slides.length <= 24" class="me-dots" aria-hidden="true">
            <i v-for="(s, i) in deck.slides" :key="s.index" :class="{ 'me-dot-on': i === at }" />
          </div>
          <p class="me-note me-tip">
            <template v-if="viewScreens.length > 1">
              Su texto no cabe en una pantalla: sigue en {{ viewScreens.length }}.
            </template>
            Toca un elemento (el título, un texto, una imagen, un diagrama, o el fondo donde no hay nada) para cambiarlo en «Ajustes».
          </p>
        </template>
        <div v-else class="me-empty">
          <p class="me-note">
            Empieza con una plantilla ya diseñada, o escribe en el texto: cada «---» solo en una línea empieza otra diapositiva.
          </p>
          <div class="me-empty-actions">
            <UButton
              icon="i-tabler-template"
              label="Empezar con una plantilla"
              data-markdown-template
              @click="useTemplate"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-plus"
              label="Nueva diapositiva"
              @click="openModels"
            />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-file-upload"
              label="Abrir .md, .html o .zip"
              @click="fileInput?.click()"
            />
          </div>
        </div>
      </div>

      <CultoResizeHandle
        v-model="textWidth"
        class="me-handle me-handle-text"
        label="Ancho del texto"
        reverse
        :min="TEXT_MIN"
        :max="textMax"
        :initial="third"
      />

      <div
        ref="textBox"
        class="me-text"
        @focusin="onTextFocusIn"
        @focusout="onTextFocusOut"
      >
        <header class="me-head me-text-head">
          <h2 id="me-h-text">
            Texto
          </h2>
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
        <!-- Focus mode: the strip, folded into a capsule with its arrows. -->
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
        <CultoMarkdownVerse v-if="verseOpen" @insert="insertVerse" @close="closeVerse" />
        <CultoMarkdownToolbar v-if="!phone" :target="area" />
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
            @scroll="scrollTop = ($event.target as HTMLTextAreaElement).scrollTop"
          />
        </div>
        <!-- Focus mode: over the keyboard, just what is needed. -->
        <CultoMarkdownToolbar v-if="focusMode" docked :target="area" />
        <div v-if="focusMode" class="me-accessory" data-markdown-accessory>
          <div class="me-seg" role="tablist" aria-label="Ver">
            <button
              type="button"
              role="tab"
              :aria-selected="false"
              @pointerdown.prevent
              @click="doneWriting(); phoneTab = 'view'"
            >
              Vista
            </button>
            <button type="button" role="tab" :aria-selected="true">
              Texto
            </button>
          </div>
          <UButton
            color="neutral"
            :variant="verseOpen ? 'soft' : 'outline'"
            icon="i-tabler-book"
            size="lg"
            aria-label="Cita bíblica"
            title="Cita bíblica"
            :aria-expanded="verseOpen"
            @pointerdown.prevent
            @click="verseOpen ? (verseOpen = false) : openVerse()"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="lg"
            label="Listo"
            data-markdown-done
            @pointerdown.prevent
            @click="doneWriting"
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
            <CultoMarkdownElement
              v-model:selected="selectedElement"
              :model-value="text"
              :slide="slide"
              :inherited="inherited"
              @update:model-value="onElementText"
            />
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
      accept=".md,.markdown,text/markdown,text/plain,.html,.htm,text/html,.zip,application/zip,image/*"
      multiple
      class="hidden"
      data-markdown-file
      @change="onFile"
    >

    <div class="me-bar">
      <p
        v-if="note"
        class="me-toast"
        role="status"
        data-markdown-status
      >
        <span>{{ note }}</span>
        <button
          v-if="undo !== null"
          type="button"
          class="me-link"
          data-markdown-undo
          @click="undoChange"
        >
          Deshacer
        </button>
      </p>
      <button
        v-if="toChange"
        type="button"
        class="me-todo"
        title="Elige el siguiente texto de ejemplo en el texto, para escribir encima"
        data-markdown-next-todo
        @mousedown.prevent
        @click="nextPlaceholder()"
      >
        <UIcon name="i-tabler-pencil-exclamation" class="size-4" />
        <span><b>{{ toChange }}</b> {{ toChange === 1 ? "texto" : "textos" }} por cambiar</span>
        <span class="me-todo-go">Siguiente <UIcon name="i-tabler-arrow-right" class="size-3.5" /></span>
      </button>
      <div class="me-add" @focusout="onAddFocusOut" @keydown.esc="onAddEscape">
        <button
          ref="addToggle"
          type="button"
          class="me-add-btn"
          aria-haspopup="menu"
          :aria-expanded="addOpen"
          data-markdown-add-menu
          @click="toggleAdd"
        >
          <UIcon name="i-tabler-plus" class="size-5" />
          <span>Agregar</span>
        </button>
        <div
          v-if="addOpen"
          class="me-menu-dim"
          aria-hidden="true"
          @click="closeAdd(true)"
        />
        <div
          v-if="addOpen"
          ref="addMenu"
          class="me-menu"
          role="menu"
          aria-label="Agregar"
          data-markdown-add-sheet
          @keydown="menuKeys"
        >
          <p class="me-menu-title" aria-hidden="true">
            Agregar
          </p>
          <button
            type="button"
            role="menuitem"
            data-markdown-new
            @click="fromMenu(openModels)"
          >
            <UIcon name="i-tabler-plus" class="size-5" />
            <span><b>Nueva diapositiva</b><small>Desde un modelo, {{ slide && at < deck.slides.length - 1 ? 'después de la que estás viendo' : 'al final' }}</small></span>
          </button>
          <button
            v-if="slide"
            type="button"
            role="menuitem"
            data-markdown-duplicate
            @click="fromMenu(duplicateSlide)"
          >
            <UIcon name="i-tabler-copy" class="size-5" />
            <span><b>Duplicar esta diapositiva</b><small>Una igual, justo después</small></span>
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
            <span><b>Abrir .md, .html o .zip</b><small>Reemplaza el texto (se puede deshacer)</small></span>
          </button>
          <button
            v-if="slide"
            type="button"
            role="menuitem"
            data-markdown-save-model
            @click="fromMenu(() => openSave('model'))"
          >
            <UIcon name="i-tabler-bookmark-plus" class="size-5" />
            <span><b>Guardar como modelo</b><small>Esta diapositiva, para usarla en otras presentaciones</small></span>
          </button>
          <button
            v-if="deck.slides.length"
            type="button"
            role="menuitem"
            data-markdown-save-template
            @click="fromMenu(() => openSave('template'))"
          >
            <UIcon name="i-tabler-template" class="size-5" />
            <span><b>Guardar como plantilla</b><small>Toda la presentación, para empezar otras desde ella</small></span>
          </button>
        </div>
      </div>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-tabler-help-circle"
        class="me-guide-btn"
        aria-label="Cómo se escribe"
        data-markdown-guide-open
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

    <CultoSlideTemplateWizard v-model:open="wizardOpen" @use="onWizard" />
    <CultoSlideModelPicker
      v-model:open="modelsOpen"
      :markdown="text"
      :background="inherited"
      @pick="onModel"
      @blank="newSlide"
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
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--ui-bg);
}
.me-grid {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(200px, 0.55fr) auto minmax(0, 1.2fr) auto minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  grid-template-areas: "rail hrail view htext text";
}
.me-rail-col {
  grid-area: rail;
}
.me-handle-rail {
  grid-area: hrail;
}
.me-view {
  grid-area: view;
}
.me-handle-text {
  grid-area: htext;
}
.me-text {
  grid-area: text;
}
.me-grip,
.me-tools {
  display: none;
}
/* Los encabezados de las partes, a la misma altura: título y lo suyo. */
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
  flex: 1;
  font-size: 15px;
  font-weight: 650;
  color: var(--ui-text-highlighted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.me-count {
  flex: none;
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
  padding: 4px 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.me-pair {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 3px;
  padding: 4px;
  border-radius: 10px;
  border: 1.5px solid transparent;
  font-size: 13px;
  line-height: 1.3;
}
/* A group, as a section in the service's strip: a soft box with its name
   on the edge. */
.me-loose {
  display: contents;
}
.me-group {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
  padding: 14px 4px 4px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--ui-primary) 7%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-primary) 22%, transparent);
}
.me-group-tag {
  position: absolute;
  top: -9px;
  left: 10px;
  max-width: calc(100% - 20px);
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-primary) 30%, transparent);
  color: var(--ui-primary);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  color: var(--ui-text-highlighted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.me-pair-name b {
  color: var(--ui-text-muted);
  margin-inline-end: 6px;
}
/* The thumbnail: a fixed 16:9 frame; the slide fills it. */
.me-thumb {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 7px;
  pointer-events: none;
}
.me-thumb-none {
  display: grid;
  place-items: center;
  height: 100%;
  box-sizing: border-box;
  border: 1px dashed var(--ui-border-accented);
  border-radius: 7px;
  color: var(--ui-text-muted);
  font-size: 12px;
}
.me-rail-empty {
  padding: 8px 2px;
}
.me-pages,
.me-own-letters {
  position: absolute;
  top: 3px;
  padding: 0 5px;
  border-radius: 6px;
  background: rgb(0 0 0 / 0.6);
  font-size: 11px;
  font-weight: 700;
}
.me-pages {
  right: 3px;
  color: #fff;
}
/* The view's elements: each one can be touched; the chosen one, outlined. */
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
  cursor: pointer;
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
  content: "";
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  border-radius: inherit;
  box-shadow: inset 0 0 0 3px var(--ui-primary);
}
/* A picture's column clips what goes out of it: its outline, inside. */
.me-stage img:hover,
.me-stage img.me-sel.me-sel {
  outline-offset: -8px;
}
/* Texts to change on a slide: how many, in the warning colour. */
.me-to-change {
  position: absolute;
  bottom: 3px;
  right: 3px;
  min-width: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--ui-warning);
  color: #1b1a22;
  font-size: 11px;
  font-weight: 800;
  text-align: center;
}
.me-rail-new {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  aspect-ratio: 16 / 9;
  margin-top: 6px;
  border: 2px dashed var(--ui-border-accented);
  border-radius: var(--radius-tile, 8px);
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 600;
}
.me-rail-new:hover,
.me-rail-new:focus-visible {
  border-color: var(--ui-primary);
  color: var(--ui-primary);
}
.me-todo {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: var(--ui-radius, 6px);
  background: color-mix(in oklab, var(--ui-warning) 16%, transparent);
  color: var(--ui-text-highlighted);
  font-size: 13px;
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
  font-weight: 700;
  color: var(--ui-warning);
}
/* In the editor, the texts to change dashed in the view (never in the projector). */
.me .md-ph {
  outline: 2px dashed color-mix(in oklab, var(--ui-warning) 85%, transparent);
  outline-offset: 2px;
  border-radius: 3px;
}
.me-own-letters {
  left: 3px;
  color: #f29a5c;
}
.me-view {
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.me-stage {
  position: relative;
  flex: none;
  touch-action: pan-y;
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
.me-stage[data-pick="eyebrow"] .page-eyebrow,
.me-stage[data-pick="title"] .page-title,
.me-stage[data-pick="reference"] .page-reference,
.me-stage[data-pick="body"] .page-body {
  outline-color: #f29a5c;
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
.me-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}
.me-nav-at {
  flex: 1;
  min-width: 0;
  margin: 0;
  display: grid;
  justify-items: center;
  font-size: 14px;
  line-height: 1.25;
  color: var(--ui-text-highlighted);
}
.me-nav-at span {
  max-width: 100%;
  font-size: 13px;
  color: var(--ui-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.me-dots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 5px;
}
.me-dots i {
  width: 6px;
  height: 6px;
  border-radius: 6px;
  background: var(--ui-border);
  transition: width var(--motion-chrome, 200ms) var(--ease-chrome, ease);
}
.me-dots i.me-dot-on {
  width: 16px;
  background: var(--ui-primary);
}
.me-note {
  margin: 0;
  font-size: 14px;
  color: var(--ui-text-muted);
}
.me-tip {
  font-size: 13px;
  text-align: center;
}
/* «Ajustes», arriba de la vista: junto a lo que cambia. */
.me-settings-btn,
.me-verse-btn {
  flex: none;
}
/* El panel de ajustes: encima del texto, sin tapar la vista ni la tira. */
.me-drawer {
  position: absolute;
  z-index: 6;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--ui-bg);
  border-inline-start: 1px solid var(--ui-border);
  box-shadow: -12px 0 32px rgb(0 0 0 / 0.35);
}
.me-drawer h2:focus {
  outline: none;
}
.me-drawer-close {
  flex: none;
  margin-inline-start: auto;
  width: 40px;
  padding: 0;
}
.me-drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 16px 20px;
}
/* «Cómo se escribe»: encima de todo el editor. */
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
  padding: 0 14px;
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
.me-seg button:is([aria-checked="true"], [aria-selected="true"]) {
  background: var(--ui-text-highlighted);
  color: var(--ui-bg);
  font-weight: 650;
}
.me-seg button:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
/* Abajo, en una fila: agregar, la guía y la acción principal. */
.me-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--ui-border);
}
.me-download {
  margin-inline-start: auto;
}
/* Los avisos: un rato sobre la barra, con «Deshacer» si se puede. */
.me-toast {
  position: absolute;
  left: max(12px, env(safe-area-inset-left, 0px));
  right: max(12px, env(safe-area-inset-right, 0px));
  bottom: calc(100% + 8px);
  z-index: 9;
  margin: 0 auto;
  max-width: 560px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px 6px 14px;
  min-height: 44px;
  border-radius: 12px;
  background: var(--ui-text-highlighted);
  color: var(--ui-bg);
  font-size: 14px;
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
}
.me-toast span {
  flex: 1;
}
.me-toast .me-link {
  color: var(--ui-primary);
  filter: brightness(0.8);
}
.me-link {
  all: unset;
  cursor: pointer;
  color: var(--ui-primary);
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: 3px;
  padding: 10px 6px;
}
.me-link:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
.me-add {
  position: relative;
  display: inline-flex;
}
.me-add-btn {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: var(--ui-radius, 6px);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  color: var(--ui-text-highlighted);
  font-size: 14px;
  font-weight: 500;
}
.me-add-btn:hover {
  background: var(--ui-bg-elevated);
}
.me-add-btn:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
.me-add-btn[aria-expanded="true"] {
  box-shadow: inset 0 0 0 1.5px var(--ui-primary);
  background: color-mix(in srgb, var(--ui-primary) 14%, transparent);
}
.me-menu-dim {
  display: none;
}
/* En la computadora: un menú junto al botón, hacia arriba y a la derecha
   (el botón queda a la izquierda: así no se sale de la pantalla). */
.me-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  inset-inline-start: 0;
  z-index: 10;
  width: min(340px, calc(100vw - 24px));
  padding: 6px;
  display: grid;
  gap: 2px;
  border-radius: 14px;
  background: var(--ui-bg);
  border: 1px solid var(--ui-border);
  box-shadow: 0 16px 40px rgb(0 0 0 / 0.45);
}
.me-menu-title {
  display: none;
}
.me-menu button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-height: 48px;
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
    top var(--motion-chrome, 200ms) var(--ease-chrome, ease),
    height var(--motion-chrome, 200ms) var(--ease-chrome, ease);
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
.me-text textarea::placeholder {
  color: var(--ui-text-muted);
}
.me-text textarea:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: -3px;
}
.me-capsule,
.me-accessory {
  display: flex;
  align-items: center;
  gap: 8px;
}
.me-capsule {
  margin: 8px 12px 4px;
  padding: 2px;
  border-radius: 12px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border);
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.me-capsule span {
  flex: 1;
  min-width: 0;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.me-accessory {
  padding: 6px 10px;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.me-accessory .me-seg {
  margin-inline-end: auto;
}
@media (prefers-reduced-motion: reduce) {
  .me-band,
  .me-dots i {
    transition: none;
  }
}
/* La tableta y el teléfono: la tira arriba, de lado, con su agarre. */
@media (max-width: 1000px) {
  .me-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
    grid-template-areas:
      "rail rail"
      "grip grip"
      "view text";
  }
  .me-handle {
    display: none;
  }
  .me-view {
    border-inline-end: 1px solid var(--ui-border);
  }
  .me-rail-head {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .me-rail-col {
    height: var(--rail-h);
  }
  .me-rail {
    flex-direction: row;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 14px 12px 4px;
  }
  .me-group {
    flex-direction: row;
    flex: none;
    margin-top: 0;
    padding: 12px 4px 4px;
  }
  .me-grid[data-names] .me-rail {
    padding-top: 4px;
  }
  .me-pair {
    flex: none;
    width: calc(var(--thumb-w) + 11px);
    align-content: start;
  }
  /* Solo los nombres: cápsulas. */
  .me-grid[data-names] .me-thumb {
    display: none;
  }
  .me-grid[data-names] .me-rail {
    align-items: center;
    padding-block: 4px;
  }
  .me-grid[data-names] .me-pair {
    width: auto;
    max-width: 200px;
    padding: 6px 12px;
    border-radius: 999px;
    border-color: var(--ui-border);
  }
  .me-grid[data-names] .me-pair.me-on {
    border-color: var(--ui-primary);
  }
  .me-grip {
    grid-area: grip;
    display: grid;
    place-items: center;
    height: 22px;
    border-top: 1px solid var(--ui-border);
    border-bottom: 1px solid var(--ui-border);
    cursor: row-resize;
    touch-action: none;
    user-select: none;
    outline: none;
  }
  .me-grip span {
    width: 40px;
    height: 5px;
    border-radius: 5px;
    background: var(--ui-text-muted);
    opacity: 0.55;
  }
  .me-grip:hover span,
  .me-grip:focus-visible span,
  .me-grip:active span {
    background: var(--ui-primary);
    opacity: 1;
  }
  .me-grip:focus-visible {
    outline: 3px solid var(--ui-primary);
    outline-offset: -3px;
  }
}
@media (max-width: 640px) {
  .me-grid {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto auto minmax(0, 1fr);
    grid-template-areas:
      "rail"
      "grip"
      "tools"
      "work";
  }
  .me-view,
  .me-text {
    grid-area: work;
  }
  .me-view {
    border-inline-end: 0;
  }
  /* Una sola fila de herramientas: Vista | Texto, Cita bíblica, Ajustes. */
  .me-tools {
    grid-area: tools;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px 4px;
  }
  .me-tools .me-seg {
    margin-inline-end: auto;
  }
  .me-view-head,
  .me-text-head {
    display: none;
  }
  .me-view {
    padding-top: 8px;
  }
  .me-grid[data-tab="view"] .me-text,
  .me-grid[data-tab="text"] .me-view {
    display: none;
  }
  /* En el teléfono, una hoja abajo: la vista queda arriba, a la vista. */
  .me-drawer {
    position: fixed;
    inset: auto 0 0;
    z-index: 20;
    height: 58dvh;
    border-inline-start: 0;
    border-top: 1px solid var(--ui-border);
    border-radius: 18px 18px 0 0;
    box-shadow: 0 -12px 32px rgb(0 0 0 / 0.45);
  }
  /* Con la hoja abierta, la vista sube arriba (la tira se esconde). */
  .me-grid[data-settings] :is(.me-rail-col, .me-grip) {
    display: none;
  }
  .me-text textarea {
    font-size: 16px;
  }
  .me .me-label,
  .me .me-long {
    display: none;
  }
  .me .me-bar {
    gap: 6px;
    padding-inline: 10px;
  }
  /* «Agregar»: una hoja desde abajo, a todo el ancho. */
  .me-menu-dim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 19;
    background: rgb(0 0 0 / 0.5);
  }
  .me-menu {
    position: fixed;
    inset: auto 0 0;
    z-index: 20;
    width: auto;
    max-height: 80dvh;
    overflow-y: auto;
    padding: 8px 12px calc(12px + env(safe-area-inset-bottom, 0px));
    border-radius: 18px 18px 0 0;
    border-bottom: 0;
    box-shadow: 0 -12px 32px rgb(0 0 0 / 0.45);
  }
  .me-menu::before {
    content: "";
    justify-self: center;
    width: 40px;
    height: 5px;
    border-radius: 5px;
    margin-bottom: 4px;
    background: var(--ui-text-muted);
    opacity: 0.5;
  }
  .me-menu-title {
    display: block;
    margin: 0 12px 4px;
    font-size: 16px;
    font-weight: 700;
    color: var(--ui-text-highlighted);
  }
  /* Modo enfoque: escribiendo, el texto se queda con la pantalla. */
  .me.me-focus {
    position: fixed;
    inset: 0 0 auto;
    height: 100dvh;
    z-index: 30;
  }
  .me-focus :is(.me-rail-col, .me-grip, .me-tools, .me-bar) {
    display: none;
  }
  .me-focus .me-grid {
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: "work";
  }
}
</style>
