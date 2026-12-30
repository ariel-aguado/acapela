import type { BibleBook } from "~~/lib/bible";

import type { SpokenReference } from "./spoken-reference";

import { readNumber } from "./spoken-reference";

// Correcting by voice the passage on the screen: «dos versículos atrás»,
// «el capítulo anterior», «retrocede cinco versículos», «corrige la cita:
// Hechos dos, treinta y seis». In the words of `spokenWords`. Only what is
// said as an order counts: «como vimos dos versículos antes, el apóstol…»
// is the sermon, and changes nothing.

export type SpokenMove = {
  unit: "verse" | "chapter";
  /** Negative: back. */
  by: number;
};
export type SpokenCorrection = {
  move: SpokenMove | null;
  /** «Corrige la cita»: the passage said with it, or right after, takes its place. */
  replace: boolean;
};

const UNIT: Record<string, SpokenMove["unit"]> = {
  versiculo: "verse",
  versiculos: "verse",
  verso: "verse",
  versos: "verse",
  capitulo: "chapter",
  capitulos: "chapter",
};
const BACK = new Set([
  "atras",
  "antes",
  "arriba",
  "anterior",
  "anteriores",
  "previo",
  "previos",
]);
const FORWARD = new Set([
  "adelante",
  "despues",
  "abajo",
  "siguiente",
  "siguientes",
]);
/** Said before «atrás» and «adelante»: «más atrás», «hacia adelante». */
const TOWARDS = new Set(["mas", "hacia", "para"]);
const GO_BACK = new Set([
  "retrocede",
  "retroceda",
  "retrocedan",
  "retrocedamos",
  "retroceder",
  "regresa",
  "regrese",
  "regresemos",
  "vuelve",
  "vuelva",
  "volvamos",
  "sube",
  "suba",
  "subamos",
  "atras",
]);
const GO_ON = new Set([
  "avanza",
  "avance",
  "avancemos",
  "avanzar",
  "adelanta",
  "adelante",
  "adelantemos",
  "baja",
  "baje",
  "bajemos",
]);
/** After a verb: «vuelve atrás a los dos versículos…». */
const LINKS = new Set([
  "atras",
  "adelante",
  "a",
  "al",
  "el",
  "la",
  "los",
  "unos",
]);
/** An order may come with this much around it: «hermanos, dos versículos atrás, por favor». */
const AROUND = 3;

const REPLACE = [
  /\b(?:corrig\w+|corrij\w+|correg\w+|rectifi\w+|cambi\w+) (?:(?:la|esa|esta|mi|el|ese|este) )?(?:cita|referencia|lectura|pasaje|texto)\b/,
  /\b(?:cita|referencia|lectura) (?:correcta|corregida)\b/,
  /\bme equivoque\b/,
  /\b(?:quise|queria|quiero) decir\b/,
];

type Found = SpokenMove & { start: number; end: number; verb: boolean };

function findMove(words: string[]): Found | null {
  for (let i = words.length - 1; i >= 0; i--) {
    const unit = UNIT[words[i]!];
    if (!unit)
      continue;
    // The number before it: «cinco», «veinte y dos», «un»; none, one.
    let start = i;
    let count = 1;
    for (let k = Math.max(0, i - 4); k < i; k++) {
      const n = readNumber(words, k);
      if (n?.next === i) {
        start = k;
        count = n.value;
        break;
      }
    }
    const counted = start < i;
    // Which way, after it…
    let j = i + 1;
    if (TOWARDS.has(words[j] ?? ""))
      j++;
    const after = words[j] ?? "";
    // «Dos versículos antes de la crucifixión» is not an order.
    const told = ["de", "del", "que"].includes(words[j + 1] ?? "");
    // «El versículo antes»: without a number, only «anterior» or «siguiente».
    const plain = counted || /^(?:anterior|previo|siguiente)$/.test(after);
    // … or before: «retrocede dos versículos», «vuelve atrás un capítulo».
    let v = start - 1;
    while (v > 0 && LINKS.has(words[v]!) && !GO_BACK.has(words[v]!) && !GO_ON.has(words[v]!))
      v--;
    const verb = words[v] ?? "";
    const back = GO_BACK.has(verb);
    const way = plain && !told && BACK.has(after)
      ? -1
      : plain && !told && FORWARD.has(after)
        ? 1
        : 0;
    if (!count)
      continue;
    if (way) {
      return {
        unit,
        by: way * count,
        start: back || GO_ON.has(verb)
          ? v
          : start,
        end: j + 1,
        verb: back || GO_ON.has(verb),
      };
    }
    if (counted && (back || GO_ON.has(verb))) {
      return {
        unit,
        by: back
          ? -count
          : count,
        start: v,
        end: i + 1,
        verb: true,
      };
    }
  }
  return null;
}

/** `from`: where this phrase starts in `words`; what goes before was said in the last one. */
export function findSpokenCorrection(words: string[], from = 0): SpokenCorrection | null {
  const replace = REPLACE.some(r => r.test(words.slice(from).join(" ")));
  const found = findMove(words);
  const move = found && found.end > from && (replace || found.verb || words.length - from - (found.end - Math.max(found.start, from)) <= AROUND)
    ? { unit: found.unit, by: found.by }
    : null;
  return move || replace
    ? { move, replace }
    : null;
}

/** The passage moved so many verses or chapters, as long as it was; null: its book does not go that far. */
export function movePassage(ref: SpokenReference, move: SpokenMove, books: BibleBook[]): string | null {
  const book = books.find(b => b.id === ref.bookId);
  if (!book)
    return null;
  const verses = (chapter: number) => book.versesPerChapter[chapter - 1] ?? 0;
  let { chapter } = ref;
  let start = ref.verseStart;
  const length = (ref.verseEnd ?? start ?? 0) - (start ?? 0);
  if (move.unit === "chapter") {
    chapter += move.by;
  }
  else {
    // A whole chapter has no verse to count from.
    if (!start)
      return null;
    start += move.by;
    while (start < 1 && chapter > 1)
      start += verses(--chapter);
    while (start > verses(chapter) && chapter < book.chapterCount)
      start -= verses(chapter++);
  }
  const max = verses(chapter);
  if (!max || (start !== undefined && start < 1) || (move.unit === "verse" && start! > max))
    return null;
  if (!start)
    return `${book.name} ${chapter}`;
  start = Math.min(start, max);
  const end = Math.min(start + length, max);
  return `${book.name} ${chapter}:${start}${end > start
    ? `-${end}`
    : ""}`;
}
