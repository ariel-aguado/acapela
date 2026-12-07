import type { CultoItem } from "~~/lib/culto";

import { placeholderCount } from "~/utils/culto/slide-templates";

// Lo que falta completar de un culto: los huecos de su plantilla y los
// que se ven solos (un himno sin número, una lectura sin cita). Se muestra
// en el orden (punteado) y en «Por completar».

/** Lo que falta en un elemento, o null si está listo. */
export function pendingOf(item: CultoItem): string | null {
  if (item.kind === "hymn" && !item.songId)
    return item.todo ?? "Elegir el himno";
  if (item.kind === "reading" && !item.reference.trim())
    return item.todo ?? "Elegir la lectura";
  if (item.kind === "hymn" || item.kind === "reading")
    return null;
  // Slides from a template: its texts to change (`[[…]]`).
  if (item.kind === "markdown") {
    const n = placeholderCount(item.markdown);
    if (n) {
      return `Cambiar ${n} ${n === 1
        ? "texto de ejemplo"
        : "textos de ejemplo"} de las diapositivas`;
    }
  }
  return item.todo?.trim() || null;
}

/** Los cambios que completan un hueco: los de su contenido, no los de cómo se ve. */
const CONTENT_KEYS = new Set([
  "title",
  "eyebrow",
  "body",
  "reference",
  "markdown",
  "notice",
  "songId",
  "mediaId",
  "pages",
]);

export function completes(changes: Partial<CultoItem>): boolean {
  return Object.keys(changes).some(k => CONTENT_KEYS.has(k));
}
