import type { CultoItem } from "~~/lib/culto";

// «Usar este estilo en…» (Canva's «Copiar el estilo»): how one element looks
// (its background, its transition, its letter size, a screen's alignment)
// given to others, so a service looks like one thing without setting each
// element by hand. What the source leaves to the theme, the target leaves
// to the theme too.

/** The changes that make `target` look like `source`. */
export function styleFor(source: CultoItem, target: CultoItem): Partial<CultoItem> {
  const changes: Partial<CultoItem> = {
    background: source.background,
    transition: source.transition,
  };
  // A hymn's size is the live console's: neither given nor taken.
  if (source.kind !== "hymn" && target.kind !== "hymn")
    changes.scale = source.scale;
  if (source.kind === "screen" && target.kind === "screen")
    (changes as Partial<Extract<CultoItem, { kind: "screen" }>>).align = source.align;
  return changes;
}

/** Whether `target` already looks like `source` (nothing to give it). */
export function sameStyle(source: CultoItem, target: CultoItem): boolean {
  const changes = styleFor(source, target) as Record<string, unknown>;
  const now = target as Record<string, unknown>;
  return Object.keys(changes).every(k => JSON.stringify(changes[k]) === JSON.stringify(now[k]));
}
