import type { DeckMeta } from "~/utils/culto/markdown";

import { parseDeck, slidePage } from "~/utils/culto/markdown";

// Moving, taking out and duplicating slides of a presentation in Markdown.
// The text stays the only source: each slide goes with its own frontmatter
// and notes, and what is the whole presentation's (its letters, its
// template…), written over the first slide, stays at the top whichever
// slide comes first.

/** What a frontmatter says of its own slide; the rest, on the first one, is the presentation's. */
const OWN_KEY = /^(?:layout|hide|disabled|eyebrow|align|heading|parts|class|background|image|animate|level|hideintoc|clicks|preload|zoom|src|atril|style-[\w-]+)\s*:/i;

/** The frontmatter's lines, a key's indented lines with it. */
function splitHead(lines: string[]): { head: string[]; own: string[] } {
  const head: string[] = [];
  const own: string[] = [];
  let to = head;
  for (const line of lines) {
    if (!line.trim())
      continue;
    if (/^\S/.test(line) && !line.startsWith("-")) {
      to = OWN_KEY.test(line)
        ? own
        : head;
    }
    to.push(line);
  }
  return { head, own };
}

/**
 * The text with its slides in the order of `order` (their indexes now): one
 * that is not in it goes, one that is twice is duplicated. A slide looks the
 * same in its new place: the first one is a cover unless it says otherwise,
 * so that is written when it stops, or starts, being the first.
 */
export function rearrangeDeck(source: string, order: number[]): string {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const { slides } = parseDeck(source);
  let head: string[] = [];
  const parts = new Map(slides.map((slide, at) => {
    const meta = slide.lines.meta
      ? lines.slice(slide.lines.meta.from, slide.lines.meta.to).filter(l => l.trim())
      : [];
    let own = meta;
    if (at === 0)
      ({ head, own } = splitHead(meta));
    const body = lines.slice(slide.lines.from, slide.lines.to).join("\n").replace(/^(?:[ \t]*\n)+/, "").trimEnd();
    return [
      slide.index,
      { slide, own, body },
    ] as const;
  }));

  const written = order.flatMap((index, at) => {
    const part = parts.get(index);
    if (!part)
      return [];
    const { slide, own, body } = part;
    const layout: string[] = [];
    if (slide.meta.layout === undefined) {
      const asFirst = slidePage({ ...slide, index: 0 }, "o:").layout === "title";
      if (at === 0 && slide.index !== 0 && asFirst)
        layout.push("layout: default");
      else if (at !== 0 && slide.index === 0 && asFirst)
        layout.push("layout: cover");
    }
    const meta = [
      ...(at === 0
        ? head
        : []),
      ...layout,
      ...own,
    ];
    if (meta.length)
      return [`---\n${meta.join("\n")}\n---\n\n${body}`];
    return [
      at === 0
        ? body
        : `---\n\n${body}`,
    ];
  });
  return written.length
    ? `${written.join("\n\n").trimEnd()}\n`
    : "";
}

// ------------------------------------------------------------ what Culto keeps by slide
// The slides hidden, cut or moved by hand in the service are kept by the
// key of their screen, which says the slide's number («s3», «id:s3:b0@2»).

export type DeckArrangement = {
  screenOrder?: string[];
  hidden?: string[];
  breaks?: Record<string, boolean>;
};

const NUMBER = /(^|:)s(\d+)(?=$|[:@])/;

/** The same, once the slides are in the order of `order`. */
export function rearrangeKeys(kept: DeckArrangement, order: number[], moved: boolean): DeckArrangement {
  const rename = (key: string): string | null => {
    const n = NUMBER.exec(key);
    if (!n)
      return key;
    const to = order.indexOf(Number(n[2]));
    return to < 0
      ? null
      : key.replace(NUMBER, `$1s${to}`);
  };
  const list = (keys?: string[]) => {
    const next = keys?.map(rename).filter(k => k !== null);
    return next?.length
      ? next
      : undefined;
  };
  const breaks = Object.entries(kept.breaks ?? {}).flatMap(([key, value]) => {
    const to = rename(key);
    return to === null
      ? []
      : [
          [to, value] as const,
        ];
  });
  return {
    // Moved here: this order is the one that counts.
    screenOrder: moved
      ? undefined
      : list(kept.screenOrder),
    hidden: list(kept.hidden),
    breaks: breaks.length
      ? Object.fromEntries(breaks)
      : undefined,
  };
}

// ------------------------------------------------------------ one slide with another design

/** The list a design made of parts starts with, on a slide without one. */
const PARTS_SAMPLE: Record<string, string> = {
  steps: "1. [[Primer paso]]: [[qué se hace]]\n2. [[Segundo paso]]: [[qué se hace]]\n3. [[Tercer paso]]: [[qué se hace]]",
  cards: "- [[Una idea]]: [[en pocas palabras]]\n- [[Otra idea]]: [[en pocas palabras]]\n- [[Una más]]: [[en pocas palabras]]",
  timeline: "- [[Primero]]: [[lo que pasó]]\n- [[Después]]: [[lo que pasó]]\n- [[Al final]]: [[lo que pasó]]",
  stats: "- [[120]]: [[lo que cuenta]]\n- [[45]]: [[lo que cuenta]]\n- [[8]]: [[lo que cuenta]]",
  checklist: "- [[Una cosa por hacer]]\n- [[Otra cosa]]\n- [[Una más]]",
  acrostic: "- [[Fe]]: [[lo que significa]]\n- [[Obediencia]]: [[lo que significa]]\n- [[Paciencia]]: [[lo que significa]]",
};

/** What a design needs that the slide does not have yet: a picture, the second column, a list. */
export function designExtras(layout: string, meta: DeckMeta, content: string): { image?: string; append?: string } {
  return {
    ...(layout.startsWith("image") && !meta.image
      ? { image: "semilla" }
      : {}),
    ...((layout === "two-cols" || layout === "compare") && !/^::right::\s*$/m.test(content)
      ? { append: "::right::\n\n[[La segunda columna]]" }
      : {}),
    ...(PARTS_SAMPLE[layout] && !/^\s*(?:[-*+]|\d+\.)\s/m.test(content)
      ? { append: PARTS_SAMPLE[layout] }
      : {}),
  };
}

/** A slide alone, with the presentation's letters, drawn with another design. */
export function slideWithDesign(source: string, index: number, layout: string): string {
  const deck = parseDeck(source);
  const slide = deck.slides.find(s => s.index === index);
  if (!slide)
    return "";
  const extras = designExtras(layout, slide.meta, slide.content);
  const meta: DeckMeta = {
    ...Object.fromEntries(Object.entries(deck.head).filter(([k]) => k.startsWith("deck-"))),
    ...slide.meta,
    layout,
    ...(extras.image
      ? { image: extras.image }
      : {}),
  };
  delete meta.hide;
  delete meta.disabled;
  const written = Object.entries(meta).map(([k, v]) => `${k}: ${String(v).startsWith("#")
    ? `"${v}"`
    : v}`);
  return `---\n${written.join("\n")}\n---\n\n${slide.content}${extras.append
    ? `\n\n${extras.append}`
    : ""}`;
}
