import { nanoid } from "nanoid";

import type { Background, CultoItem, CultoSection, HymnItem, ReadingItem, ScreenItem, ScreenLayout, ScreenMoment, SectionMoment } from "~~/lib/culto";

// Plantillas de culto: un culto ya armado del que se parte, con las
// pantallas de cada domingo en sus secciones y los huecos que quedan por
// completar (el himno de apertura, la lectura, el título del sermón). Como
// en la galería de Canva, pero cada hueco sabe lo que es: un himno sin
// número, una lectura sin cita, una pantalla con su `todo`.
//
// Las de fábrica están aquí; las de cada iglesia se guardan en este equipo
// («Guardar como plantilla», el store de plantillas). Las dos son lo mismo:
// elementos y secciones sin fecha, que se copian con ids nuevos.

export type TemplateKind = "dominical" | "cena" | "oracion" | "bautismo" | "propia";

export const TEMPLATE_KIND_LABELS: Record<TemplateKind, string> = {
  dominical: "Dominical",
  cena: "Santa Cena",
  oracion: "Oración",
  bautismo: "Bautismo",
  propia: "Mis plantillas",
};

export type CultoTemplate = {
  id: string;
  name: string;
  /** Una línea bajo el nombre. */
  description: string;
  kind: TemplateKind;
  /** Sus fondos: claros (texto oscuro) u oscuros. */
  tone: "dark" | "light";
  /** Los elementos, en orden. Un himno o una lectura sin himnario ni versión toma los del equipo. */
  items: CultoItem[];
  sections: CultoSection[];
  /** Hecha en este equipo («Guardar como plantilla»). */
  own?: boolean;
  createdAt?: number;
};

// ------------------------------------------------------------ armado

type Spec
  = | { kind: "hymn"; todo: string; bg?: string }
    | { kind: "reading"; reference?: string; todo?: string; bg?: string }
    | { kind: "screen"; moment?: ScreenMoment; layout: ScreenLayout; eyebrow?: string; title?: string; body?: string; reference?: string; todo?: string; bg?: string };

type Part = { section?: { moment: SectionMoment; title: string }; items: Spec[] };

function gallery(id: string | undefined): Background | undefined {
  return id
    ? { kind: "gallery", id }
    : undefined;
}

/** Ids fijos (no importa: se cambian al usarla) para que la plantilla sea siempre la misma. */
function assemble(id: string, parts: Part[]): Pick<CultoTemplate, "items" | "sections"> {
  const items: CultoItem[] = [];
  const sections: CultoSection[] = [];
  parts.forEach((part, p) => {
    const sectionId = part.section
      ? `${id}-s${p}`
      : undefined;
    if (part.section)
      sections.push({ id: sectionId!, moment: part.section.moment, title: part.section.title });
    part.items.forEach((spec, i) => {
      const base = {
        id: `${id}-${p}-${i}`,
        ...(sectionId
          ? { sectionId }
          : {}),
        ...(gallery(spec.bg)
          ? {
              background: gallery(spec.bg),
            }
          : {}),
        ...(spec.todo
          ? { todo: spec.todo }
          : {}),
      };
      if (spec.kind === "hymn") {
        items.push({
          ...base,
          kind: "hymn",
          songbookId: "",
          songId: 0,
        } satisfies HymnItem);
      }
      else if (spec.kind === "reading") {
        items.push({
          ...base,
          kind: "reading",
          reference: spec.reference ?? "",
          versionId: "",
          mode: "fit",
        } satisfies ReadingItem);
      }
      else {
        items.push({
          ...base,
          kind: "screen",
          ...(spec.moment
            ? { moment: spec.moment }
            : {}),
          layout: spec.layout,
          eyebrow: spec.eyebrow ?? "",
          title: spec.title ?? "",
          body: spec.body ?? "",
          reference: spec.reference ?? "",
        } satisfies ScreenItem);
      }
    });
  });
  return { items, sections };
}

/** Los fondos de cada momento, oscuros y claros (de la galería de Acapela). */
const LOOKS = {
  dark: {
    welcome: "bienvenida-amanecer",
    prayer: "oracion-vela",
    hymns: "general-mar-de-noche",
    word: "palabra-libro-luz",
    sermon: "predica-cruz",
    supper: "cena-copa-pan",
    offering: "ofrenda-trigo-dorado",
    notices: "anuncios-lineas",
    farewell: "despedida-atardecer",
    baptism: "predica-monte",
  },
  light: {
    welcome: "claro-bienvenida-manana",
    prayer: "claro-oracion-nubes",
    hymns: "claro-general-acuarela",
    word: "claro-palabra-pagina",
    sermon: "claro-predica-cruz",
    supper: "claro-cena-pan",
    offering: "claro-ofrenda-brote",
    notices: "claro-anuncios-formas",
    farewell: "claro-despedida-camino",
    baptism: "claro-predica-monte",
  },
};
type Look = typeof LOOKS.dark;

const hymn = (todo: string, bg: Look): Spec => ({ kind: "hymn", todo, bg: bg.hymns });

function sermon(bg: Look, reading?: string): Part {
  return {
    section: { moment: "sermon", title: "Sermón" },
    items: [
      reading
        ? { kind: "reading", reference: reading, bg: bg.word }
        : { kind: "reading", todo: "Elegir la lectura del sermón", bg: bg.word },
      {
        kind: "screen",
        moment: "sermon",
        layout: "title",
        eyebrow: "Sermón",
        title: "Título del sermón",
        reference: "Predicador · Pasaje",
        todo: "Escribir el título del sermón",
        bg: bg.sermon,
      },
    ],
  };
}

function offering(bg: Look): Part {
  return {
    section: { moment: "offering", title: "Ofrenda" },
    items: [
      {
        kind: "screen",
        moment: "offering",
        layout: "quote",
        eyebrow: "Ofrenda",
        title: "«Dios ama al dador alegre».",
        reference: "2 Corintios 9:7",
        bg: bg.offering,
      },
    ],
  };
}

function notices(bg: Look): Part {
  return {
    section: { moment: "notices", title: "Anuncios" },
    items: [
      {
        kind: "screen",
        moment: "notices",
        layout: "text",
        eyebrow: "Anuncios",
        title: "Esta semana",
        todo: "Escribir los anuncios",
        bg: bg.notices,
      },
    ],
  };
}

function farewell(bg: Look, title = "Vayan en paz", reference = "Números 6:24"): Part {
  return {
    section: { moment: "farewell", title: "Despedida" },
    items: [
      {
        kind: "screen",
        moment: "farewell",
        layout: "title",
        title,
        reference,
        bg: bg.farewell,
      },
    ],
  };
}

function dominical(tone: "dark" | "light"): CultoTemplate {
  const bg = LOOKS[tone];
  const id = tone === "dark"
    ? "dominical"
    : "dominical-claro";
  return {
    id,
    name: tone === "dark"
      ? "Culto dominical"
      : "Dominical claro",
    description: "Bienvenida, alabanza, sermón, ofrenda, anuncios y despedida.",
    kind: "dominical",
    tone,
    ...assemble(id, [
      {
        section: { moment: "welcome", title: "Bienvenida" },
        items: [
          {
            kind: "screen",
            moment: "welcome",
            layout: "title",
            eyebrow: "Bienvenidos",
            title: "Nos alegra verte hoy",
            bg: bg.welcome,
          },
        ],
      },
      {
        items: [
          {
            kind: "screen",
            moment: "prayer",
            layout: "title",
            title: "Oremos",
            bg: bg.prayer,
          },
        ],
      },
      {
        section: { moment: "hymns", title: "Alabanza" },
        items: [
          hymn("Elegir el himno de apertura", bg),
          hymn("Elegir el segundo himno", bg),
        ],
      },
      sermon(bg),
      offering(bg),
      notices(bg),
      {
        section: { moment: "hymns", title: "Himno final" },
        items: [
          hymn("Elegir el himno final", bg),
        ],
      },
      farewell(bg),
    ]),
  };
}

function cena(): CultoTemplate {
  const bg = LOOKS.dark;
  const id = "santa-cena";
  return {
    id,
    name: "Culto con Santa Cena",
    description: "La Cena del Señor con su lectura y su himno, después del sermón.",
    kind: "cena",
    tone: "dark",
    ...assemble(id, [
      {
        section: { moment: "welcome", title: "Bienvenida" },
        items: [
          {
            kind: "screen",
            moment: "welcome",
            layout: "title",
            eyebrow: "Bienvenidos",
            title: "Celebramos la Cena del Señor",
            bg: bg.welcome,
          },
        ],
      },
      {
        section: { moment: "hymns", title: "Alabanza" },
        items: [
          hymn("Elegir el himno de apertura", bg),
        ],
      },
      sermon(bg),
      {
        section: { moment: "supper", title: "Santa Cena" },
        items: [
          {
            kind: "screen",
            moment: "supper",
            layout: "quote",
            eyebrow: "Santa Cena",
            title: "«Haced esto en memoria de mí».",
            reference: "1 Corintios 11:24",
            bg: bg.supper,
          },
          { kind: "reading", reference: "1 Corintios 11:23-26", bg: bg.word },
          hymn("Elegir el himno de la Cena", bg),
        ],
      },
      offering(bg),
      farewell(bg),
    ]),
  };
}

function oracion(): CultoTemplate {
  const bg = LOOKS.dark;
  const id = "oracion";
  return {
    id,
    name: "Culto de oración",
    description: "Una lectura, los motivos de oración y un himno.",
    kind: "oracion",
    tone: "dark",
    ...assemble(id, [
      {
        section: { moment: "welcome", title: "Bienvenida" },
        items: [
          {
            kind: "screen",
            moment: "welcome",
            layout: "title",
            eyebrow: "Bienvenidos",
            title: "Noche de oración",
            bg: bg.prayer,
          },
        ],
      },
      {
        items: [
          { kind: "reading", todo: "Elegir la lectura", bg: bg.word },
        ],
      },
      {
        section: { moment: "prayer", title: "Oración" },
        items: [
          {
            kind: "screen",
            moment: "prayer",
            layout: "title",
            title: "Oremos",
            reference: "«Orad sin cesar». 1 Tesalonicenses 5:17",
            bg: bg.prayer,
          },
          {
            kind: "screen",
            moment: "prayer",
            layout: "text",
            eyebrow: "Oramos por",
            title: "Motivos de oración",
            todo: "Escribir los motivos de oración",
            bg: bg.hymns,
          },
        ],
      },
      {
        section: { moment: "hymns", title: "Alabanza" },
        items: [
          hymn("Elegir el himno", bg),
        ],
      },
      farewell(bg, "Que el Señor te guarde", "Números 6:24"),
    ]),
  };
}

function bautismo(): CultoTemplate {
  const bg = LOOKS.dark;
  const id = "bautismo";
  return {
    id,
    name: "Culto de bautismo",
    description: "Quienes se bautizan, el sermón y el bautismo.",
    kind: "bautismo",
    tone: "dark",
    ...assemble(id, [
      {
        section: { moment: "welcome", title: "Bienvenida" },
        items: [
          {
            kind: "screen",
            moment: "welcome",
            layout: "title",
            eyebrow: "Hoy celebramos",
            title: "Bautismos",
            reference: "Nombres de quienes se bautizan",
            todo: "Escribir los nombres de quienes se bautizan",
            bg: bg.baptism,
          },
        ],
      },
      {
        section: { moment: "hymns", title: "Alabanza" },
        items: [
          hymn("Elegir el himno de apertura", bg),
        ],
      },
      sermon(bg, "Romanos 6:3-4"),
      {
        section: { moment: "other", title: "Bautismo" },
        items: [
          {
            kind: "screen",
            moment: "other",
            layout: "quote",
            eyebrow: "Bautismo",
            title: "«Id, y haced discípulos a todas las naciones, bautizándolos».",
            reference: "Mateo 28:19",
            bg: bg.baptism,
          },
          hymn("Elegir el himno del bautismo", bg),
        ],
      },
      farewell(bg),
    ]),
  };
}

/** Las plantillas de fábrica, en el orden de la galería. */
export const BUILT_IN_TEMPLATES: CultoTemplate[] = [
  dominical("dark"),
  dominical("light"),
  cena(),
  oracion(),
  bautismo(),
];

// ------------------------------------------------------------ uso

/** A deep copy that also takes reactive data (structuredClone does not). */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export type TemplateColors = "template" | "church";

/**
 * Los elementos y secciones de un culto nuevo hecho de una plantilla: con
 * ids nuevos, el himnario y la versión del equipo donde no dicen cuál, y
 * sin los fondos propios si se eligieron los colores de la iglesia.
 */
export function fromTemplate(template: CultoTemplate, options: { songbookId: string; versionId: string; colors: TemplateColors }): { items: CultoItem[]; sections: CultoSection[] } {
  const sectionIds = new Map(template.sections.map(s => [
    s.id,
    nanoid(8),
  ]));
  const sections = template.sections.map(s => ({
    ...plain(s),
    id: sectionIds.get(s.id)!,
  }));
  const items = template.items.map((source) => {
    const item = {
      ...plain(source),
      id: nanoid(8),
    } as CultoItem;
    if (item.sectionId)
      item.sectionId = sectionIds.get(item.sectionId);
    if (!item.sectionId)
      delete item.sectionId;
    if (options.colors === "church")
      delete item.background;
    if (item.kind === "hymn" && !item.songbookId)
      item.songbookId = options.songbookId;
    if (item.kind === "reading" && !item.versionId)
      item.versionId = options.versionId;
    return item;
  });
  return { items, sections };
}

/**
 * Una plantilla hecha de un culto («Guardar como plantilla»): sin lo
 * insertado en vivo; con `open`, los himnos y las lecturas quedan por
 * elegir, para que cada domingo se completen.
 */
export function templateOf(source: { items: CultoItem[]; sections?: CultoSection[] }, name: string, open: boolean): CultoTemplate {
  const items = source.items
    .filter(i => !i.inserted)
    .map((i) => {
      const item = plain(i) as CultoItem;
      if (open && item.kind === "hymn") {
        item.songId = 0;
        item.todo = "Elegir el himno";
      }
      if (open && item.kind === "reading") {
        item.reference = "";
        item.todo = "Elegir la lectura";
      }
      return item;
    });
  const used = new Set(items.map(i => i.sectionId).filter(Boolean));
  const light = items.filter(i => i.background?.kind === "gallery" && i.background.id.startsWith("claro-")).length;
  return {
    id: nanoid(10),
    name,
    description: `${items.length} ${items.length === 1
      ? "elemento"
      : "elementos"}, hecha en este equipo.`,
    kind: "propia",
    tone: light > items.length / 2
      ? "light"
      : "dark",
    items,
    sections: (source.sections ?? []).filter(s => used.has(s.id)).map(s => plain(s)),
    own: true,
    createdAt: Date.now(),
  };
}
