import type { FlatScreen, ItemScreens } from "~/composables/use-culto-screens";
import type { SpokenContext, SpokenReference } from "~/utils/bible/spoken-reference";

import { fetchBooks } from "~/utils/bible/books";
import { followReading } from "~/utils/bible/spoken-follow";
import { findSpokenReferences, spokenWords } from "~/utils/bible/spoken-reference";

// The live console listening to the service: a passage that is announced
// («Juan tres dieciséis»), or read without announcing it, is offered with
// its text already loaded, one tap away from the screen; and while a
// passage on air is read aloud, its screens go on with the reader. It
// offers; whoever leads decides, unless they choose otherwise.

export type SpokenPassage = {
  key: string;
  label: string;
  /** How it starts, to recognize it at a glance; empty while the Bible downloads. */
  text: string;
  /** Said by name, or recognized by its words. */
  how: "announced" | "read";
  ref: SpokenReference;
  segment: number;
};

const MAX_OFFERS = 3;
/** A passage is offered with its text, but not later than this: the first time, the Bible is still downloading. */
const TEXT_WAIT_MS = 400;
/** Words of the phrase before that still count: «…en Romanos» · «8 28». */
const CARRY = 8;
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
  /** Puts a passage on the screen: the slide that has it, or a new reading. */
  show: (label: string, at: number) => void;
}) {
  const bible = useBibleStore();
  const settings = useLocalStorage("culto-escuchar", {
    deviceId: "",
    /** The passage on air goes on with the reader. */
    follow: true,
    /** An announced passage goes on the screen by itself. */
    auto: false,
  }, { mergeDefaults: true });

  const offers = ref<SpokenPassage[]>([]);
  const heard = ref("");
  /** Not offered again while the same phrase goes on: shown or dismissed. */
  const settled = new Set<string>();
  /** How each passage starts; null: it could not be read. */
  const texts = new Map<string, Promise<string | null>>();
  let context: SpokenContext | null = null;
  let carried = "";

  const books = computedAsync(() => bible.currentId
    ? fetchBooks(bible.currentId).catch(() => [])
    : [], []);

  function startOf(label: string): Promise<string | null> {
    const key = `${bible.currentId}|${label}`;
    let text = texts.get(key);
    if (!text) {
      text = bible.passage(label).then(p => p?.verses.map(v => v.text).join(" ").replace(/\s+/g, " ").trim().slice(0, 160) || null, () => {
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
  function find(ref: SpokenReference): number {
    const list = o.flat.value;
    const places = list.map((s, at) => ({ s, at })).filter(({ s }) => has(s.screen, ref, ref.verseStart)
      && list.some(x => x.itemId === s.itemId && has(x.screen, ref, ref.verseEnd)));
    // Near what is on air first: from here on, then what went before.
    return (places.find(p => p.at >= o.liveIndex.value) ?? places.at(-1))?.at ?? -1;
  }
  /**
   * Nothing to offer: it is on the screen. What is being read, also when it
   * is on another screen of the reading on air, which follows the reader.
   */
  function onAir(ref: SpokenReference, how: SpokenPassage["how"]) {
    const live = o.flat.value[o.liveIndex.value];
    if (!live)
      return false;
    return has(live.screen, ref, ref.verseStart)
      || (how === "read" && o.liveEntry.value?.item.kind === "reading"
        && o.flat.value.some(s => s.itemId === live.itemId && has(s.screen, ref, ref.verseStart)));
  }

  // ------------------------------------------------------------- offering
  const settle = (p: SpokenPassage) => {
    settled.add(`${p.segment}|${p.label}`);
    offers.value = offers.value.filter(x => x.key !== p.key);
  };
  function show(p: SpokenPassage) {
    settle(p);
    o.show(p.label, find(p.ref));
  }

  /** Its text, or "" once it has taken too long since it was first said. */
  const soon = new Map<string, Promise<string | null>>();
  function startSoon(label: string): Promise<string | null> {
    let text = soon.get(label);
    if (!text) {
      text = Promise.race([
        startOf(label),
        new Promise<string>(resolve => setTimeout(resolve, TEXT_WAIT_MS, "")),
      ]);
      soon.set(label, text);
      text.finally(() => soon.delete(label));
    }
    return text;
  }

  /** The last one that arrived: they can come out of order. */
  const settledTurn = {
    announced: { segment: -1, turn: 0 },
    read: { segment: -1, turn: 0 },
  };
  let turns = 0;
  async function offer(refs: SpokenReference[], segment: number, how: SpokenPassage["how"]) {
    const turn = ++turns;
    const found = await Promise.all(refs.map(async (ref): Promise<SpokenPassage | null> => {
      const key = `${segment}|${ref.label}`;
      const text = await startSoon(ref.label);
      if (text === "") {
        // Its text when it comes; without one, it is not a passage to show.
        startOf(ref.label).then(late => offers.value = offers.value.flatMap(p => p.key !== key
          ? [p]
          : late
            ? [
                { ...p, text: late },
              ]
            : []));
      }
      return text !== null
        ? {
            key,
            label: ref.label,
            text,
            how,
            ref,
            segment,
          }
        : null;
    }));
    // The phrase went on meanwhile and its newer offer is already there.
    if (settledTurn[how].segment === segment && settledTurn[how].turn > turn)
      return;
    settledTurn[how] = { segment, turn };
    const fresh = found.filter(p => !!p && !settled.has(p.key) && !onAir(p.ref, p.how)) as SpokenPassage[];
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
  const follower = computed(() => {
    const entry = o.liveEntry.value;
    return entry?.item.kind === "reading" && entry.screens.length > 1
      ? followReading(entry.screens.map(s => s.type === "page"
          ? textOf(s.html)
          : ""))
      : null;
  });
  watch([
    follower,
    () => o.flat.value[o.liveIndex.value]?.index,
  ], ([f, index]) => f?.moveTo(index ?? 0), { flush: "sync", immediate: true });

  function follow(text: string) {
    const live = o.flat.value[o.liveIndex.value];
    if (!settings.value.follow || !follower.value || !live)
      return;
    const to = follower.value.heard(text);
    if (to > live.index)
      o.goTo(o.liveIndex.value + to - live.index);
  }

  // ------------------------------------------------------------- what is said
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
    const refs = findSpokenReferences(all, books.value, context, !final).filter(r => r.end > before);
    const words = spokenWords(all);
    follow(words.join(" "));
    // The same passage twice in a phrase: once.
    const unique = [
      ...new Map(refs.map(r => [r.label, r])).values(),
    ];
    offer(unique, segment, "announced").then(() => {
      if (!final || !settings.value.auto)
        return;
      const first = offers.value.find(p => p.segment === segment && p.how === "announced" && p.ref.verseStart !== undefined);
      if (first)
        show(first);
    });
    if (!refs.length)
      recognize(words, segment);
    if (final) {
      context = refs.at(-1) ?? context;
      carried = words.slice(-CARRY).join(" ");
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
    context = null;
    speech.start();
  }
  function stop() {
    speech.stop();
    offers.value = [];
  }
  function toggle() {
    if (speech.status.value === "off")
      start();
    else
      stop();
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
    start,
    stop,
    toggle,
    setDevice,
    show,
    dismiss: settle,
  };
}
