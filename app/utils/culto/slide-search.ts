import type { ItemScreens } from "~/composables/use-culto-screens";

import type { Screen } from "./screens";

import { kindLabel, spokenLabel } from "./moment";

// The search of «Ver todas», as SúperBiblia's studies one: each text is
// normalized once and what is typed is looked for in it; when nothing is
// found, the words of the service that are written almost the same.

/** Lowercase, no accents and no punctuation, words apart by one space. */
export function normalizeSlideText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** What a piece of a slide's HTML says: lines apart, and a verse's number from its first word. */
function htmlText(html: string): string {
  const doc = new DOMParser().parseFromString(
    html.replace(/<br\b[^>]*>|<\/(?:p|div|li|h\d|sup|td|th|tr|text|tspan|blockquote|figcaption|pre)>/gi, "$& "),
    "text/html",
  );
  doc.querySelectorAll("style, script").forEach(el => el.remove());
  return doc.body.textContent ?? "";
}

const texts = new WeakMap<Screen, string>();
/** Everything read on a slide; the church's name and the page count, on all of them, do not tell them apart. */
export function slideText(screen: Screen): string {
  const known = texts.get(screen);
  if (known !== undefined)
    return known;
  const text = screen.type === "lyric"
    ? `${screen.slide.label} ${htmlText(screen.slide.html)}`
    : screen.type === "page"
      ? [
          screen.eyebrow,
          screen.title,
          screen.reference,
          htmlText(screen.html),
        ].join(" ")
      : "";
  texts.set(screen, text);
  return text;
}

/** An element's own words: its kind, number and title, which find all its slides. */
export function elementText(entry: ItemScreens): string {
  return `${kindLabel(entry.item)} ${spokenLabel(entry)}`;
}

/** Every word typed starts a word of the text, in any order. `text`, normalized. */
export function matchesWords(text: string, words: string[]): boolean {
  const padded = ` ${text}`;
  return words.every(w => padded.includes(` ${w}`));
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const now = row[j]!;
      row[j] = Math.min(now + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1]
        ? 0
        : 1));
      previous = now;
    }
  }
  return row[b.length]!;
}

/** What was perhaps meant: words of the service one or two letters away («misericodia» → «misericordia»). */
export function nearWords(word: string, vocabulary: Map<string, string>, limit = 3): string[] {
  if (word.length < 4)
    return [];
  const allowed = word.length < 7
    ? 1
    : 2;
  return [...vocabulary]
    .filter(([key]) => Math.abs(key.length - word.length) <= allowed)
    .map(([key, shown]) => ({
      shown,
      distance: editDistance(key, word),
    }))
    .filter(e => e.distance <= allowed)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit)
    .map(e => e.shown);
}
