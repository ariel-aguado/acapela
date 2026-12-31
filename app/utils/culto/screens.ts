import type { Slide } from "~/utils/slides";
import type { VerseRow } from "~~/lib/bible";
import type { Background, FieldStyle, Look, NoticeKind, PageVariant, PartsVariant, RevealKind, ScreenLayout, TextAlign, TextField } from "~~/lib/culto";

import { PARTS_VARIANTS, PROJECTION_FONTS } from "~~/lib/culto";

import type { PageItem } from "./paginate";

import { GALLERY, galleryUrl } from "./backgrounds";

/**
 * One projected screen: what travels to the projector window and what the
 * console shows. Already laid out (a page's body is the HTML that fitted),
 * so the projector only draws.
 */
export type Screen
  = | {
    type: "lyric";
    slide: Slide;
    number: number;
    title: string;
    scale: number;
    /**
     * The lyric's size before `scale`, the same for all the hymn's screens
     * with as many lines (see useCultoScreens); none: fitted on its own.
     */
    size?: number;
    look?: Look;
  }
  | {
    type: "page";
    layout: ScreenLayout;
    eyebrow: string;
    title: string;
    reference: string;
    /** Body HTML of this screen (text layout). */
    html: string;
    /** Bottom left ("Reina-Valera 1960", the church's name). */
    footer: string;
    /** Bottom right ("2 / 4"), empty for a single screen. */
    counter: string;
    scale: number;
    /** The picture of the image and logo layouts. */
    mediaId?: string;
    /** The picture of the image layout, from Acapela's gallery (a Markdown slide's `image: <name>`). */
    gallery?: string;
    /** Chosen alignment of the text; none: the layout's own. */
    align?: TextAlign;
    /** Where the title of a text page goes (a Markdown slide's `heading:`); none: at the top, with the text's alignment. */
    heading?: "top" | "middle";
    /** A style of their own for some of the texts. */
    styles?: Partial<Record<TextField, FieldStyle>>;
    /** For whoever leads, while it is on air (a Markdown slide's); never drawn. */
    notes?: string;
    /** The body is two columns, each a `.md-col` (a Markdown slide's two-cols). */
    columns?: boolean;
    /** A background of its own, over its element's (a Markdown slide's `background:`). */
    background?: Background;
    /** Made from an announcement template: its kind, for its look (.page--nt-<kind>). */
    notice?: NoticeKind;
    /** How what comes with a click (<v-click>) appears; none: rising (a Markdown slide's `animate:`). */
    reveal?: RevealKind;
    /** Its own look within the layout (a Markdown slide's `layout: fact`…). */
    variant?: PageVariant;
    /** Its ornaments: the family of colours and the kind of slide (plates.ts). */
    dress?: string;
    /** Words highlighted live, on air (withMarks). */
    marks?: string[];
    /** Words of the body already read aloud, in colour (read-words.ts). */
    read?: number;
    look?: Look;
  }
  | {
    /** A slide brought from a PDF or an image, shown as it is. */
    type: "image";
    mediaId: string;
  };

/** Letter size of a page's body at scale 1, on the 1920×1080 stage. */
export const PAGE_BODY_PX = 62;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * The markup of a page on the stage. The same string is used to draw it and
 * to measure it while paginating, so what was measured is what is shown.
 */
const SELF: Record<TextAlign, string> = { start: "flex-start", center: "center", end: "flex-end" };

/** The inline style of a text with a style of its own (alignment, size). */
function fieldStyle(style: FieldStyle | undefined): string {
  if (!style)
    return "";
  const css: string[] = [];
  if (style.align)
    css.push(`text-align:${style.align}`, `align-self:${SELF[style.align]}`);
  if (style.scale && style.scale !== 1)
    css.push(`zoom:${style.scale}`);
  const font = style.font && PROJECTION_FONTS.find(f => f.id === style.font)?.css;
  if (font)
    css.push(`font-family:${font.replaceAll("\"", "'")}`);
  // Only a colour that is one: a hex or the theme's accent (never other CSS).
  if (style.color && /^(?:#[0-9a-f]{6}|var\(--proj-accent, #[0-9a-f]{6}\))$/i.test(style.color))
    css.push(`color:${style.color}`);
  return css.length
    ? ` style="${css.join(";")}"`
    : "";
}

/** The class of a body, or of one of its columns, whose lists are drawn in parts (steps, cards…). */
export function partsClass(parts: PartsVariant | undefined): string {
  return parts
    ? ` pt pt-${parts}`
    : "";
}

export function renderPage(screen: Extract<Screen, { type: "page" }>, body = screen.html): string {
  const align = screen.align
    ? ` page--align-${screen.align}`
    : "";
  const heading = screen.heading
    ? ` page--heading-${screen.heading}`
    : "";
  const notice = screen.notice
    ? ` page--nt page--nt-${screen.notice}`
    : "";
  const reveal = screen.reveal
    ? ` page--reveal-${screen.reveal}`
    : "";
  const variant = screen.variant
    ? ` page--v-${screen.variant}`
    : "";
  const [family, kind] = screen.dress?.split(" ") ?? [];
  const dress = family && kind
    ? ` page--dress dress-${family} dress-k-${kind}`
    : "";
  const mark = (html: string) => markWords(html, screen.marks);
  const parts = [`<div class="page page--${screen.layout}${align}${heading}${notice}${reveal}${variant}${dress}" style="--page-body:${Math.round(PAGE_BODY_PX * screen.scale)}px">`];
  if (screen.eyebrow)
    parts.push(`<p class="page-eyebrow"${fieldStyle(screen.styles?.eyebrow)}>${mark(escapeHtml(screen.eyebrow))}</p>`);
  parts.push(`<div class="page-main">`);
  if (screen.layout === "logo" && screen.mediaId)
    parts.push(`<img class="page-logo" data-media="${escapeHtml(screen.mediaId)}" alt="">`);
  if (screen.title)
    parts.push(`<h2 class="page-title"${fieldStyle(screen.styles?.title)}>${mark(escapeHtml(screen.title))}</h2>`);
  if (screen.reference)
    parts.push(`<p class="page-reference"${fieldStyle(screen.styles?.reference)}>${mark(escapeHtml(screen.reference))}</p>`);
  if (screen.layout === "text") {
    parts.push(`<div class="page-body${screen.columns
      ? " page-body--cols"
      : partsClass(PARTS_VARIANTS.find(v => v === screen.variant))}"${fieldStyle(screen.styles?.body)}>${mark(body)}</div>`);
  }
  if (screen.layout === "image" && screen.mediaId)
    parts.push(`<img class="page-media" data-media="${escapeHtml(screen.mediaId)}" alt="">`);
  else if (screen.layout === "image" && screen.gallery && GALLERY.some(g => g.id === screen.gallery))
    parts.push(`<img class="page-media" src="${galleryUrl(screen.gallery)}" alt="">`);
  parts.push(`</div>`);
  if (screen.footer || screen.counter)
    parts.push(`<p class="page-footer"><span>${escapeHtml(screen.footer)}</span><span>${escapeHtml(screen.counter)}</span></p>`);
  parts.push(`</div>`);
  return parts.join("");
}

/**
 * Words of a screen's HTML wrapped in <mark class="live-mark"> (its text,
 * never inside a tag): what the operator highlights live. Whole words, in
 * capitals or not.
 */
export function markWords(html: string, words: string[] | undefined): string {
  if (!words?.length)
    return html;
  const alternatives = words
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const find = new RegExp(`(?<![\\p{L}\\p{N}])(${alternatives})(?![\\p{L}\\p{N}])`, "giu");
  return html
    .split(/(<[^>]*>)/)
    .map(part => part.startsWith("<")
      ? part
      : part.replace(find, "<mark class=\"live-mark\">$1</mark>"))
    .join("");
}

/** The screen with these words highlighted (a hymn's verse or a page). */
export function withMarks(screen: Screen | null, words: string[]): Screen | null {
  if (!screen || !words.length)
    return screen;
  if (screen.type === "lyric") {
    return {
      ...screen,
      slide: {
        ...screen.slide,
        html: markWords(screen.slide.html, words),
      },
    };
  }
  if (screen.type === "page")
    return { ...screen, marks: words };
  return screen;
}

/** The word at a point of the screen (where the operator touched), or null. */
export function wordAtPoint(x: number, y: number): string | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  let node: Node | undefined;
  let offset = 0;
  if (doc.caretPositionFromPoint) {
    const at = doc.caretPositionFromPoint(x, y);
    node = at?.offsetNode;
    offset = at?.offset ?? 0;
  }
  else {
    const range = document.caretRangeFromPoint?.(x, y);
    node = range?.startContainer;
    offset = range?.startOffset ?? 0;
  }
  const text = node?.nodeType === Node.TEXT_NODE
    ? node.textContent ?? ""
    : "";
  const letter = /[\p{L}\p{N}]/u;
  let start = offset;
  let end = offset;
  while (start > 0 && letter.test(text[start - 1]!))
    start--;
  while (end < text.length && letter.test(text[end]!))
    end++;
  return text.slice(start, end) || null;
}

/** Sentences of a text, keeping their punctuation; a long sentence may still be one piece. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.;:!?»"”)])\s+(?=\S)/u)
    .map(s => s.trim())
    .filter(Boolean);
}

/** Pieces for free text: one per paragraph (blank line), split by lines or sentences. */
export function textPieces(text: string, idPrefix: string): PageItem[] {
  const paragraphs = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  return paragraphs.map((paragraph, i) => {
    const lines = paragraph.split("\n").map(l => l.trim()).filter(Boolean);
    // Several lines (a list, an agenda): the lines are the pieces and keep
    // their breaks. A single line: its sentences.
    const split = lines.length > 1
      ? lines.map((l, j) => escapeHtml(l) + (j < lines.length - 1
          ? "<br>"
          : ""))
      : splitSentences(paragraph).map(escapeHtml);
    const render = (inner: string, continued: boolean) => `<p${continued
      ? " class=\"cont\""
      : ""}>${inner}</p>`;
    return {
      id: `${idPrefix}${i}`,
      key: `${idPrefix}${i}`,
      html: render(split.join(" "), false),
      keepNext: false,
      breakBefore: false,
      split: split.length > 1
        ? split
        : null,
      part: 0,
      render,
    };
  });
}

/**
 * Pieces for Bible verses: one per verse, kept whole on a screen (a verse is
 * not cut to fill the end of one). One too long for a whole screen is split
 * by sentences, and its continuation keeps the number ("¹⁶ …"), so no screen
 * starts with text whose verse cannot be told. `idPrefix` keeps them apart when one element has
 * several passages (a moment's).
 */
export function versePieces(verses: VerseRow[], oneEach: boolean, idPrefix = ""): PageItem[] {
  return verses
    .filter(v => v.text.trim())
    .map((v, i) => {
      const text = v.text.replace(/\s+/g, " ").trim();
      const split = splitSentences(text).map(escapeHtml);
      const number = v.verseRangeEnd
        ? `${v.verse}-${v.verseRangeEnd}`
        : String(v.verse);
      const render = (inner: string, continued: boolean) => continued
        ? `<p class="cont" data-v="${v.verse}"><sup>${number}</sup>…${inner}</p>`
        : `<p data-v="${v.verse}"><sup>${number}</sup>${inner}</p>`;
      return {
        id: `${idPrefix}v${v.chapter}:${v.verse}`,
        key: `${idPrefix}v${v.chapter}:${v.verse}`,
        html: render(split.join(" "), false),
        keepNext: false,
        keepWhole: true,
        breakBefore: oneEach && i > 0,
        split: split.length > 1
          ? split
          : null,
        part: 0,
        render,
      };
    });
}
