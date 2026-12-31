import type { BibleBook } from "~~/lib/bible";

import { normalizeText } from "./normalize-text";

// Bible references as they are said, found inside what a speech recognizer
// writes: «hermanos, abramos en primera de Corintios trece, versículos del
// cuatro al siete». Numbers come as words, as digits or both («3 16»,
// «tres dieciséis», «diez y nueve», «316»), books with their ordinal in
// words. Said the other way round too, as the passage field understands them
// (parse-bible-reference, from SúperBiblia): «los cinco primeros versículos
// del capítulo tres del libro de los Hechos». Only a book said right beside
// its chapter counts, and every chapter and verse is checked against the
// Bible: «Juan me llamó tres veces» is not a reference.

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
  /** «Corintios», without saying which letter: offered with the other one. */
  either?: boolean;
};

export type SpokenContext = { bookId: number; chapter: number; either?: boolean };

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
  // As recognizers write it: «bakuk», «Avacuc» (see soundOf).
  habacuc: ["bacuc", "abacu"],
  lamentaciones: ["lamentacion"],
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
/** Said between a chapter or a verse and its book: «del libro de», «de la carta a», «del evangelio según San». */
const BOOK_LINKS = new Set([
  ...ORDINAL_FILLERS,
  "evangelio",
  "segun",
  "santo",
  "profeta",
  "salmista",
]);
const FIRST_WORDS = new Set([
  "primeros",
  "primeras",
  "primer",
  "primero",
]);
const LAST_WORDS = new Set(["ultimos", "ultimas", "ultimo"]);
/** «El tercer capítulo». */
const CHAPTER_ORDINALS: Record<string, number> = {
  primer: 1,
  primero: 1,
  segundo: 2,
  tercer: 3,
  tercero: 3,
  cuarto: 4,
  quinto: 5,
  sexto: 6,
  septimo: 7,
  octavo: 8,
  noveno: 9,
  decimo: 10,
};
const RANGE_WORDS = new Set(["al", "a", "hasta", "-"]);

/** Said after a chapter alone, it is a quote: «Santiago 4 dice…». */
const QUOTE_WORDS = new Set([
  "dice",
  "habla",
  "ensena",
  "declara",
  "afirma",
  "leemos",
  "encontramos",
]);
/** Said before «el capítulo 11», it is one to look up: «léanse el capítulo 11». */
const READ_WORDS = new Set([
  "lee",
  "lea",
  "lean",
  "leete",
  "lease",
  "leanse",
  "leamos",
  "leemos",
  "leer",
  "busca",
  "busque",
  "busquen",
  "busquemos",
  "buscar",
  "abran",
  "abramos",
  "vayan",
  "vayamos",
]);
/** What a book is called before its name: «el profeta Habacuc». */
const BOOK_KINDS = new Set([
  "profeta",
  "libro",
  "carta",
  "epistola",
  "evangelio",
]);

/**
 * «Santiago IV», «II Timoteo»: as recognizers sometimes write a number. Only
 * in capitals («Juan vi una luz»), and up to the 150 of Salmos.
 */
const ROMAN = /(?<![\p{L}\p{N}])(?=[IVXLC])(C?)(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})(?![\p{L}\p{N}])/gu;
const ROMAN_VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function readRoman(roman: string): string {
  const values = [...roman].map(letter => ROMAN_VALUES[letter]!);
  return String(values.reduce((sum, value, i) => sum + (value < (values[i + 1] ?? 0)
    ? -value
    : value), 0));
}

/** The words of a text, without accents or punctuation; «3:16» and «4-7» in their parts, «IV» as 4. */
export function spokenWords(text: string): string[] {
  return normalizeText(text.replace(ROMAN, readRoman))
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

/** How a word sounds in Spanish, however it is written: «Avacuc», «Habacuk» and «Abacuc» are one. */
const sounds = new Map<string, string>();
function soundOf(word: string): string {
  let sound = sounds.get(word);
  if (sound === undefined) {
    // Every word of a service goes through here, again and again.
    if (sounds.size > 5000)
      sounds.clear();
    sound = word
      .replace(/ph/g, "f")
      .replace(/h/g, (_, at: number) => word[at - 1] === "c"
        ? "h"
        : "")
      .replace(/qu(?=[ei])|k|q/g, "c")
      .replace(/v/g, "b")
      .replace(/z|c(?=[ei])/g, "s")
      .replace(/([^lr])\1/g, "$1");
    sounds.set(word, sound);
  }
  return sound;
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
    words: key.slice(key.indexOf("|") + 1).split(" ").map(soundOf),
    ...value,
  })).sort((a, b) => b.words.length - a.words.length);
  nameCache.set(books, names);
  return names;
}

/** The book named at `i`: «Juan», «primera de Juan», «segunda a los Corintios». */
function readBook(words: string[], i: number, names: SpokenName[]): { books: BibleBook[]; next: number } | null {
  const at = (from: number, ordinal?: number) => names.find(n => n.ordinal === ordinal && n.words.every((w, k) => words[from + k] !== undefined && soundOf(words[from + k]!) === w));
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

/** Which verses, before knowing of which chapter: their numbers, or how many from its start or its end. */
type VerseSpec = { next: number } & ({ start: number; end: number } | { count: number; from: "first" | "last" });

/** «cinco primeros versículos», «últimos tres versículos», «primer versículo». */
function readCount(words: string[], i: number): VerseSpec | null {
  const edgeAt = (k: number) => FIRST_WORDS.has(words[k] ?? "")
    ? "first" as const
    : LAST_WORDS.has(words[k] ?? "")
      ? "last" as const
      : null;
  const before = readNumber(words, i);
  const from = edgeAt(before
    ? before.next
    : i);
  if (!from)
    return null;
  const after = before
    ? null
    : readNumber(words, i + 1);
  const next = before
    ? before.next + 1
    : after?.next ?? i + 1;
  // «El último versículo» is one; «los últimos versículos», nobody knows.
  const count = (before ?? after)?.value ?? (words[i]!.endsWith("s")
    ? 0
    : 1);
  return count > 0 && VERSE_WORDS.has(words[next] ?? "")
    ? { count, from, next: next + 1 }
    : null;
}

/** Longest chapter of the Bible (Salmos 119). */
const MOST_VERSES = 176;

function readSpec(words: string[], i: number): VerseSpec | null {
  return readCount(words, i) ?? (VERSE_WORDS.has(words[i] ?? "")
    ? readVerses(words, skip(words, i + 1, FILLERS), MOST_VERSES)
    : null);
}

/** The verses of a spec in a chapter; null: the chapter does not have them. */
function versesIn(spec: VerseSpec, max: number): { start: number; end: number } | null {
  if (!("count" in spec)) {
    return spec.end <= max
      ? spec
      : null;
  }
  if (spec.count > max)
    return null;
  return spec.from === "first"
    ? { start: 1, end: spec.count }
    : { start: max - spec.count + 1, end: max };
}

/** «capítulo tres», «tercer capítulo». */
function readChapter(words: string[], i: number): Read {
  if (CHAPTER_WORDS.has(words[i] ?? ""))
    return readNumber(words, skip(words, i + 1, FILLERS));
  const value = CHAPTER_ORDINALS[words[i] ?? ""];
  return value && CHAPTER_WORDS.has(words[i + 1] ?? "")
    ? { value, next: i + 2 }
    : null;
}

/** The book a chapter or a verse is of: «de Juan», «del libro de los Hechos»; "unsaid": the phrase stops before its name. */
function readBookAfter(words: string[], i: number, names: SpokenName[]) {
  if (!["de", "del", "en", "segun"].includes(words[i] ?? ""))
    return null;
  for (let j = i + 1; j < i + 9; j++) {
    const book = readBook(words, j, names);
    if (book)
      return book;
    if (j >= words.length)
      return "unsaid";
    if (!BOOK_LINKS.has(words[j]!))
      return null;
  }
  return null;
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

function referenceTo(book: BibleBook, chapter: number, end: number, start?: number, last?: number): SpokenReference {
  return {
    bookId: book.id,
    bookName: book.name,
    chapter,
    ...(start
      ? { verseStart: start, verseEnd: last ?? start }
      : {}),
    label: labelOf(book, chapter, start, last),
    end,
  };
}

/**
 * The verses or the chapter said first: «los cinco primeros versículos del
 * capítulo tres de los Hechos», «el versículo ocho de Romanos cinco»,
 * «capítulo tres de Juan versículo dieciséis». `known`: the book named just
 * before, or the one being talked about, when the phrase does not name it.
 */
function readBeforeBook(words: string[], i: number, names: SpokenName[], known: BibleBook | null, knownChapter?: number): SpokenReference[] {
  const spec = readSpec(words, i);
  const from = spec?.next ?? i;
  const chapter = readChapter(words, spec
    ? skip(words, from, FILLERS)
    : i);
  const to = (book: BibleBook, n: number, verses: VerseSpec | null, end: number) => {
    if (n < 1 || n > book.chapterCount)
      return null;
    const said = verses && versesIn(verses, versesOf(book, n));
    return verses && !said
      ? null
      : referenceTo(book, n, end, said?.start, said?.end);
  };
  const all = (refs: (SpokenReference | null)[]) => refs.filter(r => r !== null);

  if (chapter) {
    const named = readBookAfter(words, chapter.next, names);
    if (named === "unsaid")
      return [];
    if (!named) {
      return known && spec
        ? all([
            to(known, chapter.value, spec, chapter.next),
          ])
        : [];
    }
    // «… capítulo tres de Juan cuatro ocho»: another reference begins there.
    if (named.books.some(b => readAfterBook(words, named.next, b)?.verseStart))
      return [];
    if (spec)
      return all(named.books.map(b => to(b, chapter.value, spec, named.next)));
    const at = skip(words, named.next, FILLERS);
    const range = at > named.next
      ? readVerses(words, at, MOST_VERSES)
      : null;
    const after = readSpec(words, at) ?? (range && range.end > range.start
      ? range
      : null);
    return all(named.books.map(b => (after && to(b, chapter.value, after, after.next)) ?? to(b, chapter.value, null, named.next)));
  }
  if (!spec)
    return [];

  // «El versículo ocho de Romanos cinco»; with «de», not «el versículo 16 y en Juan 4 8».
  const named = ["de", "del"].includes(words[from] ?? "")
    ? readBookAfter(words, from, names)
    : null;
  if (named === "unsaid")
    return [];
  if (named) {
    return all(named.books.map((b) => {
      if (b.chapterCount === 1)
        return to(b, 1, spec, named.next);
      const n = readChapter(words, skip(words, named.next, FILLERS)) ?? readNumber(words, named.next);
      return n && !readAfterBook(words, named.next, b)?.verseStart
        ? to(b, n.value, spec, n.next)
        : null;
    }));
  }
  // «Leamos los cinco primeros versículos», of the chapter being talked about.
  return known && knownChapter && "count" in spec && !["de", "del"].includes(words[from] ?? "")
    ? all([
        to(known, knownChapter, spec, from),
      ])
    : [];
}

function readAfterBook(words: string[], from: number, book: BibleBook): SpokenReference | null {
  const make = (chapter: number, end: number, start?: number, last?: number) => referenceTo(book, chapter, end, start, last);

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
  // «Hechos tres, los cinco primeros versículos».
  const count = readCount(words, j);
  const counted = count && versesIn(count, max);
  if (counted)
    return make(chapter.value, count.next, counted.start, counted.end);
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
  const after = words[chapter.next] === "nos"
    ? chapter.next + 1
    : chapter.next;
  const quoted = QUOTE_WORDS.has(words[after] ?? "") && !["un", "uno", "una"].includes(words[i]!);
  return named || quoted || book.name === "Salmos"
    ? make(chapter.value, chapter.next)
    : null;
}

/**
 * «El profeta Racuque, capítulo 2»: at the chapter, a book was named and not
 * understood. It is not the one being talked about: better nothing than
 * another book's verse.
 */
function namesUnknownBook(words: string[], i: number): boolean {
  let j = i - 1;
  while (j >= 0 && FILLERS.has(words[j]!))
    j--;
  if (j < 1 || BOOK_LINKS.has(words[j]!) || QUOTE_WORDS.has(words[j]!))
    return false;
  let k = j - 1;
  while (k > j - 4 && ["de", "del", "a", "la", "los", "el"].includes(words[k] ?? ""))
    k--;
  return BOOK_KINDS.has(words[k] ?? "");
}

/**
 * The references said in a text, in order. `context` is the passage named
 * last: «el versículo 17» goes on in its chapter, «capítulo 4 versículo 3»
 * in its book. `growing`: the phrase is not over, and «los cinco primeros
 * versículos del capítulo 3» may still name another book.
 */
export function findSpokenReferences(text: string, books: BibleBook[], context?: SpokenContext | null, growing = false): SpokenReference[] {
  const words = spokenWords(text);
  const names = namesOf(books);
  const found: SpokenReference[] = [];
  let last = context ?? null;
  let i = 0;
  while (i < words.length) {
    const named = readBook(words, i, names);
    const book = last && books.find(b => b.id === last!.bookId);
    // «Los Corintios», while talking about the second letter: that one.
    if (named && named.books.length > 1 && book && !last!.either && named.books.includes(book))
      named.books = [book];
    let refs = named
      ? named.books.map(b => readAfterBook(words, named.next, b)).filter(r => r !== null)
      : [];
    if (!refs.length) {
      refs = named
        // «En los Hechos, los cinco primeros versículos del capítulo tres».
        ? named.books.flatMap(b => readBeforeBook(words, skip(words, named.next, FILLERS), names, b))
        : readBeforeBook(words, i, names, book ?? null, last?.chapter)
            .filter(r => !growing || r.end < words.length || r.bookId !== last?.bookId || words.slice(i).some((_, k) => readBook(words, i + k, names)));
    }
    if (refs.length) {
      if (new Set(refs.map(r => r.bookId)).size > 1)
        refs = refs.map(r => ({ ...r, either: true }));
      found.push(...refs);
      last = refs[0]!;
      i = refs[0]!.end;
      continue;
    }
    if (book && last && CHAPTER_WORDS.has(words[i]!)) {
      const ref = readAfterBook(words, i, book);
      if (ref && namesUnknownBook(words, i)) {
        last = null;
        i = ref.end;
        continue;
      }
      // Alone, if it is one to look up, and not «el capítulo 11 de…» another book.
      const lookUp = ref && !ref.verseStart && words.slice(Math.max(0, i - 3), i).some(w => READ_WORDS.has(w))
        && !["de", "del"].includes(words[ref.end] ?? "")
        && (!growing || ref.end < words.length);
      if (ref && (ref.verseStart || lookUp)) {
        found.push(ref);
        last = ref;
        i = ref.end;
        continue;
      }
    }
    if (book && last && VERSE_WORDS.has(words[i]!)) {
      const verses = readVerses(words, skip(words, i + 1, FILLERS), versesOf(book, last.chapter));
      // «El versículo 16 del capítulo…»: of another one, still being said.
      if (verses && !["de", "del"].includes(words[verses.next] ?? "")) {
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
