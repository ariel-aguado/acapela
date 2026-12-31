import type { Token, Tokens } from "marked";

import { Marked } from "marked";

import type { Background, PageVariant, PartsVariant, RevealKind, ScreenLayout, TextAlign } from "~~/lib/culto";

import { PARTS_VARIANTS, REVEAL_KINDS } from "~~/lib/culto";

import type { LineStyle, StyleLine } from "./line-style";
import type { PageItem } from "./paginate";

import { galleryByName, galleryName, galleryUrl } from "./backgrounds";
import { diagramPlaceholder } from "./diagram";
import { slideLineStyles, STYLE_KEYS } from "./line-style";
import { escapeHtml } from "./screens";

// Slides written in Markdown, as in Slidev (sli.dev): the whole talk in one
// text, each slide after a line with only «---». A slide can start with a
// few «key: value» lines between two «---» (its frontmatter), and the last
// <!-- comment --> of a slide is the note for whoever leads, never shown.
// Each slide becomes one of Acapela's designed pages (title, quote or text),
// so it is drawn, paginated, shared and projected like any other screen,
// with the church's look. Only what a congregation needs is taken: no Vue
// components, code highlighting or formulas; of raw HTML, only its
// text; <v-click> and <v-clicks>, as one more screen for each click;
// ```mermaid diagrams, drawn in the church's colours.

export type DeckMeta = Record<string, string | boolean>;

export type DeckSlide = {
  /** Its position in the text, hidden ones included: keys stay put when one is hidden. */
  index: number;
  meta: DeckMeta;
  /** The slide's Markdown, without its frontmatter or its notes. */
  content: string;
  notes: string;
  /**
   * Where it is in the text, by lines (end not included): its own chunk,
   * its frontmatter's (whose closing «---» is the line at `meta.to`), and
   * whether a «---» comes right before it all.
   */
  lines: { from: number; to: number; meta?: { from: number; to: number }; opened: boolean };
};

export type Deck = {
  /** The first slide's frontmatter (Slidev's headmatter): `title` names the talk. */
  head: DeckMeta;
  slides: DeckSlide[];
};

/** Frontmatter keys understood (Slidev's, plus ours); any other line is the slide's text. */
const META_KEYS = new Set([
  "layout",
  "title",
  "hide",
  "disabled",
  "eyebrow",
  "align",
  "heading",
  "parts",
  "class",
  "background",
  "transition",
  "theme",
  "info",
  "author",
  "image",
  "level",
  "hideintoc",
  "clicks",
  "preload",
  "fonts",
  "highlighter",
  "colorschema",
  "aspectratio",
  "canvaswidth",
  "drawings",
  "download",
  "exportfilename",
  "linenumbers",
  "mdc",
  "routermode",
  "selectable",
  "titletemplate",
  "favicon",
  "addons",
  "defaults",
  "css",
  "src",
  "zoom",
  // SúperBiblia (its audience slides, app/utils/audienceDeck there): the
  // sermon they come from (headmatter) and the preacher's screen each one
  // goes with (the lectern, see use-atril.ts).
  "sermon",
  "atril",
  // How what comes with a click appears (REVEAL_LABELS): this slide's, or
  // the whole talk's in the headmatter.
  "animate",
  "deck-animate",
  // The same background in all the slides (`none`), instead of each one's plate (plates.ts).
  "deck-plates",
  // The slide template it was made from (slide-templates.ts).
  "template",
  // The letters of each line (line-style.ts).
  ...STYLE_KEYS,
].map(k => k.toLowerCase()));

const META_LINE = /^([\w-]+)\s*:(.*)$/;

/** A chunk that is only frontmatter: known keys, and their indented continuations. */
function asMeta(lines: string[]): DeckMeta | null {
  const meta: DeckMeta = {};
  let any = false;
  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith("#"))
      continue;
    const m = META_LINE.exec(line);
    if (m) {
      if (!META_KEYS.has(m[1]!.toLowerCase()))
        return null;
      const raw = m[2]!.trim().replace(/^(["'])(.*)\1$/, "$2");
      meta[m[1]!.toLowerCase()] = raw === "true"
        ? true
        : raw === "false"
          ? false
          : raw;
      any = true;
    }
    else if (!any || !/^(?:\s+\S|-\s)/.test(line)) {
      return null;
    }
  }
  return any
    ? meta
    : null;
}

const NOTE = /<!--([\s\S]*?)-->\s*$/;

export function parseDeck(source: string): Deck {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  // Split at «---» lines, outside fenced code.
  const chunks: { lines: string[]; from: number }[] = [
    { lines: [], from: 0 },
  ];
  let fence = "";
  for (const [n, line] of lines.entries()) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence)
        fence = f[1]![0]!;
      else if (f[1]![0] === fence)
        fence = "";
    }
    if (!fence && /^---\s*$/.test(line))
      chunks.push({ lines: [], from: n + 1 });
    else
      chunks.at(-1)!.lines.push(line);
  }

  const slides: DeckSlide[] = [];
  let head: DeckMeta = {};
  let pending: { meta: DeckMeta; from: number; to: number } | null = null;
  for (const [i, { lines: chunk, from }] of chunks.entries()) {
    // The text starts with «---»: the headmatter comes next.
    if (i === 0 && !chunk.some(l => l.trim()) && chunks.length > 1)
      continue;
    // After a «---», a frontmatter followed by its slide.
    const meta: DeckMeta | null = i > 0 && pending === null && i < chunks.length - 1
      ? asMeta(chunk)
      : null;
    if (meta) {
      pending = { meta, from, to: from + chunk.length };
      if (!slides.length)
        head = meta;
      continue;
    }
    let content = chunk.join("\n");
    let notes = "";
    const note = NOTE.exec(content);
    if (note) {
      notes = note[1]!.trim();
      content = content.slice(0, note.index);
    }
    content = content.replace(/<!--[\s\S]*?-->/g, "").trim();
    const slideMeta = pending?.meta ?? {};
    const metaLines = pending
      ? { from: pending.from, to: pending.to }
      : undefined;
    pending = null;
    // An empty chunk between two «---» without frontmatter is nothing.
    if (!content && !notes && !Object.keys(slideMeta).length)
      continue;
    slides.push({
      index: slides.length,
      meta: slideMeta,
      content,
      notes,
      lines: {
        from,
        to: from + chunk.length,
        ...(metaLines
          ? { meta: metaLines }
          : {}),
        opened: i > 0,
      },
    });
  }
  return { head, slides };
}

/** The slide the line `line` of the text belongs to (its frontmatter and the «---» before it included). */
export function slideAtLine(deck: Deck, line: number): DeckSlide | undefined {
  return deck.slides.findLast(s => (s.lines.meta?.from ?? s.lines.from) - 1 <= line) ?? deck.slides[0];
}

/**
 * The text with one frontmatter key of a slide set (or taken away, with
 * null): the line is changed where it is, or added; a slide without a
 * frontmatter gets one, and one left with nothing loses it. The rest of the
 * text stays as it was written.
 */
export function setSlideMeta(source: string, index: number, key: string, value: string | null): string {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const slide = parseDeck(source).slides.find(s => s.index === index);
  if (!slide)
    return source;
  const line = `${key}: ${value}`;
  const own = new RegExp(`^${key}\\s*:`, "i");
  const meta = slide.lines.meta;
  if (meta) {
    const at = lines.slice(meta.from, meta.to).findIndex(l => own.test(l));
    if (value === null) {
      if (at < 0)
        return source;
      lines.splice(meta.from + at, 1);
      // Nothing left in it: the frontmatter goes, with its closing «---»
      // (and the opening one, at the top of the text).
      if (!lines.slice(meta.from, meta.to - 1).some(l => l.trim())) {
        const top = slide.index === 0 && meta.from === 1;
        lines.splice(top
          ? 0
          : meta.from, meta.to - meta.from + (top
          ? 1
          : 0));
      }
    }
    else if (at >= 0) {
      lines[meta.from + at] = line;
    }
    else {
      // After its last key, before any blank line that closes it.
      let end = meta.to;
      while (end > meta.from && !lines[end - 1]!.trim())
        end--;
      lines.splice(end, 0, line);
    }
    return lines.join("\n");
  }
  if (value === null)
    return source;
  // Right after the «---» that opens it, or a «---» of its own (the first one).
  lines.splice(slide.lines.from, 0, ...(slide.lines.opened
    ? [line, "---"]
    : ["---", line, "---"]));
  return lines.join("\n");
}

/** The text with `text` at the end of a slide's own text (before its note, if it has one). */
export function appendToSlide(source: string, index: number, text: string): string {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const slide = parseDeck(source).slides.find(s => s.index === index);
  if (!slide)
    return source;
  const chunk = lines.slice(slide.lines.from, slide.lines.to).join("\n");
  const note = NOTE.exec(chunk);
  let end = slide.lines.from + (note
    ? chunk.slice(0, note.index).split("\n").length - 1
    : slide.lines.to - slide.lines.from);
  while (end > slide.lines.from && !lines[end - 1]!.trim())
    end--;
  lines.splice(end, 0, "", ...text.split("\n"), ...(lines[end]?.trim()
    ? [""]
    : []));
  return lines.join("\n");
}

// ------------------------------------------------------------ pictures
// A picture kept on this device is written «media:<id>» (![](media:…),
// `image: media:…`, `background: media:…`): chosen with «Agregar imagen» or
// brought with the .md (matched by its file name).

/** The pictures of this device a talk uses. */
export function markdownMediaIds(source: string): string[] {
  return [
    ...new Set([
      ...source.matchAll(/media:([\w-]+)/g),
    ].map(m => m[1]!)),
  ];
}

/** Without the pictures of this device: they do not travel with the program. */
export function withoutLocalMedia(source: string): string {
  return source
    .replace(/!\[[^\]\n]*\]\(\s*media:[\w-][^)\n]*\)/g, "")
    .replace(/^(?:image|background)[ \t]*:[ \t]*media:[\w-]+[ \t]*$/gim, "");
}

/** A picture's address in the text: the file it names, or null if it is on the web or already here. */
export function localPicture(ref: string): string | null {
  const clean = ref.trim().replace(/^<|>$/g, "").replace(/^["']|["']$/g, "");
  // A file has an extension: «cena-copa-pan» is the gallery's, «#1b1a22» a colour.
  if (!clean || /^(?:https?|media|data):/i.test(clean) || !/\.\w{2,5}(?:[?#].*)?$/.test(clean))
    return null;
  try {
    return decodeURIComponent(clean.split(/[\\/]/).pop()!.split(/[?#]/)[0]!);
  }
  catch {
    return clean.split(/[\\/]/).pop()!;
  }
}

/**
 * Every address of a picture in the text, with a function to write another
 * one in its place: ![alt](address) and the frontmatter's image/background.
 */
export function replacePictures(source: string, replace: (ref: string) => string | null): string {
  return source
    .replace(/(!\[[^\]\n]*\]\(\s*)([^)\s]+)((?:\s[^)\n]*)?\))/g, (all, open: string, ref: string, close: string) => {
      const next = replace(ref.replace(/^<|>$/g, ""));
      return next === null
        ? all
        : `${open}${next}${close}`;
    })
    .replace(/^((?:image|background)[ \t]*:[ \t]*)(\S+)[ \t]*$/gim, (all, key: string, ref: string) => {
      const next = replace(ref.replace(/^["']|["']$/g, ""));
      return next === null
        ? all
        : `${key}${next}`;
    });
}

/** The talk without its notes: what the congregation's phones receive. */
export function withoutNotes(source: string): string {
  return source.replace(/<!--[\s\S]*?-->/g, "");
}

/** The name of a talk: its headmatter's title, or its first heading. */
export function deckTitle(source: string): string {
  const deck = parseDeck(source);
  const title = deck.head.title;
  if (typeof title === "string" && title.trim())
    return title.trim();
  return /^#{1,2} (\S.*)$/m.exec(deck.slides[0]?.content ?? "")?.[1]?.replace(/[*_`]/g, "").trim() ?? "";
}

// ------------------------------------------------------------ rendering

/** The text of raw HTML: no tags, nor what scripts and styles hold. */
function stripTags(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[ \t]+/g, " ");
}

/**
 * Markdown to HTML for the projector, safe for text written by someone else
 * (a program shared by link): raw HTML is only its text, links are only their text
 * and images are only those on the web (https).
 */
/**
 * Words that stand out, in Markdown that other editors also read:
 * ==resaltado== (a marker's stroke, as in Obsidian) and [palabra]{.dorado}
 * (a colour of the projection's five, as Slidev's MDC writes a class).
 */
const SPAN_COLORS: Record<string, string> = {
  light: "light",
  claro: "light",
  accent: "accent",
  acento: "accent",
  gold: "gold",
  dorado: "gold",
  soft: "soft",
  suave: "soft",
  sky: "sky",
  celeste: "sky",
};

const md = new Marked({
  gfm: true,
  breaks: true,
  extensions: [
    // A text to change (`[[like this]]`, slide-templates.ts): its words as
    // they are, marked so the editor can show it dashed.
    {
      name: "placeholder",
      level: "inline",
      start: (src: string) => src.indexOf("[["),
      tokenizer(src: string) {
        const m = /^\[\[([^[\]\n]+)\]\]/.exec(src);
        return m
          ? {
              type: "placeholder",
              raw: m[0],
              text: m[1]!,
              tokens: this.lexer.inlineTokens(m[1]!),
            }
          : undefined;
      },
      renderer(token) {
        return `<span class="md-ph">${this.parser.parseInline(token.tokens ?? [])}</span>`;
      },
    },
    {
      name: "mark",
      level: "inline",
      start: (src: string) => src.indexOf("=="),
      tokenizer(src: string) {
        const m = /^==(?=\S)([^=\n]*?\S)==/.exec(src);
        return m
          ? {
              type: "mark",
              raw: m[0],
              text: m[1]!,
              tokens: this.lexer.inlineTokens(m[1]!),
            }
          : undefined;
      },
      renderer(token) {
        return `<mark class="md-mark">${this.parser.parseInline(token.tokens ?? [])}</mark>`;
      },
    },
    {
      name: "colorSpan",
      level: "inline",
      start: (src: string) => src.indexOf("["),
      tokenizer(src: string) {
        const m = /^\[([^\]\n]+)\]\{\.([\w-]+)\}/.exec(src);
        const color = m && SPAN_COLORS[m[2]!.toLowerCase()];
        return m && color
          ? {
              type: "colorSpan",
              raw: m[0],
              color,
              text: m[1]!,
              tokens: this.lexer.inlineTokens(m[1]!),
            }
          : undefined;
      },
      renderer(token) {
        return `<span class="md-c md-c-${token.color as string}">${this.parser.parseInline(token.tokens ?? [])}</span>`;
      },
    },
  ],
  renderer: {
    // Raw HTML: only its text (<v-click> and the like wrap Markdown that is kept).
    html(token) {
      if (/^<br\s*\/?>$/i.test(token.text.trim()))
        return "<br>";
      const text = escapeHtml(stripTags(token.text)).trim();
      return text && "block" in token && token.block
        ? `<p>${text}</p>`
        : text;
    },
    link({ tokens }) {
      return this.parser.parseInline(tokens);
    },
    image({ href, text }) {
      const media = /^media:([\w-]+)$/.exec(href);
      if (media)
        return `<img class="md-img" data-media="${media[1]}" alt="${escapeHtml(text)}">`;
      // A picture of Acapela's gallery, by its name: it travels with the text.
      const gallery = galleryByName(href);
      if (gallery) {
        return `<img class="md-img${gallery.focus
          ? ` md-img--${gallery.focus}`
          : ""}" src="${galleryUrl(gallery.id)}" alt="${escapeHtml(text)}">`;
      }
      return /^https:\/\//i.test(href)
        ? `<img class="md-img" src="${escapeHtml(href)}" alt="${escapeHtml(text)}">`
        : "";
    },
  },
});

const ENTITIES: Record<string, string> = {
  "amp": "&",
  "lt": "<",
  "gt": ">",
  "quot": "\"",
  "#39": "'",
};

/** The text of inline tokens, without their marks. */
function plain(tokens: Token[] | undefined): string {
  return (tokens ?? []).map((t) => {
    if (t.type === "html") {
      return /^<br/i.test(t.raw)
        ? "\n"
        : "";
    }
    if (t.type === "br")
      return "\n";
    if (t.type === "image")
      return "";
    if ("tokens" in t && t.tokens?.length)
      return plain(t.tokens);
    return "text" in t
      ? t.text.replace(/&(amp|lt|gt|quot|#39);/g, (_: string, e: string) => ENTITIES[e]!)
      : "";
  }).join("");
}

const VARIANTS = new Set<string>([
  "section",
  "fact",
  "statement",
  "agenda",
  "compare",
  ...PARTS_VARIANTS,
]);
function asParts(value: unknown): PartsVariant | undefined {
  return PARTS_VARIANTS.find(v => typeof value === "string" && v === value.trim().toLowerCase());
}
/** The designs with two sides, whose lists can be drawn in parts too (`parts:`). */
const SIDED = new Set([
  "two-cols",
  "two-cols-header",
  "compare",
  "image-left",
  "image-right",
]);
export function hasSides(meta: DeckMeta): boolean {
  return SIDED.has(String(meta.layout ?? "").toLowerCase());
}
/**
 * How the lists of a slide are drawn, each item with its title, «: » and its
 * text: the whole slide's design (`layout: steps`), or that of what goes
 * beside a picture or in a column (`parts: steps`).
 */
export function partsOf(meta: DeckMeta): PartsVariant | undefined {
  return asParts(meta.layout) ?? (hasSides(meta)
    ? asParts(meta.parts)
    : undefined);
}

/** The longest title of a part: beyond it, «: » is only the sentence's. */
const PART_TITLE = 60;

/**
 * «Título: texto» in a list item, apart: each one in its span, drawn as the
 * design says. The first colon with a space after it, outside any mark (a
 * reference, «Juan 3:16», has none). Without one, the item is all one text.
 */
function itemParts(html: string): string {
  return html.replace(/(<li[^>]*>(?:\s*<p>)?)([\s\S]*?)(?=<\/p>|<ul|<ol|<\/li>)/i, (_, open: string, raw: string) => {
    const inner = raw.trim().replace(/:(<\/(?:strong|em)>)(?=\s)/, "$1:");
    let depth = 0;
    let at = -1;
    for (const m of inner.matchAll(/<(\/?)[a-z][^>]*>|:(?=\s)/gi)) {
      if (m[0] === ":") {
        if (!depth) {
          at = m.index;
          break;
        }
      }
      else if (!/^<(?:br|img)\b/i.test(m[0])) {
        depth += m[1]
          ? -1
          : 1;
      }
    }
    const title = at < 0
      ? ""
      : inner.slice(0, at).trim();
    const text = inner.slice(at + 1).trim();
    return title && text && stripTags(title).length <= PART_TITLE
      ? `${open}<span class="it"><span class="it-h">${title}</span> <span class="it-t">${text}</span></span>`
      : `${open}<span class="it it--one">${inner}</span>`;
  });
}

/** «10:30 Alabanza» in a list item: the time in a span, to line them up. */
function agendaTimes(html: string): string {
  return html.replace(/(<li[^>]*>\s*(?:<p>)?)(\d{1,2}[:.]\d{2}(?:\s*[ap]\.?\s?m\.?)?)\s*/gi, "$1<span class=\"ag-time\">$2</span> ");
}

const TITLE_LAYOUTS = new Set([
  "cover",
  "intro",
  "center",
  "section",
  "end",
  "fact",
  "statement",
]);
const ALIGNS = new Set(["start", "center", "end"]);
export type HeadingPlace = "top" | "middle";
const HEADINGS = new Set(["top", "middle"]);
const ATTRIBUTION = /^\s*(?:[—–]|--|-)\s*/;

export type SlidePage = {
  layout: Extract<ScreenLayout, "title" | "quote" | "text" | "image">;
  /** The picture of an image slide (`layout: image`, `image: media:…`). */
  mediaId?: string;
  /** The same, from the gallery (`image: palabra-lampara`). */
  gallery?: string;
  /** Its own background (`background:` a colour, a picture of this device or of the gallery). */
  background?: Background;
  eyebrow: string;
  title: string;
  reference: string;
  align?: TextAlign;
  /** Where the title of a text slide goes (`heading:`): top, at the top on the left; middle, together with the text in the middle. None: at the top, with the text's alignment. */
  heading?: HeadingPlace;
  /** How what comes with a click appears (`animate:`, over the deck's `deck-animate:`). */
  animate?: RevealKind;
  /** Its own look (`layout: section`, `fact`, `steps`, `cards`…). */
  variant?: PageVariant;
  /** How the lists of its two sides are drawn (`parts:`). */
  parts?: PartsVariant;
  /** Font, colour and size of some of its lines (`style-title:`, over the deck's `deck-style-title:`). */
  styles?: Partial<Record<StyleLine, LineStyle>>;
  /** The body of a text slide, in pieces that paginate (paragraphs, list items…). */
  pieces: PageItem[]; /** Two columns instead of `pieces` (two-cols, image-left, image-right): each paginates on its own. */
  columns?: [PageItem[], PageItem[]];
};

function piece(id: string, html: string, keepNext = false): PageItem {
  return {
    id,
    key: id,
    html,
    keepNext,
    breakBefore: false,
    split: null,
    part: 0,
    render: inner => inner,
  };
}

/** A quote and who said it: «> texto» and «— Salmos 91:1» (inside the quote or after it). */
function asQuote(tokens: Token[]): { title: string; reference: string } | null {
  const [quote, after, ...rest] = tokens;
  if (quote?.type !== "blockquote" || rest.length || (after && after.type !== "paragraph"))
    return null;
  const lines = plain((quote as Tokens.Blockquote).tokens.flatMap(t => [
    ...("tokens" in t && t.tokens
      ? t.tokens
      : [t]),
    { type: "br", raw: "\n" } as Token,
  ])).split("\n").map(l => l.trim()).filter(Boolean);
  let reference = after
    ? plain((after as Tokens.Paragraph).tokens).trim()
    : "";
  if (!reference && lines.length > 1 && ATTRIBUTION.test(lines.at(-1)!))
    reference = lines.pop()!;
  return {
    title: lines.join(" "),
    reference: reference.replace(ATTRIBUTION, ""),
  };
}

/** A background as `background:` writes it (see slideBackground). */
export function backgroundValue(background: Background): string {
  switch (background.kind) {
    case "color": return background.color;
    case "image": return `media:${background.mediaId}`;
    case "gallery": return galleryName(background.id);
    default: return "acapela";
  }
}

/** `background:` as Acapela understands it; none: the element's. */
export function slideBackground(value: DeckMeta[string] | undefined): Background | undefined {
  if (typeof value !== "string")
    return undefined;
  const v = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1]!;
    return {
      kind: "color",
      color: `#${h.length === 3
        ? [...h].map(c => c + c).join("")
        : h}`.toLowerCase(),
    };
  }
  const media = /^media:([\w-]+)$/.exec(v);
  if (media)
    return { kind: "image", mediaId: media[1]! };
  if (v === "acapela")
    return { kind: "acapela" };
  const gallery = galleryByName(v);
  if (gallery)
    return { kind: "gallery", id: gallery.id };
  return undefined;
}

const IMAGE_LAYOUTS = new Set(["image", "image-left", "image-right"]);

/** `animate:` as Acapela understands it (one of REVEAL_KINDS); anything else: none. */
function animateOf(value: DeckMeta[string] | undefined): RevealKind | undefined {
  const v = typeof value === "string"
    ? value.trim().toLowerCase()
    : "";
  return (REVEAL_KINDS as string[]).includes(v)
    ? v as RevealKind
    : undefined;
}

/** The lines a page shows, the ones «Letras» can change (the same as SúperBiblia's). */
export function pageLines(page: SlidePage): StyleLine[] {
  const lines: StyleLine[] = [];
  if (page.layout === "image")
    return lines;
  if (page.eyebrow && page.layout !== "quote")
    lines.push("eyebrow");
  if (page.title || page.layout === "title")
    lines.push("title");
  if (page.layout === "text" && (page.columns || page.pieces.length))
    lines.push("body");
  if (page.reference && page.layout !== "text")
    lines.push("reference");
  return lines;
}

/** One slide as a designed page. `idPrefix` keeps its pieces apart from the other slides'. */
export function slidePage(slide: DeckSlide, idPrefix: string, head: DeckMeta = {}): SlidePage {
  const page = slideText(slide, idPrefix);
  const animate = animateOf(slide.meta.animate) ?? animateOf(head["deck-animate"]);
  if (animate)
    page.animate = animate;
  const styles = slideLineStyles(head, slide.meta);
  if (Object.keys(styles).length)
    page.styles = styles;
  const background = slideBackground(slide.meta.background);
  if (background)
    page.background = background;
  // Slidev's image layouts: the picture in `image:`.
  const asked = String(slide.meta.layout ?? "").toLowerCase();
  const image = typeof slide.meta.image === "string"
    ? slide.meta.image.trim()
    : "";
  if (!IMAGE_LAYOUTS.has(asked) || !image)
    return page;
  const media = /^media:([\w-]+)$/.exec(image)?.[1];
  const gallery = galleryByName(image)?.id;
  // The picture alone, under its title: Acapela's image screen.
  if (asked === "image" && (media || gallery) && !page.pieces.length && !page.reference) {
    return {
      ...page,
      layout: "image",
      ...(media
        ? { mediaId: media }
        : { gallery }),
    };
  }
  const html = md.parseInline(`![](${image})`, { async: false }).trim();
  if (!html)
    return page;
  const picture = piece(`${idPrefix}img`, `<p>${html}</p>`);
  // With more on it: the picture before the text…
  if (asked === "image") {
    return {
      ...page,
      layout: "text",
      reference: "",
      pieces: [picture, ...page.pieces],
    };
  }
  // …or beside it, as in Slidev: on the left (image-left) or the right.
  return {
    ...page,
    layout: "text",
    reference: "",
    pieces: [],
    columns: asked === "image-right"
      ? [
          page.pieces,
          [picture],
        ]
      : [
          [picture],
          page.pieces,
        ],
  };
}

// ------------------------------------------------------------ clicks
// Slidev's <v-click> (what it wraps appears on the next click), <v-clicks>
// (each item of what it wraps, one click after the other), <v-after> (with
// the last click) and the same as attributes (<div v-click>). Each click is
// one more screen of the slide: what comes later is already in its place,
// unseen, so nothing moves when it appears.

type Reveal = "once" | "each" | "after";
type Entry = { token: Token; reveal: Reveal | null; group: number };

const TAG_LINE = /^<\/?[a-z][\w-]*(?:\s[^<>]*)?>$/i;

/** Tags alone on their line get blank lines around them: each one a block of its own, whatever its neighbours. */
function padTags(content: string): string {
  let fence = "";
  return content.split("\n").map((line) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence)
        fence = f[1]![0]!;
      else if (f[1]![0] === fence)
        fence = "";
    }
    return !fence && TAG_LINE.test(line.trimEnd())
      ? `\n${line.trimEnd()}\n`
      : line;
  }).join("\n");
}

const VOID_TAGS = new Set([
  "br",
  "hr",
  "img",
  "input",
  "meta",
  "link",
  "source",
  "wbr",
  "col",
  "area",
  "embed",
  "track",
  "param",
  "base",
]);

function revealOf(tag: string, attrs: string): Reveal | null {
  const name = tag.toLowerCase();
  if (name === "v-click") {
    return /\bhide\b/.test(attrs)
      ? null
      : "once";
  }
  if (name === "v-clicks")
    return "each";
  if (name === "v-after")
    return "after";
  if (/(?:^|\s)v-clicks(?:[\s=]|$)/.test(attrs))
    return "each";
  if (/(?:^|\s)v-click(?:[\s=]|$)/.test(attrs))
    return "once";
  if (/(?:^|\s)v-after(?:[\s=]|$)/.test(attrs))
    return "after";
  return null;
}

/** The slide's blocks, each with the click that brings it; the tags that only open or close are left out. */
function withReveals(tokens: Token[]): Entry[] {
  const open: { tag: string; reveal: Reveal | null; group: number }[] = [];
  const entries: Entry[] = [];
  let groups = 0;
  for (const token of tokens) {
    const raw = token.type === "html"
      ? token.raw.trim()
      : "";
    const close = /^<\/([a-z][\w-]*)\s*>$/i.exec(raw);
    if (close) {
      const at = open.map(o => o.tag).lastIndexOf(close[1]!.toLowerCase());
      if (at >= 0)
        open.length = at;
      continue;
    }
    const tag = /^<([a-z][\w-]*)(\s[^<>]*)?>$/i.exec(raw);
    if (tag) {
      const name = tag[1]!.toLowerCase();
      const attrs = tag[2] ?? "";
      if (!VOID_TAGS.has(name) && !attrs.trimEnd().endsWith("/")) {
        open.push({
          tag: name,
          reveal: revealOf(name, attrs),
          group: ++groups,
        });
      }
      continue;
    }
    const inside = open.findLast(o => o.reveal);
    entries.push({ token, reveal: inside?.reveal ?? null, group: inside?.group ?? 0 });
  }
  return entries;
}

/** The slide's text as a page: a title, a quote or a body. */
const COLUMN_LAYOUTS = new Set(["two-cols", "two-cols-header", "compare"]);

/** A slide's slots, as Slidev names them: a «::right::» line starts one; before any, `default`. */
function slots(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  let name = "default";
  for (const line of content.split("\n")) {
    const slot = /^::(\w+)::\s*$/.exec(line);
    if (slot) {
      name = slot[1]!.toLowerCase();
      continue;
    }
    out[name] = out[name] === undefined
      ? line
      : `${out[name]}\n${line}`;
  }
  return out;
}

function slideEntries(content: string): Entry[] {
  return withReveals(md.lexer(padTags(content))
    .filter(t => t.type !== "space" && t.type !== "def" && t.type !== "hr"));
}

/**
 * Pieces from a slide's blocks, with the click each one shows from: one
 * more for each <v-click> and for each item inside <v-clicks>; <v-after>,
 * the same as the last one. One maker per slide: both columns count clicks
 * together, in the order they are written.
 */
function pieceMaker() {
  let click = 0;
  let group = 0;
  const stepOf = (entry: Entry) => {
    if (entry.reveal === "each" || (entry.reveal === "once" && entry.group !== group)) {
      group = entry.group;
      return ++click;
    }
    return entry.reveal
      ? click
      : 0;
  };
  return (entries: Entry[], idPrefix: string): PageItem[] => {
    const pieces: PageItem[] = [];
    const add = (p: PageItem, entry: Entry) => {
      const step = stepOf(entry);
      pieces.push(step
        ? { ...p, step }
        : p);
    };
    for (const [i, entry] of entries.entries()) {
      const token = entry.token;
      const id = `${idPrefix}b${i}`;
      if (token.type === "heading") {
        const level = (token as Tokens.Heading).depth <= 2
          ? 2
          : 3;
        add(piece(id, `<p class="md-h md-h${level}">${md.parseInline(token.text, { async: false })}</p>`, true), entry);
      }
      else if (token.type === "list") {
        // Each item a piece of its own, so a long list goes on to the next screen.
        const list = token as Tokens.List;
        const start = typeof list.start === "number"
          ? list.start
          : 1;
        list.items.forEach((li, j) => {
          add(piece(`${id}.${j}`, md.parser([
            {
              ...list,
              start: start + j,
              items: [li],
            },
          ]).replace(/^<(ul|ol)/, "<$1 class=\"md-list\"")), entry);
        });
      }
      else if (token.type === "code" && /^mermaid\b/i.test((token as Tokens.Code).lang ?? "")) {
        // A diagram: drawn later, with the screen's colours (see diagram.ts).
        add(piece(id, diagramPlaceholder((token as Tokens.Code).text)), entry);
      }
      else {
        const html = md.parser([token]);
        if (html.trim())
          add(piece(id, html), entry);
      }
    }
    return pieces;
  };
}

/** The leading heading (# or ##) of some blocks, and the blocks after it. */
function leadingHeading(entries: Entry[]): { heading: string; rest: Entry[] } {
  const first = entries[0]?.token;
  const heading = first?.type === "heading" && (first as Tokens.Heading).depth <= 2
    ? plain((first as Tokens.Heading).tokens).trim()
    : "";
  return {
    heading,
    rest: heading
      ? entries.slice(1)
      : entries,
  };
}

/** The slide's text as a page: a title, a quote, a body or two columns. */
function slideText(slide: DeckSlide, idPrefix: string): SlidePage {
  const meta = slide.meta;
  const asked = String(meta.layout ?? (slide.index === 0
    ? "cover"
    : "default")).toLowerCase();
  const align = typeof meta.align === "string" && ALIGNS.has(meta.align)
    ? meta.align as TextAlign
    : undefined;
  const eyebrow = typeof meta.eyebrow === "string"
    ? meta.eyebrow.replace(/\[\[([^[\]\n]+)\]\]/g, "$1")
    : "";
  const headingPlace = typeof meta.heading === "string" && HEADINGS.has(meta.heading)
    ? meta.heading as HeadingPlace
    : undefined;
  // The lists in parts: on a slide whose second side is missing, all of it.
  const parts = partsOf(meta);
  const oneSided = hasSides(meta) && !(asked.startsWith("image")
    ? meta.image
    : /^::right::\s*$/m.test(slide.content));
  const variant = parts && oneSided
    ? parts
    : VARIANTS.has(asked)
      ? asked as PageVariant
      : undefined;
  const base = {
    eyebrow,
    align,
    ...(headingPlace
      ? { heading: headingPlace }
      : {}),
    ...(variant
      ? { variant }
      : {}),
    ...(parts
      ? { parts }
      : {}),
  };
  const made = pieceMaker();
  // An agenda: the time that starts each item, in its own column; a design
  // made of parts: the title of each item apart from its text.
  const dress = variant === "agenda"
    ? agendaTimes
    : parts
      ? itemParts
      : null;
  const make: typeof made = (list, prefix) => dress
    ? made(list, prefix).map(p => ({
        ...p,
        html: dress(p.html),
      }))
    : made(list, prefix);

  // Two columns (two-cols, two-cols-header): what comes before «::right::»
  // on the left, the rest on the right; a heading at the top is the title
  // over both.
  if (COLUMN_LAYOUTS.has(asked)) {
    const slot = slots(slide.content);
    const right = slideEntries(slot.right ?? "");
    if (right.length) {
      const { heading, rest } = leadingHeading(slideEntries([slot.default, slot.left].filter(Boolean).join("\n\n")));
      return {
        ...base,
        layout: "text",
        title: heading,
        reference: "",
        pieces: [],
        columns: [
          make(rest, `${idPrefix}l`),
          make(right, `${idPrefix}r`),
        ],
      };
    }
  }

  const entries = slideEntries(slide.content.replace(/^::\w+::\s*$/gm, ""));
  const tokens = entries.map(e => e.token);

  // A quote: asked for, or a slide that is only a quote.
  if (asked === "quote" || !meta.layout) {
    const quote = asQuote(tokens);
    if (quote) {
      return {
        ...base,
        layout: "quote",
        ...quote,
        pieces: [],
      };
    }
  }

  const { heading, rest } = leadingHeading(entries);

  // A title slide: a heading and, at most, one line under it.
  if (TITLE_LAYOUTS.has(asked) && heading && (rest.length === 0 || (rest.length === 1 && rest[0]!.token.type === "paragraph"))) {
    return {
      ...base,
      layout: "title",
      title: heading,
      reference: rest[0]
        ? plain((rest[0].token as Tokens.Paragraph).tokens).replace(/\n/g, " ").trim()
        : "",
      pieces: [],
    };
  }

  return {
    ...base,
    layout: "text",
    title: heading,
    reference: "",
    // Asked to be a title but with more on it: centred, like a cover.
    align: align ?? (meta.layout && TITLE_LAYOUTS.has(asked)
      ? "center"
      : undefined),
    pieces: make(rest, idPrefix),
  };
}

/** What a new Markdown element starts with: an example of each kind of slide. */
export const MARKDOWN_TEMPLATE = `# Título de la predicación

Juan 3:16

---

## Primer punto

<v-clicks>

- Una idea, en una línea
- Otra idea, con **énfasis**: aparece con el siguiente clic

</v-clicks>

<!-- Notas para quien dirige: no se proyectan. -->

---

> Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito.
> — Juan 3:16
`;
