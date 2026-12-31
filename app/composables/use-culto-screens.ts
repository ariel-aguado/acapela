import type { PageItem } from "~/utils/culto/paginate";
import type { SharedPassage } from "~/utils/culto/program";
import type { Screen } from "~/utils/culto/screens";
import type { VerseRow } from "~~/lib/bible";
import type { Background, CultoItem, CultoSection, MarkdownItem, MomentPart, PartsVariant, ProjectionTheme, ReadingItem, ScreenItem } from "~~/lib/culto";
import type { Song } from "~~/lib/types";

import { drawDiagrams } from "~/utils/culto/diagram";
import { toFieldStyle } from "~/utils/culto/line-style";
import { resolveLook } from "~/utils/culto/look";
import { parseDeck, slidePage } from "~/utils/culto/markdown";
import { noticePieces } from "~/utils/culto/notices";
import { paginate } from "~/utils/culto/paginate";
import { dressSlide } from "~/utils/culto/plates";
import { passageKey } from "~/utils/culto/program";
import { PAGE_BODY_PX, partsClass, renderPage, textPieces, versePieces } from "~/utils/culto/screens";
import { inheritedBackgrounds } from "~/utils/culto/sections";
import { SCREEN_LAYOUT_LABELS } from "~~/lib/culto";

/** A screen of an element as the screen manager sees it. */
export type ManagedScreen = {
  /** Stable while the text re-flows: see ItemBase.screenOrder. */
  key: string;
  screen: Screen;
  hidden: boolean;
  /** Position before any reordering. */
  natural: number;
  /** It starts at a break (one verse per screen, or one made by hand): it can be joined to the previous one. */
  joinId?: string;
  /** Where a new screen could start inside this one. */
  cuts?: { id: string; label: string }[];
};

export type ItemScreens = {
  item: CultoItem;
  /** The background it takes from its section, or from being a hymn: seen when it has none of its own. */
  inherited?: Background;
  /** Name of the element in lists ("12 · El nombre de Dios", "Salmos 46:1-7"). */
  label: string;
  status: "ready" | "loading" | "error";
  error?: string;
  /** Every screen, in the chosen order, hidden ones too. */
  all: ManagedScreen[];
  /** What is projected: the visible ones, in order. */
  screens: Screen[];
  /** Their keys, in the same order. */
  keys: string[];
  /** A moment's passages that could not be read, by part id: the rest is still projected. */
  partErrors?: Record<string, string>;
};

/**
 * An element's first page with all its clicks in sight: how a miniature
 * shows a slide whose points come one by one (its first screen has none).
 */
export function wholeFirstPage(entry: ItemScreens | undefined): Screen | null {
  const all = entry?.all ?? [];
  const first = all[0]?.key.replace(/@\d+$/, "");
  return all.findLast(s => s.key.replace(/@\d+$/, "") === first)?.screen ?? null;
}

/** One screen in the order of the whole service. */
export type FlatScreen = {
  key: string;
  itemId: string;
  itemIndex: number;
  /** Position among its element's projected screens. */
  index: number;
  /** The screen's stable key inside its element (ManagedScreen.key). */
  screenKey: string;
  screen: Screen;
};

type PageScreen = Extract<Screen, { type: "page" }>;
type Natural = { label: string; screens: Omit<ManagedScreen, "hidden">[]; partErrors?: Record<string, string> };

// ------------------------------------------------------------ measuring
// One invisible stage, the size of the projected one, for every page.

let stage: HTMLElement | null = null;

function measuringStage(): HTMLElement {
  if (stage?.isConnected)
    return stage;
  const wrap = document.createElement("div");
  wrap.setAttribute("aria-hidden", "true");
  wrap.style.cssText = "position:fixed;left:-30000px;top:0;width:1920px;height:1080px;visibility:hidden;pointer-events:none;overflow:hidden";
  stage = document.createElement("div");
  stage.className = "projection-stage";
  stage.style.cssText = "width:1920px;height:1080px";
  wrap.appendChild(stage);
  document.body.appendChild(wrap);
  return stage;
}

// Measuring is synchronous DOM work on a single stage: one at a time.
let queue: Promise<unknown> = Promise.resolve();
function measured<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

/**
 * Splits a text page into as many screens as it needs: the title and
 * reference only on the first one, the eyebrow on all of them.
 */
const hasList = (html: string) => html.includes("class=\"md-list\"");

/** The body of a screen with two columns: `.md-col`, each with its own HTML. */
function columnsHtml(left: string, right: string, parts?: PartsVariant): string {
  // In parts, only the side that has a list.
  const column = (html: string) => `<div class="md-col${hasList(html)
    ? partsClass(parts)
    : ""}">${html}</div>`;
  return `${column(left)}${column(right)}`;
}

/** Pieces into screens; `column`: those of one column of a two-column body (0, 1). */
async function paginatePage(base: PageScreen, pieces: PageItem[], font: string, column?: number, parts?: PartsVariant): Promise<PageItem[][]> {
  return measured(async () => {
    const el = measuringStage();
    el.style.setProperty("--proj-font", font);
    el.innerHTML = renderPage(base, column === undefined
      ? ""
      : columnsHtml("", ""));
    await document.fonts?.load(`600 ${Math.round(PAGE_BODY_PX * base.scale)}px ${font}`).catch(() => {});
    await document.fonts?.ready;
    const body = column === undefined
      ? el.querySelector<HTMLElement>(".page-body")!
      : el.querySelectorAll<HTMLElement>(".page-body > .md-col")[column]!;
    if (column !== undefined && parts && pieces.some(p => hasList(p.html)))
      body.className += partsClass(parts);
    const title = el.querySelector<HTMLElement>(".page-title");
    const reference = el.querySelector<HTMLElement>(".page-reference");
    const pages = paginate(body, pieces, (n) => {
      for (const node of [title, reference]) {
        if (node) {
          node.style.display = n === 0
            ? ""
            : "none";
        }
      }
    });
    el.innerHTML = "";
    return pages;
  });
}

/** Hand-made breaks over the natural ones. */
function withBreaks(pieces: PageItem[], breaks: Record<string, boolean> | undefined): PageItem[] {
  if (!breaks)
    return pieces;
  return pieces.map(p => p.id in breaks
    ? { ...p, breakBefore: breaks[p.id]! }
    : p);
}

function plainStart(html: string): string {
  const text = html.replace(/<sup>[^<]*<\/sup>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const words = text.split(" ").slice(0, 6).join(" ");
  return words.length < text.length
    ? `${words}…`
    : words;
}

/** Manager data of a paginated screen: its key, and where it can be joined or cut. */
function pageMeta(page: PageItem[], i: number) {
  const first = page[0];
  return {
    key: first
      ? `p:${first.key}`
      : `p${i}`,
    joinId: i > 0 && first && first.part === 0 && first.breakBefore
      ? first.id
      : undefined,
    cuts: page.slice(1).filter(p => p.part === 0).map(p => ({
      id: p.id,
      label: plainStart(p.html),
    })),
  };
}

// ------------------------------------------------------------ hymn sizes
// A hymn's screens with as many lines get the same size: the smallest that
// fits all of them (the longest line decides it), so the letters do not
// change size from one stanza to the next. Measured on the same stage as
// ProjectionSlide (its .projection-area and .projection-lyric).

// Its own stage: the pages' one is used across awaits (paginatePage), and
// measuring a hymn there in between would wipe what it is measuring.
let lyricStageEl: HTMLElement | null = null;
function lyricStage(): HTMLElement {
  if (lyricStageEl?.isConnected)
    return lyricStageEl;
  const wrap = document.createElement("div");
  wrap.setAttribute("aria-hidden", "true");
  wrap.style.cssText = "position:fixed;left:-30000px;top:0;width:1920px;height:1080px;visibility:hidden;pointer-events:none;overflow:hidden";
  lyricStageEl = document.createElement("div");
  lyricStageEl.className = "projection-stage";
  lyricStageEl.style.cssText = "position:relative;width:1920px;height:1080px";
  wrap.appendChild(lyricStageEl);
  document.body.appendChild(wrap);
  return lyricStageEl;
}

const LYRIC_MIN_PX = 28;
const LYRIC_MAX_PX = 112;
const fittedCache = new Map<string, { px: number; lines: number }>();

function fittedLyric(html: string, font: string): { px: number; lines: number } {
  const key = `${font}|${html}`;
  const cached = fittedCache.get(key);
  if (cached)
    return cached;
  const el = lyricStage();
  el.style.setProperty("--proj-font", font);
  el.innerHTML = `<div class="projection-area"><div class="projection-lyric">${html}</div></div>`;
  const area = el.firstElementChild as HTMLElement;
  const lyric = area.firstElementChild as HTMLElement;
  const fits = (px: number) => {
    lyric.style.fontSize = `${px}px`;
    return lyric.offsetWidth <= area.clientWidth && lyric.offsetHeight <= area.clientHeight;
  };
  let lo = LYRIC_MIN_PX;
  let hi = LYRIC_MAX_PX;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid))
      lo = mid;
    else
      hi = mid;
  }
  const px = fits(hi)
    ? hi
    : lo;
  // Lines: each paragraph, each line break inside one, each table row.
  const lines = (html.match(/<p[\s>]/gi)?.length ?? 0) + (html.match(/<br\s*\/?>/gi)?.length ?? 0) + (html.match(/<tr[\s>]/gi)?.length ?? 0);
  el.innerHTML = "";
  const result = { px, lines };
  // Kept only once the web fonts are in: their metrics decide the size.
  if (document.fonts?.status === "loaded")
    fittedCache.set(key, result);
  return result;
}

/** Per slide, the smallest size among the hymn's slides with as many lines. */
function uniformSizes(htmls: string[], font: string): number[] {
  const measured = htmls.map(h => fittedLyric(h, font));
  const smallest = new Map<number, number>();
  for (const m of measured)
    smallest.set(m.lines, Math.min(smallest.get(m.lines) ?? Infinity, m.px));
  return measured.map(m => smallest.get(m.lines)!);
}

// ------------------------------------------------------------ per kind

/** `prefix` keeps a moment's extra pages apart from its own (keys and break ids). */
async function screenPages(item: ScreenItem, theme: ProjectionTheme, prefix = ""): Promise<Natural["screens"]> {
  const logo = item.layout === "logo";
  const base: PageScreen = {
    type: "page",
    layout: item.layout,
    eyebrow: item.eyebrow.trim(),
    // The logo screen is the church's: its name under the logo.
    title: item.title.trim() || (logo
      ? theme.churchName
      : ""),
    reference: item.reference.trim(),
    html: "",
    footer: logo
      ? ""
      : theme.churchName,
    counter: "",
    scale: item.scale ?? 1,
    mediaId: logo
      ? theme.logoId
      : item.mediaId,
    align: item.align,
    styles: item.styles,
  };
  // An announcement made from a template: its body from its fields.
  const pieces = item.notice
    ? noticePieces(item.notice, `${item.id}:${prefix}`)
    : item.layout === "text" && item.body.trim()
      ? textPieces(item.body, `${item.id}:${prefix}`)
      : [];
  if (!pieces.length) {
    return [
      { key: `${prefix}p0`, screen: base, natural: 0 },
    ];
  }
  if (item.notice)
    base.notice = item.notice.kind;
  const font = resolveLook(theme, item).font;
  const pages = await paginatePage(base, withBreaks(pieces, item.breaks), font);
  return pages.map((page, i) => ({
    ...pageMeta(page, i),
    natural: i,
    screen: {
      ...base,
      title: i === 0
        ? base.title
        : "",
      reference: i === 0
        ? base.reference
        : "",
      html: page.map(p => p.html).join(""),
    },
  }));
}

/**
 * A Markdown talk: each slide a designed page (title, quote or text), its
 * text paginated like any other when it does not fit. Slides hidden in the
 * text (`hide: true`) are left out; keys go by the slide's place in the text.
 */
/** A piece that is on the screen but not seen yet (it comes with a later click). */
function unseen(html: string): string {
  return marked(html, "data-later");
}

/** Its first tag with an attribute more (or wrapped in a div with it). */
function marked(html: string, attribute: string): string {
  return /^\s*<[a-z]/i.test(html)
    ? html.replace(/^(\s*<[a-z][\w-]*)/i, `$1 ${attribute}`)
    : `<div ${attribute}>${html}</div>`;
}

async function markdownPages(item: MarkdownItem, theme: ProjectionTheme): Promise<Natural["screens"]> {
  const font = resolveLook(theme, item).font;
  const screens: Natural["screens"] = [];
  const deck = parseDeck(item.markdown);
  for (const slide of deck.slides) {
    if (slide.meta.hide === true || slide.meta.disabled === true)
      continue;
    const page = slidePage(slide, `${item.id}:s${slide.index}:`, deck.head);
    // Its plate and its ornaments, by what it is.
    const dressed = dressSlide(page, slide.meta, deck.head, slide.index === deck.slides[0]?.index, item.background ?? theme.background);
    page.background ??= dressed.background;
    const base: PageScreen = {
      type: "page",
      layout: page.layout,
      eyebrow: page.eyebrow,
      title: page.title,
      reference: page.reference,
      html: "",
      footer: theme.churchName,
      counter: "",
      scale: item.scale ?? 1,
      align: page.align,
      ...(page.heading
        ? { heading: page.heading }
        : {}),
      ...(page.styles
        ? {
            styles: Object.fromEntries(Object.entries(page.styles).map(([line, style]) => [
              line,
              toFieldStyle(style),
            ])),
          }
        : {}),
      ...(page.mediaId
        ? { mediaId: page.mediaId }
        : {}),
      ...(page.gallery
        ? { gallery: page.gallery }
        : {}),
      ...(page.background
        ? { background: page.background }
        : {}),
      ...(dressed.dress
        ? { dress: dressed.dress }
        : {}),
      ...(slide.notes
        ? { notes: slide.notes }
        : {}),
      ...(page.animate
        ? { reveal: page.animate }
        : {}),
      ...(page.variant
        ? { variant: page.variant }
        : {}),
    };
    // Diagrams drawn in the colours of this slide's background.
    const look = resolveLook(theme, { ...item, background: page.background ?? item.background });
    page.pieces = await drawDiagrams(page.pieces, look);
    if (page.columns)
      page.columns = [await drawDiagrams(page.columns[0], look), await drawDiagrams(page.columns[1], look)];
    const columns = page.columns;
    if (page.layout !== "text" || (!page.pieces.length && !columns?.some(c => c.length))) {
      screens.push({ key: `s${slide.index}`, screen: base, natural: 0 });
      continue;
    }
    // Two columns: each paginates on its own, side by side; the screens are
    // as many as the longer one needs.
    const sides = columns
      ? await Promise.all(columns.map((c, n) => paginatePage({ ...base, columns: true }, withBreaks(c, item.breaks), font, n, page.parts)))
      : null;
    const pages = sides
      ? Array.from({
          length: Math.max(...sides.map(s => s.length)),
        }, (_, i) => [sides[0]![i] ?? [], sides[1]![i] ?? []])
      : (await paginatePage(base, withBreaks(page.pieces, item.breaks), font)).map(p => [p]);
    // What comes with this very click is marked: it alone appears with
    // the slide's animation (`animate:`), the rest is already there.
    const show = (p: PageItem[], step: number) => p.map(piece => (piece.step ?? 0) > step
      ? unseen(piece.html)
      : step && piece.step === step
        ? marked(piece.html, "data-reveal")
        : piece.html).join("");
    pages.forEach((parts, i) => {
      const p = parts.flat();
      // One screen for each click on it (<v-click>): what comes later is
      // there, unseen, so the text does not move when it appears. The
      // slide's first screen is before any click, as in Slidev; one that
      // goes on starts with what is already seen.
      const steps = [
        ...new Set([
          ...(i === 0
            ? [0]
            : []),
          ...p.map(piece => piece.step ?? 0),
        ]),
      ].sort((a, b) => a - b);
      // Columns: a new screen can be started in either, after its first piece.
      const meta = sides
        ? {
            ...pageMeta(p, i),
            cuts: parts.flatMap(c => pageMeta(c, i).cuts),
          }
        : pageMeta(p, i);
      steps.forEach((step, j) => screens.push({
        ...(j === 0
          ? meta
          : { key: `${meta.key}@${step}` }),
        natural: 0,
        screen: {
          ...base,
          ...(sides
            ? { columns: true }
            : {}),
          title: i === 0
            ? base.title
            : "",
          html: sides
            ? columnsHtml(show(parts[0]!, step), show(parts[1]!, step), page.parts)
            : show(p, step),
        },
      }));
    });
  }
  return screens.map((s, i) => ({ ...s, natural: i }));
}

/** Passages given with the service (a shared program): no Bible is read. */
type Passages = Record<string, SharedPassage> | undefined;

async function readPassage(item: ReadingItem, given: Passages): Promise<{ label: string; version: string; verses: VerseRow[] } | null> {
  if (given) {
    const shared = given[passageKey(item.reference, item.versionId || undefined)];
    if (!shared)
      throw new Error(`«${item.reference}» no vino con el programa.`);
    return shared;
  }
  const bible = useBibleStore();
  const passage = await bible.passage(item.reference, item.versionId || undefined);
  return passage
    ? {
        label: passage.label,
        version: bible.versions.find(v => v.id === passage.versionId)?.label ?? "",
        verses: passage.verses,
      }
    : null;
}

async function readingPages(item: ReadingItem, theme: ProjectionTheme, prefix = "", given?: Passages): Promise<Natural> {
  const passage = await readPassage(item, given);
  if (!passage || !passage.verses.length) {
    throw new Error(item.reference.trim()
      ? `No reconozco la cita «${item.reference}».`
      : "Elige la cita.");
  }
  const version = passage.version;
  const base: PageScreen = {
    type: "page",
    layout: "text",
    eyebrow: passage.label,
    title: "",
    reference: "",
    html: "",
    footer: version,
    counter: "",
    scale: item.scale ?? 1,
  };
  const pages = await paginatePage(base, withBreaks(versePieces(passage.verses, item.mode === "verse", prefix), item.breaks), resolveLook(theme, item).font);
  const first = passage.verses[0]!;
  return {
    label: passage.label,
    screens: pages.map((page, i) => {
      const html = page.map(p => p.html).join("");
      // The verses on this screen, for its eyebrow ("Salmos 46:2-3").
      const numbers = html.match(/data-v="(\d+)"/g)?.map(m => Number(m.slice(8, -1))) ?? [];
      const lo = Math.min(...numbers);
      const hi = Math.max(...numbers);
      const chapter = passage.verses.find(v => v.verse === lo)?.chapter ?? first.chapter;
      return {
        ...pageMeta(page, i),
        natural: i,
        screen: {
          ...base,
          eyebrow: numbers.length
            ? `${first.bookName} ${chapter}:${lo}${hi > lo
              ? `-${hi}`
              : ""}`
            : passage.label,
          html,
        },
      };
    }),
  };
}

/**
 * A moment's screens: its own, then each of its parts, in order. A passage
 * that cannot be read is left out and reported, so one wrong reference does
 * not take the Lord's supper off the screen.
 */
async function momentPages(item: ScreenItem, theme: ProjectionTheme, given?: Passages): Promise<Omit<Natural, "label">> {
  const screens: Natural["screens"] = [
    ...await screenPages(item, theme),
  ];
  const partErrors: Record<string, string> = {};
  for (const part of item.parts ?? []) {
    const prefix = `${part.id}:`;
    try {
      const pages = part.kind === "reading"
        ? (await readingPages(partAsReading(item, part), theme, prefix, given)).screens
        : await screenPages(partAsScreen(item, part), theme, prefix);
      screens.push(...pages);
    }
    catch (err) {
      partErrors[part.id] = err instanceof Error
        ? err.message
        : String(err);
    }
  }
  return {
    screens: screens.map((s, i) => ({ ...s, natural: i })),
    partErrors: Object.keys(partErrors).length
      ? partErrors
      : undefined,
  };
}

/** A moment's passage as a reading of the moment (its size, look and breaks). */
function partAsReading(item: ScreenItem, part: Extract<MomentPart, { kind: "reading" }>): ReadingItem {
  return {
    id: item.id,
    kind: "reading",
    reference: part.reference,
    versionId: part.versionId,
    mode: part.mode,
    scale: item.scale,
    background: item.background,
    breaks: item.breaks,
  };
}

function partAsScreen(item: ScreenItem, part: Extract<MomentPart, { kind: "text" }>): ScreenItem {
  return {
    id: item.id,
    kind: "screen",
    layout: part.layout,
    eyebrow: part.eyebrow,
    title: part.title,
    body: part.body,
    reference: part.reference,
    scale: item.scale,
    background: item.background,
    breaks: item.breaks,
  };
}

// ------------------------------------------------------------ order and hidden

/**
 * Order chosen by dragging (SúperBiblia's orderSlideKeys): saved keys in
 * their order; keys not saved (the text re-flowed) right after the screen
 * that precedes them, so they do not jump to the end.
 */
export function orderKeys(keys: string[], order: readonly string[] | undefined): string[] {
  if (!order?.length)
    return keys;
  const rank = new Map(order.map((key, i) => [key, i]));
  let last = -1;
  let extra = 0;
  const ranked = keys.map((key, natural) => {
    const known = rank.get(key);
    if (known !== undefined) {
      last = known;
      extra = 0;
      return { key, rank: known, natural };
    }
    extra++;
    return { key, rank: last + extra / (keys.length + 1), natural };
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.natural - b.natural).map(r => r.key);
}

function arrange(item: CultoItem, natural: Natural["screens"], theme: ProjectionTheme): Pick<ItemScreens, "all" | "screens" | "keys"> {
  // The church's look, resolved for this element, travels with each screen.
  const look = resolveLook(theme, item);
  natural = natural.map(s => s.screen.type === "image"
    ? s
    : {
        ...s,
        // A screen with a background of its own (a Markdown slide's) is looked at with it.
        screen: {
          ...s.screen,
          look: s.screen.type === "page" && s.screen.background
            ? resolveLook(theme, { ...item, background: s.screen.background })
            : look,
        },
      });
  const byKey = new Map(natural.map(s => [s.key, s]));
  const hidden = new Set(item.hidden ?? []);
  const all = orderKeys(natural.map(s => s.key), item.screenOrder)
    .map(key => ({
      ...byKey.get(key)!,
      hidden: hidden.has(key),
    }));
  const visible = all.filter(s => !s.hidden);
  // "2 / 4" counts what is projected, in its order.
  const screens = visible.map((s, i) => s.screen.type === "page" && visible.length > 1 && natural.length > 1
    ? { ...s.screen, counter: `${i + 1} / ${visible.length}` }
    : s.screen);
  return {
    all,
    screens,
    keys: visible.map(s => s.key),
  };
}

// ------------------------------------------------------------ composable

/** What changes the measured screens (not the order, the hidden ones or the notes). */
function signature(item: CultoItem, theme: ProjectionTheme): string {
  const { notes: _n, inserted: _i, screenOrder: _o, hidden: _h, background: _b, ...rest } = item;
  // The letter changes how much fits; the name and logo appear on screens.
  return JSON.stringify([
    rest,
    theme.font,
    theme.churchName,
    theme.logoId,
  ]);
}

/**
 * The screens of each element of a service, recomputed only for the
 * elements that change. Hymns come from the songbook already loaded; pages
 * and readings are paginated at projection size. Hand-made order and
 * hidden screens are applied on top, without measuring again.
 */
export function useCultoScreens(items: MaybeRefOrGetter<CultoItem[]>, options: {
  /** Another church's look (a shared program); none: this device's. */
  theme?: MaybeRefOrGetter<ProjectionTheme>;
  /** The readings' text, given (a shared program); none: read from the Bible. */
  passages?: MaybeRefOrGetter<Passages>;
  /** The service's sections, which give their background (a shared program's items already have it). */
  sections?: MaybeRefOrGetter<CultoSection[] | undefined>;
  /** The whole service, when `items` is only the one being looked at. */
  among?: MaybeRefOrGetter<CultoItem[] | undefined>;
} = {}) {
  const songStore = useSongStore();
  const songbookStore = useSongbookStore();
  const presentation = usePresentationStore();
  const { songs } = storeToRefs(songStore);
  const { currentId: songbookId, manifest } = storeToRefs(songbookStore);
  const { theme: ownTheme } = storeToRefs(useCultoStore());
  const theme = computed(() => options.theme
    ? toValue(options.theme)
    : ownTheme.value);
  // The hymn sizes are measured again once the web fonts are in.
  const fontsTick = ref(0);
  if (import.meta.client) {
    document.fonts?.ready.then(() => fontsTick.value++);
    document.fonts?.addEventListener?.("loadingdone", () => fontsTick.value++);
  }

  // Measured results by item id, valid while the signature matches.
  const done = shallowRef(new Map<string, { sig: string; result: Natural | { error: string } }>());
  const pending = new Set<string>();

  function setResult(id: string, sig: string, result: Natural | { error: string }) {
    const next = new Map(done.value);
    next.set(id, { sig, result });
    done.value = next;
  }

  function labelOf(item: CultoItem): string {
    if (item.kind === "screen")
      return item.title.trim() || item.eyebrow.trim() || SCREEN_LAYOUT_LABELS[item.layout];
    if (item.kind === "reading")
      return item.reference;
    if (item.kind === "slides" || item.kind === "markdown")
      return item.title.trim() || "Presentación";
    return item.songId
      ? `Himno ${item.songId}`
      : "Himno por elegir";
  }

  function failed(item: CultoItem, error: string, label = labelOf(item)): ItemScreens {
    return {
      item,
      label,
      status: "error",
      error,
      all: [],
      screens: [],
      keys: [],
    };
  }

  function hymnScreens(item: Extract<CultoItem, { kind: "hymn" }>): ItemScreens {
    // A template's hymn, still without its number.
    if (!item.songId)
      return failed(item, "Elige el himno.");
    // Another songbook than the one in Ajustes: read on the side.
    const other = item.songbookId !== songbookId.value;
    const meta = manifest.value.find(s => s.id === item.songbookId);
    let list: Song[] = songs.value;
    if (other) {
      const result = manifest.value.length
        ? songsOf(item.songbookId, meta?.file)
        : undefined;
      if (result instanceof Error)
        return failed(item, `No se pudo leer el himnario ${meta?.name ?? item.songbookId}.`);
      if (!result) {
        return {
          item,
          label: labelOf(item),
          status: "loading",
          all: [],
          screens: [],
          keys: [],
        };
      }
      list = result;
    }
    const song = list[item.songId - 1];
    if (!song) {
      return list.length
        ? failed(item, `No hay himno ${item.songId} en este himnario.`)
        : {
            item,
            label: labelOf(item),
            status: "loading",
            all: [],
            screens: [],
            keys: [],
          };
    }
    const scale = item.scale ?? presentation.scaleFor(song.songId);
    const slides = buildSlides(song);
    void fontsTick.value;
    const sizes = import.meta.client
      ? uniformSizes(slides.map(sl => sl.html), resolveLook(theme.value, item).font)
      : [];
    const natural = slides.map((slide, i) => ({
      key: `s${i}`,
      natural: i,
      screen: {
        type: "lyric" as const,
        slide,
        number: song.songId,
        title: song.title,
        scale,
        size: sizes[i],
      },
    }));
    return {
      item,
      label: other
        ? `${song.songId} · ${song.title} (${meta?.name ?? item.songbookId})`
        : `${song.songId} · ${song.title}`,
      status: "ready",
      ...arrange(item, natural, theme.value),
    };
  }

  function slidesScreens(item: Extract<CultoItem, { kind: "slides" }>): ItemScreens {
    const natural = item.pages.map((mediaId, i) => ({
      key: `m:${mediaId}`,
      natural: i,
      screen: { type: "image" as const, mediaId },
    }));
    return {
      item,
      label: labelOf(item),
      status: "ready",
      ...arrange(item, natural, theme.value),
    };
  }

  function compute(item: Extract<CultoItem, { kind: "reading" | "screen" | "markdown" }>, sig: string) {
    if (pending.has(sig))
      return;
    pending.add(sig);
    const run: Promise<Natural> = item.kind === "reading"
      ? readingPages(item, theme.value, "", toValue(options.passages))
      : item.kind === "markdown"
        ? markdownPages(item, theme.value).then(screens => ({
            label: labelOf(item),
            screens,
          }))
        : momentPages(item, theme.value, toValue(options.passages)).then(result => ({
            label: labelOf(item),
            ...result,
          }));
    run
      .then(result => setResult(item.id, sig, result))
      .catch(err => setResult(item.id, sig, {
        error: err instanceof Error
          ? err.message
          : String(err),
      }))
      .finally(() => pending.delete(sig));
  }

  function fromResult(item: CultoItem, result: Natural | { error: string }, status: ItemScreens["status"]): ItemScreens {
    if ("error" in result) {
      return status === "loading"
        ? {
            item,
            label: labelOf(item),
            status,
            all: [],
            screens: [],
            keys: [],
          }
        : failed(item, result.error);
    }
    return {
      item,
      label: result.label,
      status,
      partErrors: result.partErrors,
      ...arrange(item, result.screens, theme.value),
    };
  }

  /** With its section's background where it has none; the entry keeps the element as it is saved. */
  const entries = computed<ItemScreens[]>(() => {
    const list = toValue(items);
    const given = inheritedBackgrounds(toValue(options.among) ?? list, toValue(options.sections), theme.value.background);
    return list.map((item) => {
      const inherited = given.get(item.id);
      return inherited
        ? {
            ...screensOf({ ...item, background: item.background ?? inherited }),
            item,
            inherited,
          }
        : screensOf(item);
    });
  });

  function screensOf(item: CultoItem): ItemScreens {
    if (item.kind === "hymn")
      return hymnScreens(item);
    if (item.kind === "slides")
      return slidesScreens(item);
    const sig = signature(item, theme.value);
    const cached = done.value.get(item.id);
    if (cached?.sig === sig)
      return fromResult(item, cached.result, "ready");
    if (import.meta.client)
      compute(item, sig);
    // While it re-flows, keep showing the previous screens.
    return cached
      ? fromResult(item, cached.result, "loading")
      : {
          item,
          label: labelOf(item),
          status: "loading" as const,
          all: [],
          screens: [],
          keys: [],
        };
  }

  const flat = computed<FlatScreen[]>(() => entries.value.flatMap((entry, itemIndex) =>
    entry.screens.map((screen, index) => ({
      key: `${entry.item.id}:${entry.keys[index]}`,
      itemId: entry.item.id,
      itemIndex,
      index,
      screenKey: entry.keys[index]!,
      screen,
    })),
  ));

  return { entries, flat };
}
