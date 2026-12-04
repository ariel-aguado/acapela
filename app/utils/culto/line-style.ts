import type { FieldStyle } from "~~/lib/culto";

// Las letras de cada línea de una diapositiva en Markdown (antetítulo,
// título, texto y referencia): fuente, color y tamaño. Las escribe el editor
// del auditorio de SúperBiblia (app/utils/audienceDeck/lineStyle.ts allá,
// el mismo código), una clave por línea:
//
//   deck-style-title: literata gold l   ← en el primer encabezado: toda la presentación
//   style-title: merriweather xl        ← en una diapositiva: solo ella
//
// Lo que una diapositiva no dice lo toma de la presentación, y lo que
// ninguna dice queda como el tema de Acapela.

export type StyleLine = "eyebrow" | "title" | "body" | "reference";
export const STYLE_LINES: StyleLine[] = [
  "eyebrow",
  "title",
  "body",
  "reference",
];

/** Las fuentes de la proyección de Acapela (las mismas ocho, en el mismo orden). */
export const LINE_FONTS = [
  { id: "inter", label: "Inter", css: "\"Inter\", sans-serif" },
  { id: "literata", label: "Literata", css: "\"Literata\", Georgia, serif" },
  { id: "atkinson", label: "Atkinson", css: "\"Atkinson Hyperlegible\", sans-serif" },
  { id: "merriweather", label: "Merriweather", css: "\"Merriweather\", Georgia, serif" },
  { id: "figtree", label: "Figtree", css: "\"Figtree\", sans-serif" },
  { id: "open-sans", label: "Open Sans", css: "\"Open Sans\", sans-serif" },
  { id: "roboto", label: "Roboto", css: "\"Roboto\", sans-serif" },
  { id: "roboto-serif", label: "Roboto Serif", css: "\"Roboto Serif\", Georgia, serif" },
] as const;
export type LineFont = typeof LINE_FONTS[number]["id"];

/** Cinco tonos con nombre; «accent» es el del tema de la iglesia. */
export const LINE_COLORS = [
  { id: "light", label: "Claro", css: "#fbf7f0" },
  { id: "accent", label: "Acento del tema", css: "var(--proj-accent, #f29a5c)" },
  { id: "gold", label: "Dorado", css: "#e8c46a" },
  { id: "soft", label: "Suave", css: "#c9bba6" },
  { id: "sky", label: "Celeste", css: "#9cc8f0" },
] as const;

/** Cuatro pasos, relativos al tamaño que le da el diseño: el título sigue mandando. */
export const LINE_SIZES = [
  { id: "s", label: "Chico", scale: 0.8 },
  { id: "m", label: "Normal", scale: 1 },
  { id: "l", label: "Grande", scale: 1.3 },
  { id: "xl", label: "Enorme", scale: 1.65 },
] as const;
export type LineSize = typeof LINE_SIZES[number]["id"];

export type LineStyle = {
  font?: LineFont;
  /** Un nombre de LINE_COLORS o «#rrggbb». */
  color?: string;
  size?: LineSize;
};

const HEX = /^#[0-9a-f]{6}$/i;

/** «literata gold xl» (en cualquier orden; lo que no se entiende se deja de lado). */
export function parseLineStyle(value: unknown): LineStyle {
  const style: LineStyle = {};
  if (typeof value !== "string")
    return style;
  for (const word of value.toLowerCase().split(/[\s,·]+/).filter(Boolean)) {
    if (LINE_FONTS.some(f => f.id === word))
      style.font = word as LineFont;
    else if (LINE_SIZES.some(s => s.id === word))
      style.size = word as LineSize;
    else if (LINE_COLORS.some(c => c.id === word) || HEX.test(word))
      style.color = word;
  }
  return style;
}

export function formatLineStyle(style: LineStyle): string {
  return [style.font, style.color, style.size].filter(Boolean).join(" ");
}

/** La clave de una línea: «style-title» (esta diapositiva) o «deck-style-title» (todas). */
export function styleKey(line: StyleLine, deck: boolean): string {
  return `${deck ? "deck-" : ""}style-${line}`;
}
export const STYLE_KEYS = STYLE_LINES.flatMap(l => [
  styleKey(l, false),
  styleKey(l, true),
]);

type Meta = Record<string, unknown>;

/** Las letras de cada línea de una diapositiva: las suyas sobre las de la presentación. */
export function slideLineStyles(head: Meta, meta: Meta): Partial<Record<StyleLine, LineStyle>> {
  const styles: Partial<Record<StyleLine, LineStyle>> = {};
  for (const line of STYLE_LINES) {
    const style = {
      ...parseLineStyle(head[styleKey(line, true)]),
      ...parseLineStyle(meta[styleKey(line, false)]),
    };
    if (style.font || style.color || style.size)
      styles[line] = style;
  }
  return styles;
}

/** ¿Tiene letras propias, además de las de la presentación? */
export function hasOwnLineStyle(meta: Meta): boolean {
  return STYLE_LINES.some(l => typeof meta[styleKey(l, false)] === "string" && formatLineStyle(parseLineStyle(meta[styleKey(l, false)])));
}

export function lineColorCss(color: string | undefined): string | undefined {
  if (!color)
    return undefined;
  return LINE_COLORS.find(c => c.id === color)?.css ?? (HEX.test(color)
    ? color
    : undefined);
}

/** Como el estilo propio de un texto de una pantalla (screens.ts lo dibuja). */
export function toFieldStyle(style: LineStyle): FieldStyle {
  const size = LINE_SIZES.find(s => s.id === style.size);
  return {
    ...(style.font
      ? { font: style.font }
      : {}),
    ...(lineColorCss(style.color)
      ? {
          color: lineColorCss(style.color),
        }
      : {}),
    ...(size && size.scale !== 1
      ? { scale: size.scale }
      : {}),
  };
}
