import type { BibleBook } from "~~/lib/bible";

import { normalizeText } from "./normalize-text";

// Bible references as they are said, found inside what a speech recognizer
// writes: «hermanos, abramos en primera de Corintios trece, versículos del
// cuatro al siete». Numbers come as words, as digits or both («3 16»,
// «tres dieciséis», «diez y nueve», «316»), books with their ordinal in
// words. Only a book said right before its chapter counts, and every
// chapter and verse is checked against the Bible: «Juan me llamó tres
// veces» is not a reference.

export type SpokenReference = {
  bookId: number;
  bookName: string;
  chapter: number;
  /** None: the whole chapter («Salmo 23»), while no verse is said. */
  verseStart?: number;
  verseEnd?: number;
  /** "1 Corintios 13:4-7" */
  label: string;
  /** Where it ends in the text, in words: what follows is said after it. */
  end: number;
};

export type SpokenContext = { bookId: number; chapter: number };

const UNITS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  // How the recognizer sometimes writes «dos».
  tos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
};
const TEENS: Record<string, number> = {
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiuno: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
};
const TENS: Record<string, number> = {
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
};

/** «primera de», «1ra», «I»: the number of a numbered book. */
const ORDINALS: Record<string, number> = {
  "1": 1,
  "primera": 1,
  "primero": 1,
  "primer": 1,
  "1ra": 1,
  "1a": 1,
  "1ro": 1,
  "uno": 1,
  "2": 2,
  "segunda": 2,
  "segundo": 2,
  "2da": 2,
  "2a": 2,
  "2do": 2,
  "dos": 2,
  "3": 3,
  "tercera": 3,
  "tercero": 3,
  "tercer": 3,
  "3ra": 3,
  "3a": 3,
  "3ro": 3,
  "tres": 3,
};

/** Said between a book's ordinal and its name: «primera carta del apóstol Pablo a los Corintios». */
const ORDINAL_FILLERS = new Set([
  "de",
  "a",
  "la",
  "los",
  "las",
  "el",
  "del",
  "carta",
  "epistola",
  "libro",
  "san",
  "apostol",
  "pablo",
]);

/** Other names a book is called by (besides its own). */
const SPOKEN_NAMES: Record<string, string[]> = {
  salmos: ["salmo"],
  proverbios: ["proverbio"],
  cantares: ["cantar de los cantares", "el cantar"],
  hechos: ["hechos de los apostoles", "los hechos"],
  apocalipsis: ["el apocalipsis"],
  nahum: ["naum"],
  habacuc: ["abacuc"],
  hageo: ["ageo"],
  abdias: ["obadias"],
  oseas: ["hoseas"],
  santiago: ["jacobo"],
  filemon: ["philemon"],
  ester: ["esther"],
  rut: ["ruth"],
  galatas: ["los galatas"],
};

const CHAPTER_WORDS = new Set(["capitulo", "capitulos", "cap"]);
const VERSE_WORDS = new Set([
  "versiculo",
  "versiculos",
  "verso",
  "versos",
  "vers",
]);
/** Said between the parts of a reference, without changing it. */
const FILLERS = new Set([
  "en",
  "el",
  "los",
  "la",
  "del",
  "de",
  "desde",
  "su",
  "numero",
  "y",
  "al",
]);
const RANGE_WORDS = new Set(["al", "a", "hasta", "-"]);

/** The words of a text, without accents or punctuation; «3:16» and «4-7» in their parts. */
export function spokenWords(text: string): string[] {
  return normalizeText(text)
    .replace(/[–—]/g, "-")
    .replace(/(\d)\s*-\s*(?=\d)/g, "$1 - ")
    .replace(/[^\p{L}\p{N}\s-]|(?<!\d )-(?! \d)/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

type Read = { value: number; next: number } | null;

/** The number that starts at `i`: «119», «ciento diecinueve», «diez y nueve», «cincuenta y tres». */
export function readNumber(words: string[], i: number): Read {
  const word = words[i];
  if (word === undefined)
    return null;
  if (/^\d{1,3}$/.test(word)) {
    return {
      value: Number(word),
      next: i + 1,
    };
  }
  if (word === "cien")
    return { value: 100, next: i + 1 };
  if (word === "ciento") {
    const rest = readNumber(words, i + 1);
    return rest && rest.value < 100 && !/^\d/.test(words[i + 1]!)
      ? { value: 100 + rest.value, next: rest.next }
      : { value: 100, next: i + 1 };
  }
  const joined = words[i + 1] === "y"
    ? UNITS[words[i + 2] ?? ""]
    : undefined;
  if (word in TENS) {
    return joined
      ? { value: TENS[word]! + joined, next: i + 3 }
      : { value: TENS[word]!, next: i + 1 };
  }
  if ((word === "diez" || word === "veinte") && joined)
    return { value: TEENS[word]! + joined, next: i + 3 };
  const value = TEENS[word] ?? UNITS[word];
  return value === undefined
    ? null
    : { value, next: i + 1 };
}

type SpokenName = { words: string[]; books: BibleBook[]; ordinal?: number };
const nameCache = new WeakMap<BibleBook[], SpokenName[]>();

/** Every way a book is named, the longest first; «Corintios» alone is both. */
function namesOf(books: BibleBook[]): SpokenName[] {
  const cached = nameCache.get(books);
  if (cached)
    return cached;
  const byName = new Map<string, { books: BibleBook[]; ordinal?: number }>();
  const add = (name: string, book: BibleBook, ordinal?: number) => {
    const key = `${ordinal ?? ""}|${name}`;
    const known = byName.get(key);
    if (known) {
      known.books.push(book);
    }
    else {
      byName.set(key, {
        books: [book],
        ordinal,
      });
    }
  };
  for (const book of books) {
    const name = normalizeText(book.name);
    const numbered = /^([123]) (.+)$/.exec(name);
    if (numbered) {
      add(numbered[2]!, book, Number(numbered[1]));
      // «Juan» alone is the Gospel; «Corintios» alone could be either letter.
      if (!books.some(b => normalizeText(b.name) === numbered[2]))
        add(numbered[2]!, book);
      continue;
    }
    for (const n of [
      name,
      ...(SPOKEN_NAMES[name] ?? []),
    ])
      add(n, book);
  }
  const names = [...byName].map(([key, value]) => ({
    words: key.slice(key.indexOf("|") + 1).split(" "),
    ...value,
  })).sort((a, b) => b.words.length - a.words.length);
  nameCache.set(books, names);
  return names;
}

/** The book named at `i`: «Juan», «primera de Juan», «segunda a los Corintios». */
function readBook(words: string[], i: number, names: SpokenName[]): { books: BibleBook[]; next: number } | null {
  const at = (from: number, ordinal?: number) => names.find(n => n.ordinal === ordinal && n.words.every((w, k) => words[from + k] === w));
  const ordinal = ORDINALS[words[i]!];
  if (ordinal) {
    let j = i + 1;
    while (j < i + 7 && ORDINAL_FILLERS.has(words[j] ?? ""))
      j++;
    const found = at(j, ordinal);
    if (found)
      return { books: found.books, next: j + found.words.length };
  }
  const found = at(i);
  return found
    ? { books: found.books, next: i + found.words.length }
    : null;
}

function skip(words: string[], i: number, which: Set<string>, max = 3): number {
  let j = i;
  while (j < i + max && which.has(words[j] ?? ""))
    j++;
  return j;
}

const versesOf = (book: BibleBook, chapter: number) => book.versesPerChapter[chapter - 1] ?? 0;

function labelOf(book: BibleBook, chapter: number, start?: number, end?: number) {
  const verses = start
    ? `:${start}${end && end > start
      ? `-${end}`
      : ""}`
    : "";
  return `${book.name} ${chapter}${verses}`;
}

/** The verses said from `i`: «versículos del 4 al 7», «dieciséis», «19 y 20». */
function readVerses(words: string[], i: number, max: number): { start: number; end: number; next: number } | null {
  const first = readNumber(words, i);
  if (!first || first.value < 1 || first.value > max)
    return null;
  let end = first.value;
  let next = first.next;
  // «al 7», «hasta el 7», «y 20» (only the one right after: «16 y 20» are two).
  const joint = words[next];
  if (joint && (RANGE_WORDS.has(joint) || joint === "y")) {
    const from = skip(words, next + 1, new Set(["el", "la", "versiculo", "verso"]), 2);
    const last = readNumber(words, from);
    if (last && last.value > first.value && last.value <= max && (joint !== "y" || last.value === first.value + 1)) {
      end = last.value;
      next = last.next;
    }
  }
  return { start: first.value, end, next };
}

/** «316» written together: 3:16, when only one way of cutting it exists. */
function cutDigits(book: BibleBook, digits: string): { chapter: number; verse: number } | null {
  const cuts = [1, 2, 3].filter(n => n < digits.length && digits[n] !== "0").map(n => ({
    chapter: Number(digits.slice(0, n)),
    verse: Number(digits.slice(n)),
  })).filter(c => c.chapter >= 1 && c.chapter <= book.chapterCount && c.verse >= 1 && c.verse <= versesOf(book, c.chapter));
  return cuts.length === 1
    ? cuts[0]!
    : null;
}

function readAfterBook(words: string[], from: number, book: BibleBook): SpokenReference | null {
  const make = (chapter: number, end: number, start?: number, last?: number): SpokenReference => ({
    bookId: book.id,
    bookName: book.name,
    chapter,
    ...(start
      ? { verseStart: start, verseEnd: last ?? start }
      : {}),
    label: labelOf(book, chapter, start, last),
    end,
  });

  let i = skip(words, from, FILLERS);
  // A book of one chapter: «Judas versículo 3», «Judas 24».
  if (book.chapterCount === 1) {
    const said = VERSE_WORDS.has(words[i] ?? "");
    const verses = readVerses(words, said
      ? skip(words, i + 1, FILLERS)
      : i, versesOf(book, 1));
    if (verses && (said || verses.start > 1))
      return make(1, verses.next, verses.start, verses.end);
  }
  const named = CHAPTER_WORDS.has(words[i] ?? "");
  if (named)
    i = skip(words, i + 1, FILLERS);
  // «Juan y tres más»: without «capítulo», the number goes right after the book.
  else if (i > from)
    return null;
  const chapter = readNumber(words, i) ?? (/^\d{4,5}$/.test(words[i] ?? "")
    ? {
        value: Number(words[i]),
        next: i + 1,
      }
    : null);
  if (!chapter)
    return null;
  if (chapter.value < 1 || chapter.value > book.chapterCount) {
    const cut = /^\d{3,5}$/.test(words[i]!)
      ? cutDigits(book, words[i]!)
      : null;
    return cut && make(cut.chapter, i + 1, cut.verse, cut.verse);
  }
  const max = versesOf(book, chapter.value);
  let j = skip(words, chapter.next, FILLERS);
  const said = VERSE_WORDS.has(words[j] ?? "");
  if (said)
    j = skip(words, j + 1, FILLERS);
  // «Juan 3, 16»; with a word between them only if it is «versículo» or a
  // range («13 del 4 al 7»).
  const read = readVerses(words, j, max);
  const verses = read && (said || j === chapter.next || read.end > read.start)
    ? read
    : null;
  if (verses)
    return make(chapter.value, verses.next, verses.start, verses.end);
  // The chapter alone, only when it is clear that it is one.
  return named || book.name === "Salmos"
    ? make(chapter.value, chapter.next)
    : null;
}

/**
 * The references said in a text, in order. `context` is the passage named
 * last: «el versículo 17» goes on in its chapter, «capítulo 4 versículo 3»
 * in its book.
 */
export function findSpokenReferences(text: string, books: BibleBook[], context?: SpokenContext | null): SpokenReference[] {
  const words = spokenWords(text);
  const names = namesOf(books);
  const found: SpokenReference[] = [];
  let last = context ?? null;
  let i = 0;
  while (i < words.length) {
    const named = readBook(words, i, names);
    const refs = named
      ? named.books.map(b => readAfterBook(words, named.next, b)).filter(r => r !== null)
      : [];
    if (refs.length) {
      found.push(...refs);
      last = refs[0]!;
      i = refs[0]!.end;
      continue;
    }
    const book = last && books.find(b => b.id === last!.bookId);
    if (book && last && CHAPTER_WORDS.has(words[i]!)) {
      const ref = readAfterBook(words, i, book);
      if (ref?.verseStart) {
        found.push(ref);
        last = ref;
        i = ref.end;
        continue;
      }
    }
    if (book && last && VERSE_WORDS.has(words[i]!)) {
      const verses = readVerses(words, skip(words, i + 1, FILLERS), versesOf(book, last.chapter));
      if (verses) {
        found.push({
          bookId: book.id,
          bookName: book.name,
          chapter: last.chapter,
          verseStart: verses.start,
          verseEnd: verses.end,
          label: labelOf(book, last.chapter, verses.start, verses.end),
          end: verses.next,
        });
        i = verses.next;
        continue;
      }
    }
    i++;
  }
  return found;
}
