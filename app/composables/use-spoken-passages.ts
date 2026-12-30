import type { FlatScreen, ItemScreens } from "~/composables/use-culto-screens";
import type { SpokenReference } from "~/utils/bible/spoken-reference";

import { fetchBooks } from "~/utils/bible/books";
import { readingPace } from "~/utils/bible/reading-pace";
import { followContext } from "~/utils/bible/spoken-context";
import { findSpokenCorrection, movePassage } from "~/utils/bible/spoken-correction";
import { followReading } from "~/utils/bible/spoken-follow";
import { findSpokenReferences, spokenWords } from "~/utils/bible/spoken-reference";
import { findSpokenVersions, versionsFor } from "~/utils/bible/spoken-version";

// The live console listening to the service: a passage that is announced
// («Juan tres dieciséis»), or read without announcing it, is offered with
// its text already loaded, one tap away from the screen; and while a
// passage on air is read aloud, its screens go on with the reader. It
// offers; whoever leads decides, unless they choose otherwise. The version
// is the one in use, or the one said («en la NVI») with the passage, after
// it, or for the reading on air.

export type SpokenPassage = {
  key: string;
  label: string;
  /** How it starts, to recognize it at a glance; empty while the Bible downloads. */
  text: string;
  /** Said by name, or recognized by its words. */
  how: "announced" | "read";
  ref: SpokenReference;
  segment: number;
  /** Asked for by voice or by hand; none: the one in use. */
  versionId?: string;
};

const MAX_OFFERS = 3;
/** A passage is offered with its text, but not later than this: the first time, the Bible is still downloading. */
const TEXT_WAIT_MS = 400;
/** Words of the phrase before that still count: «…en Romanos» · «8 28». */
const CARRY = 8;
/** «Corrige la cita» · «Hechos 2:36»: how long the passage may take to come. */
const CORRECTION_MS = 12000;
/** Words in a row that tell a verse from any other. */
const PHRASE = 6;
/** Fewer letters than these are common words («y de la que en el»). */
const PHRASE_LETTERS = 24;

/** A screen's words, without its verse numbers. */
function textOf(html: string) {
  return html.replace(/<sup>[^<]*<\/sup>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
}

export function useSpokenPassages(o: {
  flat: Ref<FlatScreen[]>;
  liveIndex: Ref<number>;
  liveEntry: Ref<ItemScreens | null>;
  goTo: (index: number) => void;
  /** The version of the reading a screen is of; null: it is not a reading. */
  versionAt: (index: number) => string | null;
  /** Puts a passage on the screen: the slide that has it, or a new reading. */
  show: (label: string, at: number, versionId?: string) => void;
  /** Another passage in the place of the reading on air. */
  correct: (label: string, versionId?: string) => void;
}) {
  const bible = useBibleStore();
  const { show: toast } = useUndoToast();
  const settings = useLocalStorage("culto-escuchar", {
    deviceId: "",
    /** The passage on air goes on with the reader. */
    follow: true,
    /** What is read of it, in colour on the screen. */
    paint: true,
    /** An announced passage goes on the screen by itself. */
    auto: false,
  }, { mergeDefaults: true });

  const offers = ref<SpokenPassage[]>([]);
  const heard = ref("");
  /** Not offered again while the same phrase goes on: shown or dismissed. */
  const settled = new Set<string>();
  /** How each passage starts; null: it could not be read. */
  const texts = new Map<string, Promise<string | null>>();
  let context = followContext();
  let carried = "";

  const books = computedAsync(() => bible.currentId
    ? fetchBooks(bible.currentId).catch(() => [])
    : [], []);

  function startOf(label: string, versionId = bible.currentId): Promise<string | null> {
    const key = `${versionId}|${label}`;
    let text = texts.get(key);
    if (!text) {
      text = bible.passage(label, versionId).then(p => p?.verses.map(v => v.text).join(" ").replace(/\s+/g, " ").trim().slice(0, 160) || null, () => {
        // Not kept: the download failed, and the next time it may not.
        texts.delete(key);
        return null;
      });
      texts.set(key, text);
    }
    return text;
  }

  // ------------------------------------------------- where it already is
  /** The passage a screen shows: a reading's own heading, a slide's reference. */
  function refsOn(screen: FlatScreen["screen"]): SpokenReference[] {
    return screen.type === "page"
      ? findSpokenReferences([screen.eyebrow, screen.title, screen.reference].join(" . "), books.value)
      : [];
  }
  function has(screen: FlatScreen["screen"], ref: SpokenReference, verse: number | undefined) {
    return refsOn(screen).some(r => r.bookId === ref.bookId && r.chapter === ref.chapter
      && (verse === undefined
        ? r.verseStart === undefined || r.verseStart === 1
        : r.verseStart === undefined || (r.verseStart <= verse && (r.verseEnd ?? r.verseStart) >= verse)));
  }
  /** The first screen of the service with this passage whole; -1: none. */
  function find(ref: SpokenReference, versionId?: string): number {
    const list = o.flat.value;
    const places = list.map((s, at) => ({ s, at })).filter(({ s, at }) => (!versionId || o.versionAt(at) === versionId) && has(s.screen, ref, ref.verseStart)
      && list.some(x => x.itemId === s.itemId && has(x.screen, ref, ref.verseEnd)));
    // Near what is on air first: from here on, then what went before.
    return (places.find(p => p.at >= o.liveIndex.value) ?? places.at(-1))?.at ?? -1;
  }
  /**
   * Nothing to offer: it is on the screen. What is being read, also when it
   * is on another screen of the reading on air, which follows the reader.
   */
  function onAir({ ref, how, versionId }: SpokenPassage) {
    const live = o.flat.value[o.liveIndex.value];
    if (!live || (versionId && o.versionAt(o.liveIndex.value) !== versionId))
      return false;
    return has(live.screen, ref, ref.verseStart)
      || (how === "read" && o.liveEntry.value?.item.kind === "reading"
        && o.flat.value.some(s => s.itemId === live.itemId && has(s.screen, ref, ref.verseStart)));
  }

  // ------------------------------------------------------------- offering
  const settledKey = (p: SpokenPassage) => `${p.key}|${p.versionId ?? ""}`;
  const settle = (p: SpokenPassage) => {
    settled.add(settledKey(p));
    offers.value = offers.value.filter(x => x.key !== p.key);
  };
  function show(p: SpokenPassage) {
    settle(p);
    o.show(p.label, find(p.ref, p.versionId), p.versionId);
  }

  /** Its text, or "" once it has taken too long since it was first said. */
  const soon = new Map<string, Promise<string | null>>();
  function startSoon(label: string, versionId?: string): Promise<string | null> {
    const key = `${versionId ?? ""}|${label}`;
    let text = soon.get(key);
    if (!text) {
      text = Promise.race([
        startOf(label, versionId),
        new Promise<string>(resolve => setTimeout(resolve, TEXT_WAIT_MS, "")),
      ]);
      soon.set(key, text);
      text.finally(() => soon.delete(key));
    }
    return text;
  }

  /** Its text when it comes; without one, back to the version in use, or it is not a passage to show. */
  async function fillIn(key: string, label: string, versionId?: string) {
    const text = await startOf(label, versionId);
    const mine = (p: SpokenPassage) => p.key === key && p.versionId === versionId;
    if (text) {
      offers.value = offers.value.map(p => mine(p)
        ? { ...p, text }
        : p);
      return;
    }
    if (!versionId) {
      offers.value = offers.value.filter(p => !mine(p));
      return;
    }
    if (!offers.value.some(mine))
      return;
    toast("No se pudo abrir esa versión. Revisa la conexión.");
    offers.value = offers.value.map(p => mine(p)
      ? { ...p, versionId: undefined, text: "" }
      : p);
    fillIn(key, label);
  }
  /** Another version for a passage already offered, by hand. */
  function choose(p: SpokenPassage, versionId: string) {
    offers.value = offers.value.map(x => x.key === p.key
      ? { ...x, versionId, text: "" }
      : x);
    fillIn(p.key, p.label, versionId);
  }

  /** The last one that arrived: they can come out of order. */
  const settledTurn = {
    announced: { segment: -1, turn: 0 },
    read: { segment: -1, turn: 0 },
  };
  let turns = 0;
  async function offer(refs: SpokenReference[], segment: number, how: SpokenPassage["how"], versionOf?: (ref: SpokenReference) => string | undefined) {
    const turn = ++turns;
    const found = await Promise.all(refs.map(async (ref): Promise<SpokenPassage | null> => {
      const key = `${segment}|${ref.label}`;
      let versionId = versionOf?.(ref);
      let text = await startSoon(ref.label, versionId);
      // That version could not be read (no connection): the one in use.
      if (text === null && versionId) {
        versionId = undefined;
        text = await startSoon(ref.label);
      }
      if (text === "")
        fillIn(key, ref.label, versionId);
      return text !== null
        ? {
            key,
            label: ref.label,
            text,
            how,
            ref,
            segment,
            versionId,
          }
        : null;
    }));
    // The phrase went on meanwhile and its newer offer is already there.
    if (settledTurn[how].segment === segment && settledTurn[how].turn > turn)
      return;
    settledTurn[how] = { segment, turn };
    const fresh = found.filter(p => !!p && !settled.has(settledKey(p)) && !onAir(p)) as SpokenPassage[];
    const names = new Set(fresh.map(p => p.label));
    // The phrase grows («Juan 3:1» → «Juan 3:16»): its offers are replaced,
    // and a chapter alone by its verses once they are said.
    const rest = offers.value.filter(p => !names.has(p.label)
      && !(p.segment === segment && p.how === how)
      && !(p.ref.verseStart === undefined && fresh.some(f => f.ref.bookId === p.ref.bookId && f.ref.chapter === p.ref.chapter)));
    offers.value = [
      ...fresh.reverse(),
      ...rest,
    ].slice(0, MAX_OFFERS);
  }

  // ------------------------------------------- read without announcing it
  let searching = false;
  async function recognize(words: string[], segment: number) {
    const phrase = words.filter(w => !/^\d+$/.test(w)).slice(-PHRASE).join(" ");
    if (searching || !bible.currentId || phrase.split(" ").length < PHRASE || phrase.length < PHRASE_LETTERS)
      return;
    searching = true;
    try {
      const rows = await bible.search(phrase, 2);
      const row = rows.length === 1
        ? rows[0]!
        : null;
      if (!row)
        return;
      const book = books.value.find(b => b.id === row.bookId);
      if (!book)
        return;
      // The next verse of the one being read: the same passage, longer.
      const before = offers.value.find(p => p.ref.bookId === row.bookId && p.ref.chapter === row.chapter && p.ref.verseStart !== undefined);
      const last = before?.ref.verseEnd ?? 0;
      if (before && row.verse >= before.ref.verseStart! && row.verse <= last)
        return;
      const start = before?.how === "read" && row.verse === last + 1
        ? before.ref.verseStart!
        : row.verse;
      const label = `${book.name} ${row.chapter}:${start}${row.verse > start
        ? `-${row.verse}`
        : ""}`;
      if (start !== row.verse)
        offers.value = offers.value.filter(p => p.key !== before!.key);
      const [ref] = findSpokenReferences(label, books.value);
      if (ref)
        await offer([ref], segment, "read");
    }
    catch {
      // No Bible on this device yet.
    }
    finally {
      searching = false;
    }
  }

  // ------------------------------------------------- going on with the reader
  const reader = computed(() => {
    const entry = o.liveEntry.value;
    if (entry?.item.kind !== "reading" || !entry.screens.length)
      return null;
    const screens = entry.screens.map(s => s.type === "page"
      ? textOf(s.html)
      : "");
    return {
      follower: followReading(screens),
      pace: readingPace(screens.join(" ")),
    };
  });
  watch([
    reader,
    () => o.flat.value[o.liveIndex.value]?.index,
  ], ([r, index]) => {
    if (!r)
      return;
    const before = r.follower.position();
    r.follower.moveTo(index ?? 0);
    // By hand: from there, and without the pace it had.
    if (r.follower.position() !== before)
      r.pace.from(r.follower.position());
  }, { flush: "sync", immediate: true });

  /** The screen being read and how many of its words are. */
  const read = ref<{ itemId: string; index: number; words: number } | null>(null);
  /** For the screen on air: its words already read. */
  const readWords = computed(() => {
    const live = o.flat.value[o.liveIndex.value];
    return settings.value.paint && live && read.value?.itemId === live.itemId && read.value.index === live.index
      ? read.value.words
      : 0;
  });
  // Off this screen, what was read of it is over.
  watch(() => {
    const live = o.flat.value[o.liveIndex.value];
    return live && `${live.itemId}|${live.index}`;
  }, () => (read.value = null), { flush: "sync" });
  let nextWord: ReturnType<typeof setTimeout> | undefined;
  /** What is read by now, and again when the next word is due. */
  function paintRead() {
    clearTimeout(nextWord);
    const live = o.flat.value[o.liveIndex.value];
    if (!reader.value || !live)
      return;
    const { follower, pace } = reader.value;
    const now = performance.now();
    const words = follower.onScreen(pace.at(now), live.index);
    if (words !== (read.value?.words ?? 0))
      read.value = { itemId: live.itemId, index: live.index, words };
    const wait = pace.next(now);
    if (wait !== null)
      nextWord = setTimeout(paintRead, Math.max(wait, 15));
  }
  onScopeDispose(() => clearTimeout(nextWord));
  function follow(text: string) {
    const live = o.flat.value[o.liveIndex.value];
    if (!reader.value || !live)
      return;
    const { follower, pace } = reader.value;
    const to = follower.heard(text);
    pace.heard(follower.position(), performance.now());
    if (settings.value.follow && to > live.index)
      o.goTo(o.liveIndex.value + to - live.index);
    paintRead();
  }

  // ------------------------------------------------------------- what is said
  /** What a version said on its own is for, while its phrase goes on: the passage offered, or the reading on air. */
  let versionFor: { segment: number; ref: SpokenReference | null } | null = null;
  function passageAtHand(segment: number): SpokenReference | null {
    if (versionFor?.segment !== segment) {
      const item = o.liveEntry.value?.item;
      versionFor = {
        segment,
        ref: offers.value[0]?.ref ?? (item?.kind === "reading"
          ? findSpokenReferences(item.reference, books.value)[0] ?? null
          : null),
      };
    }
    return versionFor.ref;
  }

  // ------------------------------------------------- correcting what is on air
  /** «Corrige la cita», and the passage comes in the next phrase: until when it is waited for. */
  let correctingUntil = 0;
  /** An order to correct the reading on air, once its phrase is over; true: done. */
  function correct(words: string[], before: number, said: SpokenReference | undefined, versionId?: string): boolean {
    const entry = o.liveEntry.value;
    const onScreen = entry?.item.kind === "reading"
      ? findSpokenReferences(entry.label, books.value)[0]
      : undefined;
    if (!onScreen)
      return false;
    const order = findSpokenCorrection(words, before);
    const waited = Date.now() < correctingUntil;
    if (order?.replace)
      correctingUntil = Date.now() + CORRECTION_MS;
    // «Me equivoqué, es el versículo 36»: of the chapter on the screen.
    const ref = order?.replace || waited
      ? findSpokenReferences(words.slice(before).join(" "), books.value, onScreen).at(-1) ?? said
      : undefined;
    const label = ref?.label ?? (order?.move && movePassage(onScreen, order.move, books.value));
    if (!label) {
      if (order?.move)
        toast("La cita no se puede mover hasta ahí.");
      return false;
    }
    correctingUntil = 0;
    offers.value = offers.value.filter(p => p.label !== label);
    context.said(findSpokenReferences(label, books.value), Date.now());
    if (label !== onScreen.label || versionId)
      o.correct(label, versionId);
    return true;
  }

  /** Said before the Bible's books were here: understood once they are. */
  let waiting: Parameters<typeof hear> | null = null;
  watch(books, (list) => {
    if (list.length && waiting)
      hear(...waiting);
  });
  function hear(text: string, segment: number, final: boolean) {
    heard.value = text;
    if (!books.value.length) {
      waiting = [text, segment, final];
      return;
    }
    waiting = null;
    const all = `${carried} ${text}`.trim();
    const before = spokenWords(carried).length;
    const words = spokenWords(all);
    const item = o.liveEntry.value?.item;
    const onScreen = item?.kind === "reading"
      ? findSpokenReferences(item.reference, books.value)[0]
      : null;
    const known = findSpokenReferences(all, books.value, context.at(Date.now(), onScreen), !final);
    const { of, alone } = versionsFor(known, findSpokenVersions(words, bible.versions.map(v => v.id), known));
    // New: said in this phrase, or its version («Juan 3:16» · «en la NVI»).
    const refs = known.filter(r => Math.max(r.end, of.get(r)?.end ?? 0) > before);
    const version = refs.length
      ? undefined
      : alone.findLast(v => v.end > before);
    const atHand = version && passageAtHand(segment);
    if (atHand)
      refs.push(atHand);
    if (final && correct(words, before, refs.at(-1), refs.length
      ? of.get(refs.at(-1)!)?.id
      : undefined)) {
      // Not offered too, nor said again with the next phrase.
      turns++;
      settledTurn.announced = { segment, turn: turns };
      offers.value = offers.value.filter(p => p.segment !== segment);
      carried = "";
      return;
    }
    follow(words.join(" "));
    // The same passage twice in a phrase: once.
    const unique = [
      ...new Map(refs.map(r => [r.label, r])).values(),
    ];
    offer(unique, segment, "announced", ref => ref === atHand
      ? version!.id
      : of.get(ref)?.id).then(() => {
      if (!final || !settings.value.auto)
        return;
      const first = offers.value.find(p => p.segment === segment && p.how === "announced" && p.ref.verseStart !== undefined);
      if (first)
        show(first);
    });
    if (!refs.length)
      recognize(words, segment);
    if (final) {
      context.said(refs, Date.now());
      // A version already given to its passage is not for the next one too.
      const given = Math.max(0, ...[
        ...of.values(),
      ].map(v => v.end), atHand
        ? version!.end
        : 0);
      carried = words.slice(given).slice(-CARRY).join(" ");
    }
  }

  const speech = useSpeech({
    deviceId: () => settings.value.deviceId,
    onText: hear,
  });
  function start() {
    offers.value = [];
    settled.clear();
    heard.value = "";
    waiting = null;
    carried = "";
    context = followContext();
    versionFor = null;
    correctingUntil = 0;
    speech.start();
  }
  function stop() {
    speech.stop();
    offers.value = [];
    clearTimeout(nextWord);
    read.value = null;
  }
  function setDevice(id: string) {
    settings.value.deviceId = id;
    if (speech.status.value !== "off")
      speech.start();
  }

  return {
    supported: speech.supported,
    status: speech.status,
    error: speech.error,
    devices: speech.devices,
    settings,
    offers,
    heard,
    readWords,
    start,
    stop,
    setDevice,
    show,
    choose,
    dismiss: settle,
  };
}
