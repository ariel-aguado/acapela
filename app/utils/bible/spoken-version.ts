import type { SpokenReference } from "./spoken-reference";

// The Bible version, as it is said beside a passage («Juan tres dieciséis en
// la Nueva Versión Internacional») or on its own («en la NVI»), in the words
// of `spokenWords`. «Dios habla hoy» and «las Américas» are also said without
// meaning a version: those count only after «versión», «Biblia», «la»… or
// right after the passage.

export type SpokenVersion = { id: string; start: number; end: number };

/** What each version is called on a button. */
const SHORT: Record<string, string> = {
  rvr1960: "RVR",
  nvi1999: "NVI",
  lbla: "LBLA",
  dhh: "DHH",
};
export function shortVersion(id: string) {
  return SHORT[id] ?? id.toUpperCase();
}

/** The longest first. «Ene uve i», «nbi»: how the recognizer may write the letters. */
const NAMES: { id: string; words: string; cue?: true }[] = [
  { id: "rvr1960", words: "reina valera" },
  { id: "rvr1960", words: "rvr" },
  { id: "nvi1999", words: "nueva version internacional" },
  { id: "nvi1999", words: "ene uve i" },
  { id: "nvi1999", words: "ene ve i" },
  { id: "nvi1999", words: "ene be i" },
  { id: "nvi1999", words: "n v i" },
  { id: "nvi1999", words: "nvi" },
  { id: "nvi1999", words: "nbi" },
  { id: "lbla", words: "biblia de las americas" },
  { id: "lbla", words: "lbla" },
  { id: "lbla", words: "las americas", cue: true },
  { id: "dhh", words: "dhh" },
  { id: "dhh", words: "dios habla hoy", cue: true },
];
const CUES = new Set([
  "version",
  "traduccion",
  "biblia",
  "la",
]);
/** Said before a version's name, part of it: «en la versión», «según la». */
const LEADS = new Set([
  ...CUES,
  "en",
  "de",
  "segun",
  "con",
  "ahora",
  "y",
]);

export function findSpokenVersions(words: string[], available: string[], refs: SpokenReference[] = []): SpokenVersion[] {
  const found: SpokenVersion[] = [];
  for (let i = 0; i < words.length; i++) {
    const name = NAMES.find(n => available.includes(n.id) && n.words.split(" ").every((w, k) => words[i + k] === w));
    if (!name)
      continue;
    const before = words[i - 1] ?? "";
    if (name.cue && !CUES.has(before) && !refs.some(r => r.end === i || (before === "en" && r.end === i - 1)))
      continue;
    let start = i;
    while (start > 0 && LEADS.has(words[start - 1]!))
      start--;
    const end = i + name.words.split(" ").length;
    found.push({ id: name.id, start, end });
    i = end - 1;
  }
  return found;
}

/**
 * Which passage each version was said for: the one right before it, or else
 * the next one («en la NVI, Juan tres dieciséis»). `alone`: said for none.
 */
export function versionsFor(refs: SpokenReference[], versions: SpokenVersion[]) {
  const of = new Map<SpokenReference, SpokenVersion>();
  const alone: SpokenVersion[] = [];
  for (const v of versions) {
    // «Corintios trece» alone is two passages, both ending there.
    const before = refs.filter(r => r.end === v.start);
    const next = refs.find(r => r.end > v.end);
    const mine = before.length
      ? before
      : next
        ? refs.filter(r => r.end === next.end)
        : [];
    mine.forEach(r => of.set(r, v));
    if (!mine.length)
      alone.push(v);
  }
  return { of, alone };
}
