import { parseDeck } from "~/utils/culto/markdown";

// Templates of slides in Markdown (Canva's templates for a presentation):
// each one a set of model slides, thought out and adjusted, to insert and
// fill, with two or three looks (a background of the gallery, its letters,
// how a click appears).
//
// The look is the presentation's (the element's background, and the deck-*
// keys of its headmatter); a model only has its design and its text. So a
// model of any template can be inserted in any presentation, and it takes
// that presentation's look: the common ones, those of another template, the
// user's own.
//
// The text to change is written `[[like this]]`: shown as it is in the
// projector (it reads well if it is forgotten), dashed in the editor, and
// counted in «Por completar» (pending.ts) until it is changed.
//
// The models themselves are in slide-models.ts (the common ones) and
// slide-catalog.ts (the templates).

export type SlideModel = {
  id: string;
  label: string;
  icon: string;
  /** One slide: its frontmatter (only design: layout, align…) and its text. */
  markdown: string;
  /** Repeated once for each point of the wizard («Punto»). */
  each?: "point";
  /** Offered in its template, but left out until it is ticked: a new presentation starts short. */
  optional?: boolean;
  /** What it is for, among the common ones. */
  group?: SlideModelGroup;
};

/** What a common model is for (slide-models.ts): how «Nueva diapositiva» sorts them. */
export type SlideModelGroup = "open" | "ideas" | "combined" | "process" | "compare" | "bible" | "picture" | "figures" | "people";

export type SlideLook = {
  id: string;
  label: string;
  /** A gallery background (its name), the element's. */
  background: string;
  /** Light background: dark letters. */
  light?: boolean;
  /** The headmatter's deck-* keys: letters and clicks for all the slides. */
  head: Record<string, string>;
};

export type SlideTemplateKind = "sermon" | "study" | "kids" | "prayer" | "notices" | "celebration";
export const SLIDE_TEMPLATE_KIND_LABELS: Record<SlideTemplateKind, string> = {
  sermon: "Predicación",
  study: "Estudio",
  kids: "Niños y jóvenes",
  prayer: "Oración",
  notices: "Anuncios",
  celebration: "Celebraciones",
};

export type SlideTemplate = {
  id: string;
  label: string;
  kind: SlideTemplateKind;
  description: string;
  icon: string;
  /** The text to change its title comes with, if its kind's (TITLE_HINTS) does not say it. */
  titleHint?: string;
  looks: SlideLook[];
  /** Its models, in the order they come in a new presentation. */
  models: SlideModel[];
  /** Made by this church (saved from a presentation). */
  own?: boolean;
};

/** What the wizard asks; what is left empty stays as a text to change. */
export type SlideFill = {
  title?: string;
  passage?: string;
  preacher?: string;
  /** The points' names: as many «Punto» slides as there are. */
  points?: string[];
  /** The passage's text, read from the Bible: the «Lectura» slide's. */
  reading?: { label: string; verses: { n: number; text: string }[] };
};

/** Lines that Markdown would read as something else stay as text. */
function asText(text: string): string {
  return text.replace(/^(\s*)([#>\-*+]|\d+\.)(\s)/, "$1\\$2$3").replace(/^---\s*$/, "—");
}

/**
 * The reading slide's text (`{lectura}`): the passage as a quote (one or two
 * verses) or with its numbered verses; without it, a text to change.
 */
function readingBlock(fill: SlideFill): string {
  const verses = fill.reading?.verses.filter(v => v.text.trim()) ?? [];
  if (!verses.length)
    return "> [[El texto que se lee hoy, o su versículo principal.]]\n> — {pasaje}";
  const label = asText(fill.reading!.label);
  if (verses.length <= 2)
    return `> ${verses.map(v => v.text.trim()).join(" ").replace(/\s+/g, " ")}\n> — ${label}`;
  return [
    `## ${label}`,
    ...verses.map(v => `**${v.n}** ${asText(v.text.trim())}`),
  ].join("\n\n");
}

// ------------------------------------------------------------ placeholders

export const PLACEHOLDER = /\[\[([^[\]\n]+)\]\]/g;

/** How many texts to change a presentation still has. */
export function placeholderCount(markdown: string): number {
  return [
    ...markdown.matchAll(PLACEHOLDER),
  ].length;
}

/** The fields of the wizard in a model: `{título}`, filled or as a text to change. */
export function fillFields(markdown: string, fill: SlideFill, point?: { name?: string; n: number }, titleHint = "Título"): string {
  const value = (v: string | undefined, hint: string) => v?.trim() || `[[${hint}]]`;
  return markdown
    .replace(/^\{lectura\}$/m, () => readingBlock(fill))
    .replace(/\{título\}/g, value(fill.title, titleHint))
    .replace(/\{pasaje\}/g, value(fill.passage, "Juan 3:16"))
    .replace(/\{predicador\}/g, value(fill.preacher, "Nombre de quien predica"))
    .replace(/\{n\}/g, String(point?.n ?? 1))
    .replace(/\{punto\}/g, value(point?.name, `Punto ${point?.n ?? 1}`));
}

// ------------------------------------------------------------ building

/** A slide's text as it goes after a «---»: with its frontmatter, if any. */
function slideBody(markdown: string): { meta: string[]; content: string } {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(markdown.trim());
  return m
    ? {
        meta: m[1]!.split("\n").filter(l => l.trim()),
        content: markdown.trim().slice(m[0].length).trim(),
      }
    : {
        meta: [],
        content: markdown.trim(),
      };
}

/** Several slides in one text: the first one's frontmatter is the headmatter. */
export function joinSlides(slides: string[], head: Record<string, string> = {}): string {
  return slides.map((s, i) => {
    const { meta, content } = slideBody(s);
    const lines = [
      ...(i === 0
        ? Object.entries(head).map(([k, v]) => `${k}: ${v}`)
        : []),
      ...meta,
    ];
    return lines.length
      ? `---\n${lines.join("\n")}\n---\n\n${content}`
      : i === 0
        ? content
        : `---\n\n${content}`;
  }).join("\n\n").concat("\n");
}

/**
 * One slide alone, to be drawn in a miniature. Being the first one of a text
 * would make a cover of it: one that does not say its design is a text.
 */
export function previewSlide(markdown: string, head: Record<string, string> = {}): string {
  const { meta, content } = slideBody(markdown);
  return joinSlides([markdown], meta.some(l => /^layout\s*:/i.test(l)) || content.startsWith(">")
    ? head
    : { ...head, layout: "default" });
}

const TITLE_HINTS: Record<SlideTemplateKind, string> = {
  sermon: "Título de la predicación",
  study: "Título del estudio",
  kids: "Título de la historia",
  prayer: "Título",
  notices: "Título",
  celebration: "Título",
};

/** The models a new presentation has, with the points of the wizard. */
export function templateSlides(t: SlideTemplate, models: string[] | null, fill: SlideFill = {}): string[] {
  const hint = t.titleHint ?? TITLE_HINTS[t.kind];
  const chosen = t.models.filter(x => models
    ? models.includes(x.id)
    : !x.optional);
  const points = fill.points?.length
    ? fill.points
    : [undefined, undefined];
  // Each point's models together, in their order: «Punto 1», its ideas, «Punto 2»…
  const out: string[] = [];
  for (let i = 0; i < chosen.length; i++) {
    const model = chosen[i]!;
    if (model.each !== "point") {
      out.push(fillFields(model.markdown, fill, undefined, hint));
      continue;
    }
    const group: SlideModel[] = [];
    while (chosen[i]?.each === "point")
      group.push(chosen[i++]!);
    i--;
    points.forEach((name, n) => {
      for (const g of group)
        out.push(fillFields(g.markdown, fill, { name, n: n + 1 }, hint));
    });
  }
  return out;
}

/** A whole presentation from a template, with its look. */
export function buildDeck(t: SlideTemplate, lookId: string, models: string[] | null, fill: SlideFill = {}): string {
  const chosen = t.looks.find(l => l.id === lookId) ?? t.looks[0];
  const head: Record<string, string> = {
    ...(fill.title?.trim()
      ? {
          title: fill.title.trim().replace(/\n/g, " "),
        }
      : {}),
    template: t.id,
    ...chosen?.head,
  };
  return joinSlides(templateSlides(t, models, fill), head);
}

/** A model as it is inserted: the design and the text, never a look of its own. */
export function modelText(model: SlideModel): string {
  const { meta, content } = slideBody(fillFields(model.markdown, {}));
  const design = meta.filter(l => !/^(?:background|style-|deck-|template|title)\b/i.test(l.trim()));
  return design.length
    ? `---\n${design.join("\n")}\n---\n\n${content}`
    : content;
}

/** A slide of a presentation as a model of its own («Guardar como modelo»). */
export function slideAsModel(markdown: string, index: number, label: string, id: string): SlideModel | null {
  const deck = parseDeck(markdown);
  const slide = deck.slides.find(s => s.index === index);
  if (!slide)
    return null;
  const design = Object.entries(slide.meta)
    .filter(([k]) => !/^(?:background|deck-|template|title)/i.test(k) && (slide.index !== deck.slides[0]?.index || !(k in deck.head) || [
      "layout",
      "eyebrow",
      "align",
      "heading",
      "image",
      "class",
      "animate",
    ].includes(k)))
    .map(([k, v]) => `${k}: ${v}`);
  const content = slide.content.trim();
  return {
    id,
    label,
    icon: "i-tabler-bookmark",
    markdown: design.length
      ? `---\n${design.join("\n")}\n---\n\n${content}`
      : content,
  };
}

/** The template a presentation was made from (`template:` in its headmatter). */
export function templateOf(markdown: string, all: SlideTemplate[]): SlideTemplate | undefined {
  const id = parseDeck(markdown).head.template;
  return typeof id === "string"
    ? all.find(t => t.id === id)
    : undefined;
}

/** A user's template: the presentation as it is, its slides its models. */
export function templateFromDeck(markdown: string, background: string | undefined, label: string, id: string): SlideTemplate {
  const deck = parseDeck(markdown);
  const head = Object.fromEntries(Object.entries(deck.head)
    .filter(([k]) => k.startsWith("deck-"))
    .map(([k, v]) => [
      k,
      String(v),
    ]));
  const models = deck.slides.map((s, i) => slideAsModel(markdown, s.index, slideName(s.content, i), `${id}-${i}`)!).filter(Boolean);
  return {
    id,
    label,
    kind: "sermon",
    icon: "i-tabler-bookmark",
    description: `${models.length} ${models.length === 1
      ? "diapositiva"
      : "diapositivas"}, guardada desde una presentación.`,
    looks: [
      {
        id: "propio",
        label: "Como estaba",
        background: background ?? "suave",
        head,
      },
    ],
    models,
    own: true,
  };
}

function slideName(content: string, i: number): string {
  const line = /^#{1,3} (\S.*)$/m.exec(content)?.[1] ?? /^>\s*(\S.*)$/m.exec(content)?.[1] ?? "";
  const clean = line.replace(/\[\[|\]\]|[*_`\\]/g, "").trim();
  return clean.slice(0, 40) || `Diapositiva ${i + 1}`;
}
