import type { Background, NoticeKind, ScreenItem, SectionMoment } from "~~/lib/culto";

import { isLightPlate, isPlate, plateUrl } from "~/utils/culto/plates";

// Acapela's gallery of backgrounds (public/img/culto/fondos, drawn by
// scripts/culto-backgrounds.mjs): original illustrations, dark and calm in
// the middle so the text reads on them. Each one says which moments it is
// for, so the picker offers those first.

export type GalleryBackground = {
  /** Kept in saved services: never changes. */
  id: string;
  /** What is written in Markdown slides (`image: lampara`): short, plain Spanish, no accents. */
  name: string;
  label: string;
  /** Moments it suits; "reading" for Bible readings. Empty: any screen. */
  for: (SectionMoment | "reading")[];
  /** Light: the text on it is dark. */
  light?: boolean;
  /**
   * What it shows is at one side: cut to a narrower box (beside a text), it
   * keeps that side. «all»: at both, so it is not cut. None: in the middle.
   */
  focus?: "left" | "right" | "all";
};

export const GALLERY: GalleryBackground[] = [
  // The scenes each new slide comes with (scripts/culto-scenes.mjs).
  {
    id: "bienvenida-montes",
    name: "montes-al-amanecer",
    label: "Amanecer en los montes",
    for: ["welcome"],
  },
  {
    id: "himnos-pentagrama",
    name: "pentagrama",
    label: "Pentagrama de luz",
    for: ["hymns"],
  },
  {
    id: "oracion-lago",
    name: "lago-de-noche",
    label: "Noche junto al lago",
    for: ["prayer"],
  },
  {
    id: "cena-mesa",
    name: "mesa-servida",
    label: "La mesa servida",
    for: ["supper"],
    focus: "right",
  },
  {
    id: "ofrenda-trigal",
    name: "trigo-al-sol",
    label: "Trigo al sol",
    for: ["offering"],
  },
  {
    id: "palabra-biblia",
    name: "biblia",
    label: "La Biblia abierta",
    for: ["sermon", "reading"],
  },
  {
    id: "anuncios-ondas",
    name: "ondas-de-color",
    label: "Ondas de color",
    for: ["notices"],
  },
  {
    id: "despedida-mar",
    name: "mar-dorado",
    label: "Mar dorado",
    for: ["farewell"],
  },
  {
    id: "general-hilos",
    name: "hilos-de-luz",
    label: "Hilos de luz",
    for: [],
  },
  {
    id: "anuncios-luces",
    name: "guirnaldas",
    label: "Guirnaldas de luces",
    for: ["notices"],
  },
  {
    id: "oracion-velas",
    name: "velas",
    label: "Velas encendidas",
    for: ["prayer", "notices"],
  },
  {
    id: "anuncios-confeti",
    name: "confeti",
    label: "Confeti",
    for: ["notices"],
  },
  // The illustrations (scripts/culto-backgrounds.mjs).
  {
    id: "cena-copa-pan",
    name: "copa-y-pan",
    label: "La copa y el pan",
    for: ["supper"],
    focus: "right",
  },
  {
    id: "cena-trigo-uvas",
    name: "trigo-y-uvas",
    label: "Trigo y uvas",
    for: ["supper"],
    focus: "all",
  },
  {
    id: "ofrenda-trigo-dorado",
    name: "campo-de-trigo",
    label: "Campo de trigo",
    for: ["offering"],
  },
  {
    id: "ofrenda-semilla",
    name: "semilla",
    label: "La semilla",
    for: ["offering"],
  },
  {
    id: "palabra-libro-luz",
    name: "libro-abierto",
    label: "El libro abierto",
    for: ["sermon", "reading"],
  },
  {
    id: "palabra-lampara",
    name: "lampara",
    label: "Lámpara a mis pies",
    for: ["sermon", "reading"],
    focus: "left",
  },
  {
    id: "lectura-pergamino",
    name: "pergamino",
    label: "Pergamino",
    for: ["reading", "sermon"],
  },
  {
    id: "bienvenida-amanecer",
    name: "amanecer",
    label: "Amanecer",
    for: ["welcome"],
  },
  {
    id: "bienvenida-puerta",
    name: "puerta-abierta",
    label: "La puerta abierta",
    for: ["welcome"],
    focus: "right",
  },
  {
    id: "oracion-vela",
    name: "vela",
    label: "Una vela",
    for: ["prayer"],
  },
  {
    id: "oracion-estrellas",
    name: "noche-estrellada",
    label: "Noche estrellada",
    for: ["prayer"],
  },
  {
    id: "anuncios-geometrico",
    name: "formas",
    label: "Formas",
    for: ["notices"],
  },
  {
    id: "anuncios-lineas",
    name: "lineas",
    label: "Líneas",
    for: ["notices"],
  },
  {
    id: "despedida-atardecer",
    name: "atardecer",
    label: "Atardecer en el mar",
    for: ["farewell"],
  },
  {
    id: "despedida-camino",
    name: "camino",
    label: "El camino",
    for: ["farewell"],
  },
  {
    id: "general-suave",
    name: "suave",
    label: "Suave",
    for: [],
  },
  // Light ones, for dark text.
  {
    id: "claro-cena-lino",
    name: "copa-y-pan-claro",
    label: "Copa y pan, claro",
    for: ["supper"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-ofrenda-trigal",
    name: "trigal",
    label: "Trigal claro",
    for: ["offering"],
    light: true,
  },
  {
    id: "claro-palabra-pagina",
    name: "pagina-abierta",
    label: "Página abierta",
    for: ["sermon", "reading"],
    light: true,
  },
  {
    id: "claro-bienvenida-manana",
    name: "amanecer-claro",
    label: "Mañana",
    for: ["welcome"],
    light: true,
  },
  {
    id: "claro-oracion-nubes",
    name: "nubes",
    label: "Nubes",
    for: ["prayer"],
    light: true,
  },
  {
    id: "claro-anuncios-formas",
    name: "formas-claras",
    label: "Formas claras",
    for: ["notices"],
    light: true,
  },
  {
    id: "claro-despedida-mar",
    name: "mar",
    label: "Mar al atardecer",
    for: ["farewell"],
    light: true,
  },
  {
    id: "claro-suave",
    name: "suave-claro",
    label: "Claro suave",
    for: [],
    light: true,
  },
  {
    id: "claro-cena-trigo-uvas",
    name: "trigo-y-uvas-claro",
    label: "Trigo y uvas, claro",
    for: ["supper"],
    light: true,
    focus: "all",
  },
  {
    id: "claro-ofrenda-brote",
    name: "brote",
    label: "Brote",
    for: ["offering"],
    light: true,
  },
  {
    id: "claro-palabra-lampara",
    name: "lampara-clara",
    label: "Lámpara, clara",
    for: ["sermon", "reading"],
    light: true,
    focus: "left",
  },
  {
    id: "claro-lectura-rollo",
    name: "rollo",
    label: "Rollo",
    for: ["reading", "sermon"],
    light: true,
  },
  {
    id: "claro-bienvenida-puerta",
    name: "puerta-clara",
    label: "Puerta, clara",
    for: ["welcome"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-oracion-vela",
    name: "vela-clara",
    label: "Vela, clara",
    for: ["prayer"],
    light: true,
  },
  {
    id: "claro-anuncios-lineas",
    name: "lineas-claras",
    label: "Líneas claras",
    for: ["notices"],
    light: true,
  },
  {
    id: "claro-despedida-camino",
    name: "camino-claro",
    label: "Camino claro",
    for: ["farewell"],
    light: true,
  },
  // More dark ones (2026-12).
  {
    id: "bienvenida-ventana",
    name: "ventana",
    label: "La ventana",
    for: ["welcome"],
    focus: "right",
  },
  {
    id: "general-ondas",
    name: "ondas",
    label: "Ondas",
    for: [],
  },
  {
    id: "oracion-aurora",
    name: "aurora",
    label: "Aurora",
    for: ["prayer"],
  },
  {
    id: "cena-pan-partido",
    name: "pan-partido",
    label: "El pan partido",
    for: ["supper"],
    focus: "right",
  },
  {
    id: "ofrenda-olivo",
    name: "olivo",
    label: "Rama de olivo",
    for: ["offering"],
    focus: "right",
  },
  {
    id: "anuncios-puntos",
    name: "puntos",
    label: "Puntos",
    for: ["notices"],
  },
  {
    id: "despedida-montes",
    name: "montes",
    label: "Montes al anochecer",
    for: ["farewell"],
  },
  {
    id: "general-bosque",
    name: "bosque",
    label: "Bosque",
    for: [],
  },
  {
    id: "general-mar-de-noche",
    name: "mar-de-noche",
    label: "Mar de noche",
    for: [],
    focus: "right",
  },
  {
    id: "general-oro",
    name: "oro",
    label: "Hilo de oro",
    for: [],
  },
  // For preaching: a wide calm middle for a title and a verse.
  {
    id: "predica-cruz",
    name: "cruz",
    label: "La cruz en el monte",
    for: ["sermon"],
    focus: "right",
  },
  {
    id: "predica-monte",
    name: "monte",
    label: "El monte",
    for: ["sermon"],
  },
  {
    id: "predica-rayos",
    name: "rayos-de-luz",
    label: "Rayos de luz",
    for: ["sermon"],
  },
  {
    id: "predica-cayado",
    name: "cayado",
    label: "El cayado",
    for: ["sermon"],
    focus: "right",
  },
  {
    id: "predica-vid",
    name: "vid",
    label: "La vid",
    for: ["sermon"],
    focus: "right",
  },
  {
    id: "predica-roca",
    name: "roca",
    label: "La roca",
    for: ["sermon"],
    focus: "left",
  },
  {
    id: "predica-sembrador",
    name: "sembrador",
    label: "El sembrador",
    for: ["sermon"],
  },
  {
    id: "predica-ancla",
    name: "ancla",
    label: "El ancla",
    for: ["sermon"],
    focus: "left",
  },
  {
    id: "predica-paloma",
    name: "paloma",
    label: "La paloma",
    for: ["sermon"],
    focus: "right",
  },
  {
    id: "predica-tumba-vacia",
    name: "tumba-vacia",
    label: "La tumba vacía",
    for: ["sermon"],
    focus: "right",
  },
  // More light ones (2026-12).
  {
    id: "claro-bienvenida-ventana",
    name: "ventana-clara",
    label: "Ventana, clara",
    for: ["welcome"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-general-ondas",
    name: "ondas-claras",
    label: "Ondas claras",
    for: [],
    light: true,
  },
  {
    id: "claro-oracion-cielo",
    name: "cielo",
    label: "Cielo abierto",
    for: ["prayer"],
    light: true,
  },
  {
    id: "claro-cena-pan",
    name: "pan-claro",
    label: "Pan, claro",
    for: ["supper"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-ofrenda-olivo",
    name: "olivo-claro",
    label: "Olivo, claro",
    for: ["offering"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-anuncios-puntos",
    name: "puntos-claros",
    label: "Puntos claros",
    for: ["notices"],
    light: true,
  },
  {
    id: "claro-despedida-colinas",
    name: "colinas",
    label: "Colinas",
    for: ["farewell"],
    light: true,
  },
  {
    id: "claro-general-abedules",
    name: "abedules",
    label: "Abedules",
    for: [],
    light: true,
  },
  {
    id: "claro-general-lago",
    name: "lago",
    label: "Lago",
    for: [],
    light: true,
  },
  {
    id: "claro-general-acuarela",
    name: "acuarela",
    label: "Acuarela",
    for: [],
    light: true,
  },
  // For preaching, light.
  {
    id: "claro-predica-cruz",
    name: "cruz-clara",
    label: "La cruz, clara",
    for: ["sermon"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-predica-monte",
    name: "monte-claro",
    label: "El monte, claro",
    for: ["sermon"],
    light: true,
  },
  {
    id: "claro-predica-rayos",
    name: "rayos-claros",
    label: "Rayos claros",
    for: ["sermon"],
    light: true,
  },
  {
    id: "claro-predica-oveja",
    name: "ovejas",
    label: "Las ovejas",
    for: ["sermon"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-predica-vid",
    name: "vid-clara",
    label: "La vid, clara",
    for: ["sermon"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-predica-roca",
    name: "roca-clara",
    label: "La roca, clara",
    for: ["sermon"],
    light: true,
    focus: "left",
  },
  {
    id: "claro-predica-surcos",
    name: "surcos",
    label: "Surcos",
    for: ["sermon"],
    light: true,
  },
  {
    id: "claro-predica-ancla",
    name: "ancla-clara",
    label: "El ancla, clara",
    for: ["sermon"],
    light: true,
    focus: "left",
  },
  {
    id: "claro-predica-paloma",
    name: "paloma-clara",
    label: "La paloma, clara",
    for: ["sermon"],
    light: true,
    focus: "right",
  },
  {
    id: "claro-predica-fuente",
    name: "fuente",
    label: "La fuente",
    for: ["sermon"],
    light: true,
  },
];

const MOMENT_SCENES: Partial<Record<SectionMoment, string>> = {
  welcome: "bienvenida-montes",
  prayer: "oracion-lago",
  supper: "cena-mesa",
  offering: "ofrenda-trigal",
  sermon: "palabra-biblia",
  notices: "anuncios-ondas",
  farewell: "despedida-mar",
};
const NOTICE_SCENES: Record<NoticeKind, string> = {
  event: "anuncios-luces",
  prayer: "oracion-velas",
  birthdays: "anuncios-confeti",
};

/** The scene a ready-made slide comes with; none for a blank one or a picture. */
export function sceneFor(item: Pick<ScreenItem, "layout" | "moment" | "notice">): Background | undefined {
  const id = item.notice
    ? NOTICE_SCENES[item.notice.kind]
    : item.layout === "logo"
      ? "general-hilos"
      : item.moment && MOMENT_SCENES[item.moment];
  return id
    ? { kind: "gallery", id }
    : undefined;
}

/** What a hymn shows, and all in a «Himnos» section (it has no slide to open it). */
export const HYMNS_SCENE: Background = { kind: "gallery", id: "himnos-pentagrama" };

/** Whether a gallery background is light (its text goes dark). */
export function isLightGallery(id: string): boolean {
  return isLightPlate(id) || !!GALLERY.find(g => g.id === id)?.light;
}

/** A gallery picture by what is written: its name, or its id (as it was written before names). */
export function galleryByName(value: string): GalleryBackground | undefined {
  const v = value.trim().toLowerCase();
  return GALLERY.find(g => g.name === v) ?? GALLERY.find(g => g.id === v);
}

/** The name written for a gallery picture, by its id. */
export function galleryName(id: string): string {
  return GALLERY.find(g => g.id === id)?.name ?? id;
}

export function galleryUrl(id: string): string {
  return isPlate(id)
    ? plateUrl(id)
    : `/img/culto/fondos/${id}.webp`;
}

export function galleryThumb(id: string): string {
  return isPlate(id)
    ? plateUrl(id)
    : `/img/culto/fondos/mini/${id}.webp`;
}
