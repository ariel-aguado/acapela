import type { DeckMeta, SlidePage } from "~/utils/culto/markdown";
import type { Background } from "~~/lib/culto";

// The plates of the Markdown slides: a presentation's background is a scene
// made to open it (the Bible, the lake, the cross…), so only its cover and
// its closing show it. The other slides get a picture of the same family of
// colours made for what they are (a section, a list, a picture…), and the
// ornaments that go around what is written on them: the title's band, the
// picture's frame, the list's box (page-slide.vue, «dress»).
//
// Drawn by scripts/culto-plates.mjs (public/img/culto/laminas).

export const PLATE_FAMILIES = {
  // Dark.
  palabra: [
    "bienvenida-puerta",
    "bienvenida-ventana",
    "cena-pan-partido",
    "general-oro",
    "lectura-pergamino",
    "oracion-vela",
    "oracion-velas",
    "palabra-lampara",
  ],
  gloria: [
    "palabra-biblia",
    "palabra-libro-luz",
  ],
  noche: [
    "anuncios-geometrico",
    "anuncios-lineas",
    "anuncios-puntos",
    "despedida-montes",
    "general-mar-de-noche",
    "general-suave",
    "oracion-aurora",
    "oracion-estrellas",
    "oracion-lago",
    "predica-ancla",
    "predica-monte",
    "predica-paloma",
    "predica-rayos",
    "predica-roca",
  ],
  alba: [
    "anuncios-luces",
    "bienvenida-amanecer",
    "bienvenida-montes",
    "despedida-atardecer",
    "despedida-camino",
    "despedida-mar",
    "general-hilos",
    "general-ondas",
    "predica-cayado",
    "predica-cruz",
    "predica-sembrador",
    "predica-tumba-vacia",
  ],
  trigal: [
    "ofrenda-trigal",
    "ofrenda-trigo-dorado",
  ],
  campo: [
    "general-bosque",
    "ofrenda-olivo",
    "ofrenda-semilla",
  ],
  fiesta: [
    "anuncios-confeti",
    "anuncios-ondas",
    "himnos-pentagrama",
  ],
  cena: [
    "cena-copa-pan",
    "cena-mesa",
    "cena-trigo-uvas",
    "predica-vid",
  ],
  // Light.
  papel: [
    "claro-anuncios-lineas",
    "claro-bienvenida-puerta",
    "claro-bienvenida-ventana",
    "claro-cena-lino",
    "claro-cena-pan",
    "claro-lectura-rollo",
    "claro-oracion-vela",
    "claro-palabra-lampara",
    "claro-palabra-pagina",
    "claro-predica-cruz",
    "claro-predica-rayos",
    "claro-predica-surcos",
    "claro-suave",
  ],
  cielo: [
    "claro-anuncios-puntos",
    "claro-despedida-mar",
    "claro-general-lago",
    "claro-general-ondas",
    "claro-oracion-cielo",
    "claro-oracion-nubes",
    "claro-predica-ancla",
    "claro-predica-fuente",
    "claro-predica-paloma",
    "claro-predica-roca",
  ],
  jardin: [
    "claro-cena-trigo-uvas",
    "claro-despedida-camino",
    "claro-despedida-colinas",
    "claro-general-abedules",
    "claro-ofrenda-brote",
    "claro-ofrenda-olivo",
    "claro-ofrenda-trigal",
    "claro-predica-monte",
    "claro-predica-oveja",
  ],
  acuarela: [
    "claro-anuncios-formas",
    "claro-bienvenida-manana",
    "claro-general-acuarela",
    "claro-predica-vid",
  ],
} as const satisfies Record<string, readonly string[]>;

export type PlateFamily = keyof typeof PLATE_FAMILIES;
export type PlateKind = "seccion" | "frase" | "cifra" | "texto" | "lista" | "camino" | "imagen" | "dos";

const LIGHT = new Set<string>(["papel", "cielo", "jardin", "acuarela"]);
const PREFIX = "lamina-";

/** «lamina-noche-lista»: a plate's id, as a background of the gallery. */
export function isPlate(id: string): boolean {
  return id.startsWith(PREFIX);
}
export function isLightPlate(id: string): boolean {
  return isPlate(id) && LIGHT.has(id.split("-")[1]!);
}
export function plateUrl(id: string): string {
  return `/img/culto/laminas/${id.slice(PREFIX.length)}.webp`;
}

/** The family of colours of a background of the gallery; none: not one of them. */
export function familyOf(background: Background | undefined): PlateFamily | undefined {
  if (background?.kind !== "gallery")
    return undefined;
  if (isPlate(background.id))
    return background.id.split("-")[1] as PlateFamily;
  return (Object.keys(PLATE_FAMILIES) as PlateFamily[])
    .find(f => (PLATE_FAMILIES[f] as readonly string[]).includes(background.id));
}

/** The colours of a family's ornaments, for what is drawn with its own (a diagram). */
const PLATE_COLORS: Record<PlateFamily, { ink: string; panel: string }> = {
  palabra: { ink: "#e0b46c", panel: "#140c07" },
  gloria: { ink: "#e3bb74", panel: "#070a1c" },
  noche: { ink: "#a9c8f2", panel: "#060b1c" },
  alba: { ink: "#f5b27c", panel: "#180b22" },
  trigal: { ink: "#f0c668", panel: "#170c03" },
  campo: { ink: "#d9c56e", panel: "#08120c" },
  fiesta: { ink: "#ffc861", panel: "#1a0a2e" },
  cena: { ink: "#e6b48a", panel: "#17070c" },
  papel: { ink: "#a07a42", panel: "#ffffff" },
  cielo: { ink: "#5c86b4", panel: "#ffffff" },
  jardin: { ink: "#7a9156", panel: "#ffffff" },
  acuarela: { ink: "#a8688a", panel: "#ffffff" },
};
/** Those of a slide with a plate; none: it has another background. */
export function plateColors(background: Background): { ink: string; panel: string } | undefined {
  const family = background.kind === "gallery" && isPlate(background.id)
    ? familyOf(background)
    : undefined;
  return family && PLATE_COLORS[family];
}

/** What a slide is, to be dressed; none: the presentation's scene is for it (a cover, a closing). */
export function plateKind(page: SlidePage, meta: DeckMeta, first: boolean): PlateKind | undefined {
  const asked = String(meta.layout ?? "").toLowerCase();
  if (asked === "cover" || asked === "intro" || asked === "end")
    return undefined;
  if (page.layout === "image" || asked.startsWith("image"))
    return "imagen";
  if (page.columns)
    return "dos";
  switch (page.variant) {
    case "section": return "seccion";
    case "fact": return "cifra";
    case "statement": return "frase";
    case "steps":
    case "timeline": return "camino";
    case "checklist":
    case "acrostic":
    case "agenda": return "lista";
    case "cards":
    case "stats": return "texto";
  }
  if (page.layout === "quote")
    return "frase";
  if (page.layout === "title") {
    return first && !asked
      ? undefined
      : "frase";
  }
  const html = page.pieces.map(p => p.html).join("");
  return html.includes("class=\"md-list\"") && !/<table|class="md-diagram|<pre|<img/.test(html)
    ? "lista"
    : "texto";
}

/** Whether a presentation dresses its slides (`deck-plates: none`: the same background in all). */
export function hasPlates(head: DeckMeta): boolean {
  return String(head["deck-plates"] ?? "").toLowerCase() !== "none";
}

/**
 * How a slide goes: its plate (unless it has a background of its own) and
 * the classes of its ornaments. Nothing over a colour, a photo or the
 * church's plain background, which are whole as they are.
 */
export function dressSlide(page: SlidePage, meta: DeckMeta, head: DeckMeta, first: boolean, inherited: Background): { background?: Background; dress?: string } {
  const kind = hasPlates(head)
    ? plateKind(page, meta, first)
    : undefined;
  const family = familyOf(page.background ?? inherited);
  if (!kind || !family)
    return {};
  return {
    dress: `${family} ${kind}`,
    ...(page.background
      ? {}
      : {
          background: { kind: "gallery", id: `${PREFIX}${family}-${kind}` },
        }),
  };
}
