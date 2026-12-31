import type { DeckSlide } from "~/utils/culto/markdown";

import { galleryByName } from "~/utils/culto/backgrounds";
import { setSlideMeta } from "~/utils/culto/markdown";

// The elements of a slide in Markdown, as Canva's: each thing seen on it
// (its tag, its title, a paragraph, each point of a list, a quote and its
// reference, a picture) found in the text, with where it is, so it can be
// chosen in the view and changed in the panel without reading Markdown.
// Changing one writes the text again, keeping its marks («## », «- », «> »).

export type ElementKind = "eyebrow" | "heading" | "text" | "item" | "quote" | "reference" | "image" | "cover-image" | "diagram" | "background";

export type SlideElement = {
  /** Its kind and its place among those of its kind («item-2»): kept while it is written. */
  id: string;
  kind: ElementKind;
  label: string;
  /** What is written, without its marks; several lines for a paragraph or a quote. */
  value: string;
  /** The lines of the whole text it is on (none: a key of the frontmatter). */
  lines: number[];
  /** The mark of each line («## », «- », «> »; a diagram: its opening fence). */
  prefix: string;
  /** A picture or a background: its name (`semilla`, `media:…`, a colour); none: the presentation's. */
  ref?: string;
};

const HEADING = /^(#{1,6})[ \t](.*)$/;
const ITEM = /^([ \t]*(?:[-*+]|\d+\.)[ \t])(.*)$/;
const QUOTE = /^>[ \t]?(.*)$/;
const IMAGE = /^!\[[^\]]*\]\(([^)\s]+)\)\s*$/;
const ATTRIBUTION = /^(?:[—–]|--|-)\s*/;
const SKIP = /^\s*(?:<\/?v-click[^>]*>|<\/?v-after[^>]*>|::\w+::)\s*$/i;

/** Its words as they are seen: without the marks of Markdown. */
export function plainOf(markdown: string): string {
  return markdown
    .replace(/\[\[([^[\]\n]+)\]\]/g, "$1")
    .replace(/\[([^\]\n]+)\]\{\.[\w-]+\}/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]\n]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|==|[*_`])/g, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!>])/g, "$1")
    .trim();
}
/** For comparing what is seen with what is written: letters and digits only. */
export function looseOf(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, "");
}

/** Every element of a slide, in the order of its text. */
export function slideElements(source: string, slide: DeckSlide): SlideElement[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: SlideElement[] = [];
  const count: Partial<Record<ElementKind, number>> = {};
  const add = (el: Omit<SlideElement, "id">) => {
    const n = (count[el.kind] ?? 0) + 1;
    count[el.kind] = n;
    out.push({ ...el, id: `${el.kind}-${n}` });
  };

  if (typeof slide.meta.eyebrow === "string") {
    add({
      kind: "eyebrow",
      label: "Etiqueta",
      value: slide.meta.eyebrow,
      lines: [],
      prefix: "",
    });
  }
  if (typeof slide.meta.image === "string" && /^image/i.test(String(slide.meta.layout ?? ""))) {
    add({
      kind: "cover-image",
      label: "Imagen",
      value: "",
      lines: [],
      prefix: "",
      ref: slide.meta.image.trim(),
    });
  }

  let fence = false;
  let comment = false;
  let items = 0;
  for (let n = slide.lines.from; n < slide.lines.to; n++) {
    const line = lines[n] ?? "";
    const trimmed = line.trim();
    const open = /^\s*(`{3,}|~{3,})\s*mermaid\b/i.exec(line);
    if (open && !fence) {
      // A diagram: its code, up to its closing fence (or the slide's end).
      const group: number[] = [n];
      while (n + 1 < slide.lines.to) {
        group.push(++n);
        if ((lines[n] ?? "").trim().startsWith(open[1]!))
          break;
      }
      const closed = group.length > 1 && (lines[group.at(-1)!] ?? "").trim().startsWith(open[1]!);
      add({
        kind: "diagram",
        label: "Diagrama",
        value: group.slice(1, closed
          ? -1
          : undefined).map(g => lines[g]!).join("\n"),
        lines: group,
        prefix: line,
      });
      continue;
    }
    if (/^\s*(?:`{3,}|~{3,})/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence)
      continue;
    if (comment || trimmed.startsWith("<!--")) {
      comment = !trimmed.includes("-->");
      continue;
    }
    if (!trimmed || SKIP.test(line))
      continue;

    const image = IMAGE.exec(trimmed);
    if (image) {
      add({
        kind: "image",
        label: "Imagen",
        value: "",
        lines: [n],
        prefix: "",
        ref: image[1],
      });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      add({
        kind: "heading",
        label: heading[1]!.length >= 3
          ? "Subtítulo"
          : "Título",
        value: heading[2]!,
        lines: [n],
        prefix: `${heading[1]} `,
      });
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      items++;
      add({
        kind: "item",
        label: `Punto ${items}`,
        value: item[2]!,
        lines: [n],
        prefix: item[1]!,
      });
      continue;
    }
    const quote = QUOTE.exec(line);
    if (quote) {
      // The quote's lines together; its last one, after a dash, is its reference.
      const group: number[] = [n];
      while (n + 1 < slide.lines.to && QUOTE.test(lines[n + 1] ?? ""))
        group.push(++n);
      const last = QUOTE.exec(lines[group.at(-1)!]!)![1]!;
      const reference = group.length > 1 && ATTRIBUTION.test(last.trim())
        ? group.pop()!
        : null;
      add({
        kind: "quote",
        label: "Cita",
        value: group.map(g => QUOTE.exec(lines[g]!)![1]!).join("\n"),
        lines: group,
        prefix: "> ",
      });
      if (reference !== null) {
        const raw = QUOTE.exec(lines[reference]!)![1]!.trim();
        const dash = ATTRIBUTION.exec(raw)![0];
        add({
          kind: "reference",
          label: "Referencia",
          value: raw.slice(dash.length),
          lines: [reference],
          prefix: `> ${dash}`,
        });
      }
      continue;
    }
    // A paragraph: its lines up to a blank one (or another kind of line).
    const group: number[] = [n];
    while (n + 1 < slide.lines.to) {
      const next = lines[n + 1] ?? "";
      if (!next.trim() || HEADING.test(next) || ITEM.test(next) || QUOTE.test(next) || IMAGE.test(next.trim()) || SKIP.test(next) || next.trim().startsWith("<!--") || /^\s*(?:`{3,}|~{3,})/.test(next))
        break;
      group.push(++n);
    }
    add({
      kind: "text",
      label: "Texto",
      value: group.map(g => lines[g]!).join("\n"),
      lines: group,
      prefix: "",
    });
  }
  // Under everything, as Canva's last layer: its background (its own or the presentation's).
  const background = slide.meta.background;
  add({
    kind: "background",
    label: "Fondo",
    value: "",
    lines: [],
    prefix: "",
    ...(typeof background === "string" && background.trim()
      ? {
          ref: background.trim().replace(/^["']|["']$/g, ""),
        }
      : {}),
  });
  return out;
}

/**
 * The text with an element changed: its words, or a picture's name. Left
 * empty, it becomes a text to change (`[[hint]]`): the element stays, to
 * write it again, and «Por completar» counts it.
 */
export function setElement(source: string, slide: DeckSlide, el: SlideElement, value: string, hint = el.label): string {
  const words = value.trim()
    ? value
    : `[[${hint}]]`;
  if (el.kind === "eyebrow")
    return setSlideMeta(source, slide.index, "eyebrow", words.replace(/\n/g, " "));
  if (el.kind === "cover-image")
    return setSlideMeta(source, slide.index, "image", value || null);
  if (el.kind === "background")
    return setSlideMeta(source, slide.index, "background", value || null);
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let written: string[];
  if (el.kind === "diagram") {
    // Its code as written (blank lines too), between its fences.
    const fence = /^\s*(`{3,}|~{3,})/.exec(el.prefix)?.[1] ?? "```";
    written = [
      el.prefix,
      ...value.replace(/\r\n?/g, "\n").split("\n"),
      fence,
    ];
  }
  else if (el.kind === "image") {
    written = [`![](${value})`];
  }
  else if (el.kind === "quote" || el.kind === "text") {
    // A line for each line written; never an empty one, which would end it.
    written = words.split("\n").filter(l => l.trim()).map(l => `${el.prefix}${l.trimEnd()}`);
  }
  else {
    written = [`${el.prefix}${words.replace(/\n/g, " ")}`];
  }
  lines.splice(el.lines[0]!, el.lines.length, ...written);
  return lines.join("\n");
}

/** The text without an element (a point, a picture, a paragraph…). */
export function removeElement(source: string, slide: DeckSlide, el: SlideElement): string {
  if (el.kind === "eyebrow" || el.kind === "cover-image" || el.kind === "background") {
    const key = { "eyebrow": "eyebrow", "cover-image": "image", "background": "background" } as const;
    return setSlideMeta(source, slide.index, key[el.kind], null);
  }
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  lines.splice(el.lines[0]!, el.lines.length);
  return lines.join("\n");
}

/** Another point right after this one, with the same mark (numbered: the next number). */
export function addItemAfter(source: string, el: SlideElement): { text: string; line: number } {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const at = el.lines.at(-1)! + 1;
  const prefix = el.prefix.replace(/\d+/, d => String(Number(d) + 1));
  lines.splice(at, 0, `${prefix}[[Otro punto]]`);
  return {
    text: lines.join("\n"),
    line: at,
  };
}

/**
 * A part of a steps, cards… slide («Título: texto»), in two: the same colon
 * as when it is drawn (markdown.ts), the first with a space after it.
 */
export function splitPart(value: string): { title: string; text: string } | null {
  const m = /^((?:\[\[[^[\]]*\]\]|[^:]|:(?!\s))+):\s+(\S.*)$/.exec(value.trim());
  return m && plainOf(m[1]!).length <= 60
    ? {
        title: m[1]!.trim(),
        text: m[2]!.trim(),
      }
    : null;
}
export function joinPart(title: string, text: string): string {
  return `${title.trim().replace(/:$/, "")}: ${text.trim()}`;
}

/** A whole text that is only a text to change: shown as its hint, to write over. */
export function onlyPlaceholder(value: string): string | null {
  return /^\[\[([^[\]\n]+)\]\]$/.exec(value.trim())?.[1] ?? null;
}

/**
 * The element a part of the view is (what was touched): by where it is
 * (tag, title, reference) and then by what it says.
 */
export function elementAt(target: HTMLElement, elements: SlideElement[], layout: string): SlideElement | undefined {
  const of = (kind: ElementKind) => elements.filter(e => e.kind === kind);
  // A diagram: by its place among the slide's diagrams (drawn, or with its error).
  const diagram = target.closest<HTMLElement>(".md-diagram, .md-diagram-error");
  if (diagram) {
    const host = diagram.closest(".page-host") ?? diagram.ownerDocument;
    const n = [
      ...host.querySelectorAll(".md-diagram, .md-diagram-error"),
    ].indexOf(diagram);
    return of("diagram")[n];
  }
  if (target.closest(".page-eyebrow"))
    return of("eyebrow")[0];
  const img = target.closest<HTMLImageElement>("img");
  if (img) {
    const pictures = elements.filter(e => e.kind === "image" || e.kind === "cover-image");
    const media = img.dataset.media;
    return pictures.find((p) => {
      const name = p.ref ?? "";
      return media
        ? name === `media:${media}`
        : (galleryByName(name) && img.src.includes(galleryByName(name)!.id)) || img.src.endsWith(name);
    }) ?? (pictures.length === 1
      ? pictures[0]
      : undefined);
  }
  const seen = looseOf((target.closest("li, p, h1, h2, h3, h4, h5, h6, blockquote, .page-title, .page-reference") as HTMLElement | null)?.textContent ?? target.textContent ?? "");
  const byText = (list: SlideElement[]) => {
    if (!seen)
      return undefined;
    return list.find(e => looseOf(plainOf(e.value)) === seen)
      ?? list.find(e => looseOf(plainOf(e.value)).includes(seen) || (looseOf(plainOf(e.value)) && seen.includes(looseOf(plainOf(e.value)))));
  };
  if (target.closest(".page-title")) {
    return layout === "quote"
      ? of("quote")[0]
      : byText(of("heading")) ?? of("heading")[0];
  }
  if (target.closest(".page-reference"))
    return of("reference")[0] ?? byText(of("text")) ?? of("text")[0];
  if (target.closest("li"))
    return byText(of("item"));
  return byText(elements.filter(e => e.kind !== "eyebrow" && e.kind !== "image" && e.kind !== "cover-image" && e.kind !== "diagram" && e.kind !== "background"));
}

/** The line of «Letras» an element is drawn with. */
export function letterLineOf(el: SlideElement, layout: string): "eyebrow" | "title" | "reference" | "body" {
  if (el.kind === "eyebrow")
    return "eyebrow";
  if (el.kind === "reference")
    return "reference";
  if (el.kind === "quote") {
    return layout === "quote"
      ? "title"
      : "body";
  }
  if (el.kind === "heading" && el.id === "heading-1")
    return "title";
  return "body";
}
