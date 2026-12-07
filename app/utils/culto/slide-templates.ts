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

export type SlideModel = {
  id: string;
  label: string;
  icon: string;
  /** One slide: its frontmatter (only design: layout, align…) and its text. */
  markdown: string;
  /** Repeated once for each point of the wizard («Punto»). */
  each?: "point";
};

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

export type SlideTemplateKind = "sermon" | "study" | "kids" | "notices" | "celebration";
export const SLIDE_TEMPLATE_KIND_LABELS: Record<SlideTemplateKind, string> = {
  sermon: "Predicación",
  study: "Estudio",
  kids: "Niños",
  notices: "Anuncios",
  celebration: "Celebraciones",
};

export type SlideTemplate = {
  id: string;
  label: string;
  kind: SlideTemplateKind;
  description: string;
  icon: string;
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

// ------------------------------------------------------------ models

function m(id: string, label: string, icon: string, markdown: string, each?: "point"): SlideModel {
  return {
    id,
    label,
    icon,
    markdown,
    ...(each
      ? { each }
      : {}),
  };
}

/** For any presentation: the slides every talk has. */
export const COMMON_MODELS: SlideModel[] = [
  m("portada", "Portada", "i-tabler-layout-board", `---
layout: cover
---

# [[Título]]

[[Una línea que lo presenta]]`),
  m("seccion", "Sección", "i-tabler-separator", `---
layout: section
---

# [[Nombre de la parte]]`),
  m("puntos", "Lista de ideas", "i-tabler-list-details", `## [[Título de la diapositiva]]

<v-clicks>

- [[Una idea, en una línea]]
- [[Otra idea]]
- [[Una más]]

</v-clicks>`),
  m("texto", "Título y texto", "i-tabler-align-left", `## [[Título de la diapositiva]]

[[Un párrafo corto: lo que se dice, en pocas palabras.]]`),
  m("cita", "Cita bíblica", "i-tabler-quote", `> [[El texto del versículo, tal como se lee.]]
> — [[Libro 0:0]]`),
  m("frase", "Frase grande", "i-tabler-letter-case", `---
layout: statement
---

# [[Una sola frase, grande]]`),
  m("pregunta", "Pregunta", "i-tabler-help-hexagon", `---
layout: center
eyebrow: Para pensar
---

# [[¿Una pregunta para la congregación?]]`),
  m("dos-columnas", "Dos columnas", "i-tabler-columns-2", `---
layout: two-cols
---

## [[Comparación]]

- [[De un lado]]
- [[Otra cosa]]

::right::

- [[Del otro lado]]
- [[Otra cosa]]`),
  m("imagen", "Imagen y texto", "i-tabler-photo", `---
layout: image-right
image: semilla
---

## [[Título de la diapositiva]]

[[Lo que la imagen ayuda a decir.]]`),
  m("dato", "Un dato", "i-tabler-number", `---
layout: fact
---

# [[3.000]]

[[Lo que significa ese número]]`),
  m("agenda", "Agenda", "i-tabler-calendar-time", `---
layout: agenda
---

## [[Esta semana]]

- 19:00 [[Estudio bíblico]]
- 20:00 [[Ensayo del coro]]
- 10:00 [[Culto dominical]]`),
  m("cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[Gracias por estar hoy]]

[[Una invitación o una bendición para salir]]`),
];

/** One of the common models by its id, copied (to change it in a template). */
function common(id: string, change?: (markdown: string) => string): SlideModel {
  const found = COMMON_MODELS.find(x => x.id === id)!;
  return change
    ? {
        ...found,
        markdown: change(found.markdown),
      }
    : found;
}

// ------------------------------------------------------------ looks

function look(id: string, label: string, background: string, head: Record<string, string>, light = false): SlideLook {
  return {
    id,
    label,
    background,
    head,
    ...(light
      ? { light }
      : {}),
  };
}

// ------------------------------------------------------------ templates

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  {
    id: "predicacion",
    label: "Predicación",
    kind: "sermon",
    icon: "i-tabler-microphone",
    description: "Portada con el pasaje, una sección para cada punto con sus ideas, el versículo clave, una pregunta y el cierre.",
    looks: [
      look("lampara", "Lámpara", "lampara", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("pagina", "Página clara", "pagina-abierta", { "deck-style-title": "merriweather", "deck-animate": "fade" }, true),
      look("cruz", "La cruz", "cruz", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "clarify" }),
    ],
    models: [
      m("p-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: {pasaje}
---

# {título}

{predicador}`),
      m("p-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      m("p-punto", "Punto", "i-tabler-separator", `---
layout: section
eyebrow: Punto {n}
---

# {punto}`, "point"),
      m("p-ideas", "Ideas del punto", "i-tabler-list-details", `## {punto}

<v-clicks>

- [[Lo primero que se explica]]
- [[Lo segundo, con su ejemplo]]
- [[Cómo se vive hoy]]

</v-clicks>`, "point"),
      m("p-clave", "Versículo clave", "i-tabler-quote", `---
layout: statement
---

# [[El versículo que resume todo]]

[[Libro 0:0]]`),
      common("pregunta"),
      m("p-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[Una frase para llevar a casa]]

{pasaje}`),
    ],
  },
  {
    id: "serie",
    label: "Serie por semanas",
    kind: "sermon",
    icon: "i-tabler-stack-2",
    description: "Para una serie: el nombre de la serie y el número del mensaje, un repaso de la semana pasada, las partes de hoy y lo que viene.",
    looks: [
      look("montes", "Montes", "montes", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("ondas", "Ondas claras", "ondas-claras", { "deck-style-title": "figtree", "deck-animate": "fade" }, true),
    ],
    models: [
      m("s-portada", "Portada de la serie", "i-tabler-layout-board", `---
layout: cover
eyebrow: "[[Nombre de la serie]] · Mensaje [[2]]"
---

# {título}

{pasaje}`),
      m("s-repaso", "Repaso", "i-tabler-history", `---
eyebrow: La semana pasada
---

## [[Título del mensaje anterior]]

<v-clicks>

- [[Lo que aprendimos]]
- [[Lo que nos quedó para pensar]]

</v-clicks>`),
      m("s-punto", "Parte de hoy", "i-tabler-separator", `---
layout: section
eyebrow: "{n}"
---

# {punto}`, "point"),
      m("s-texto", "Explicación", "i-tabler-align-left", `## {punto}

[[Lo que dice el pasaje, explicado en pocas líneas.]]

> [[El versículo que lo sostiene.]]
> — {pasaje}`, "point"),
      m("s-viene", "Lo que viene", "i-tabler-arrow-right", `---
layout: center
eyebrow: La semana que viene
---

# [[Título del próximo mensaje]]`),
    ],
  },
  {
    id: "estudio",
    label: "Estudio bíblico",
    kind: "study",
    icon: "i-tabler-book-2",
    description: "Para estudiar en grupo: el pasaje, el contexto, preguntas para conversar en cada parte y la aplicación.",
    looks: [
      look("pergamino", "Pergamino", "pergamino", { "deck-style-title": "merriweather", "deck-style-body": "literata", "deck-animate": "fade" }),
      look("rollo", "Rollo claro", "rollo", { "deck-style-title": "merriweather", "deck-animate": "fade" }, true),
    ],
    models: [
      m("e-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Estudio bíblico
---

# {título}

{pasaje}`),
      m("e-contexto", "Contexto", "i-tabler-map-2", `---
layout: two-cols
---

## Contexto

- **Quién escribe:** [[autor]]
- **A quién:** [[destinatarios]]

::right::

- **Cuándo:** [[época]]
- **Por qué:** [[la situación]]`),
      m("e-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      m("e-parte", "Parte del pasaje", "i-tabler-separator", `---
layout: section
eyebrow: Parte {n}
---

# {punto}`, "point"),
      m("e-preguntas", "Preguntas para conversar", "i-tabler-messages", `---
eyebrow: Conversemos
---

## {punto}

<v-clicks>

1. [[¿Qué dice el texto?]]
2. [[¿Qué significa?]]
3. [[¿Qué cambia en mi vida?]]

</v-clicks>`, "point"),
      m("e-aplicacion", "Aplicación", "i-tabler-heart-handshake", `---
layout: statement
---

# [[Esta semana voy a…]]`),
    ],
  },
  {
    id: "ninos",
    label: "Escuela dominical",
    kind: "kids",
    icon: "i-tabler-balloon",
    description: "Para los niños: la historia en pocas escenas con imagen, el versículo para memorizar y una pregunta.",
    looks: [
      look("colinas", "Colinas", "colinas", { "deck-style-title": "atkinson xl", "deck-style-body": "atkinson l", "deck-animate": "pop" }, true),
      look("cielo", "Cielo", "cielo", { "deck-style-title": "figtree xl", "deck-style-body": "atkinson l", "deck-animate": "pop" }, true),
    ],
    models: [
      m("n-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: La historia de hoy
---

# {título}

{pasaje}`),
      m("n-escena", "Escena de la historia", "i-tabler-photo", `---
layout: image-left
image: ovejas
---

## {punto}

[[Lo que pasó, en dos o tres frases cortas.]]`, "point"),
      m("n-versiculo", "Versículo para memorizar", "i-tabler-brain", `---
layout: statement
eyebrow: Para memorizar
---

# [[El versículo, corto]]

[[Libro 0:0]]`),
      m("n-pregunta", "Pregunta", "i-tabler-help-hexagon", `---
layout: center
eyebrow: ¿Y tú?
---

# [[¿Una pregunta para que respondan?]]`),
    ],
  },
  {
    id: "anuncios",
    label: "Anuncios de la semana",
    kind: "notices",
    icon: "i-tabler-speakerphone",
    description: "La agenda de la semana, un evento destacado con su imagen, un dato y los cumpleaños.",
    looks: [
      look("formas", "Formas", "formas", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("formas-claras", "Formas claras", "formas-claras", { "deck-style-title": "figtree", "deck-animate": "rise" }, true),
    ],
    models: [
      common("agenda"),
      m("a-evento", "Evento destacado", "i-tabler-calendar-event", `---
layout: image-right
image: puerta-abierta
eyebrow: "[[Sábado 12]] · [[18:00]]"
---

## [[Nombre del evento]]

[[Dónde es, para quién y qué hay que traer.]]`),
      common("dato", md => md.replace("[[3.000]]", "[[$ 1.200]]").replace("[[Lo que significa ese número]]", "[[Lo que falta para la meta de la ofrenda misionera]]")),
      m("a-cumples", "Cumpleaños", "i-tabler-cake", `---
eyebrow: Cumpleaños de la semana
---

## ¡Felicidades!

- [[Nombre]] · [[martes]]
- [[Nombre]] · [[jueves]]`),
    ],
  },
  {
    id: "testimonio",
    label: "Testimonio o bautismo",
    kind: "celebration",
    icon: "i-tabler-droplet",
    description: "Para presentar a quien se bautiza o da su testimonio: su nombre, su versículo, su historia y la celebración.",
    looks: [
      look("lago", "Lago", "lago", { "deck-style-title": "literata", "deck-style-eyebrow": "sky", "deck-animate": "clarify" }, true),
      look("mar", "Mar de noche", "mar-de-noche", { "deck-style-title": "literata", "deck-style-eyebrow": "sky", "deck-animate": "clarify" }),
    ],
    models: [
      m("t-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Bautismo
---

# [[Nombre de quien se bautiza]]`),
      m("t-versiculo", "Su versículo", "i-tabler-quote", `> [[El versículo que eligió.]]
> — [[Libro 0:0]]`),
      m("t-historia", "Su historia", "i-tabler-message-heart", `---
layout: image-left
image: paloma
---

## [[Cómo conoció a Jesús]]

[[Dos o tres frases de su testimonio.]]`),
      m("t-celebra", "Celebración", "i-tabler-confetti", `---
layout: end
---

# ¡Bienvenido a la familia!

[[Nombre]]`),
    ],
  },
  {
    id: "cena",
    label: "Santa Cena",
    kind: "celebration",
    icon: "i-tabler-glass-full",
    description: "Las palabras de la institución en partes: el pan, la copa, un momento de examen y la acción de gracias.",
    looks: [
      look("copa", "La copa y el pan", "copa-y-pan", { "deck-style-title": "literata", "deck-style-reference": "gold", "deck-animate": "fade" }),
      look("pan", "Pan claro", "pan-claro", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
    ],
    models: [
      m("c-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
---

# La Santa Cena

Haced esto en memoria de mí`),
      m("c-examen", "Examinarse", "i-tabler-mood-empty", `---
layout: statement
---

# Pruébese cada uno a sí mismo

1 Corintios 11:28`),
      m("c-pan", "El pan", "i-tabler-bread", `> Esto es mi cuerpo que por vosotros es partido; haced esto en memoria de mí.
> — 1 Corintios 11:24`),
      m("c-copa", "La copa", "i-tabler-glass-full", `> Esta copa es el nuevo pacto en mi sangre; haced esto todas las veces que la bebiereis, en memoria de mí.
> — 1 Corintios 11:25`),
      m("c-gracias", "Acción de gracias", "i-tabler-heart", `---
layout: end
---

# [[Gracias, Señor, por tu sacrificio]]`),
    ],
  },
];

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

/** The models a new presentation has, with the points of the wizard. */
const TITLE_HINTS: Record<SlideTemplateKind, string> = {
  sermon: "Título de la predicación",
  study: "Título del estudio",
  kids: "Título de la historia",
  notices: "Título",
  celebration: "Título",
};

export function templateSlides(t: SlideTemplate, models: string[] | null, fill: SlideFill = {}): string[] {
  const hint = TITLE_HINTS[t.kind];
  const chosen = t.models.filter(x => !models || models.includes(x.id));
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
      look("propio", "Como estaba", background ?? "suave", head),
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
