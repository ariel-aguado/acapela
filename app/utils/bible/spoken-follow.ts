import { spokenWords } from "./spoken-reference";

// Following a passage while it is read aloud: which of its screens the
// reader is on, from the last words heard. The recognizer drops and
// changes words, so what is heard is lined up with the text allowing gaps,
// and only a clear match moves it, always forward.

/** Words looked at: the last ones heard. */
const HEARD = 8;
/** How many of them must be in their place. */
const NEEDED = 5;
/** Farther than this in one go, nearly all of them: verses repeat each other's words. */
const NEAR = 14;
const NEEDED_FAR = 7;
/** How far back the same words are looked for: heard again, they are where the reader already is. */
const BEHIND = 6;
/** Words left on a screen when the reader is taken as done with it (hearing lags behind). */
const LEFT = 1;
/** The first words of a screen, in a row, before there are enough to line up. */
const OPENING = 2;
/** How far ahead the reader can be found, in words. */
const AHEAD = 45;

/** The word, or how it begins: the recognizer writes them as they are said («uni», «unigén»). */
const begun = (heard: string, word: string) => heard === word || (heard.length > 1 && word.startsWith(heard));

/** How many of `heard` appear in order in `text`, ending exactly at its last word. */
function matched(heard: string[], text: string[]): number {
  if (!heard.length || !begun(heard.at(-1)!, text.at(-1)!))
    return 0;
  // Said halfway, it is that word; a whole one is a better match.
  if (heard.at(-1) !== text.at(-1)) {
    return 0.5 + matched([
      ...heard.slice(0, -1),
      text.at(-1)!,
    ], text) - 1;
  }
  // Longest common subsequence: a dropped or changed word costs only itself.
  let row = Array.from<number>({ length: text.length + 1 }).fill(0);
  for (const h of heard) {
    const next = [0];
    text.forEach((t, j) => next.push(h === t
      ? row[j]! + 1
      : Math.max(next[j]!, row[j + 1]!)));
    row = next;
  }
  return row.at(-1)!;
}

export type Follower = {
  /** What was heard last → the screen to show; the same one until it is read. */
  heard: (text: string) => number;
  /** Someone changed the screen by hand: go on from there. */
  moveTo: (screen: number) => void;
  /** Words heard, of the whole passage. */
  position: () => number;
  /** Of so many words of the passage, those of a screen. */
  onScreen: (words: number, screen: number) => number;
};

/** `screens`: the words of each screen of the passage, in order. */
export function followReading(screens: string[]): Follower {
  const words: string[] = [];
  const ends: number[] = [];
  for (const screen of screens) {
    words.push(...spokenWords(screen));
    ends.push(words.length);
  }
  let at = 0;
  let current = 0;
  /** Words read of what comes after `at`, while they are too few to be sure. */
  let opening = 0;
  /** Got here by reading: the very next word is enough to go on. */
  let reading = false;
  let latest: string[] = [];
  /** Heard before someone moved the screen: it does not count any more. */
  let past = "";

  function heard(text: string): number {
    const all = spokenWords(text);
    latest = all.slice(-HEARD);
    const spoken = all.join(" ");
    const cut = past
      ? spoken.lastIndexOf(past)
      : -1;
    const tail = cut < 0
      ? latest
      : spokenWords(spoken.slice(cut + past.length)).slice(-HEARD);
    // «Porque de tal…»: the start of the screen, word for word.
    for (let n = Math.min(NEEDED, tail.length); n >= (reading ? 1 : OPENING) && n > opening; n--) {
      if (tail.slice(-n).every((w, k) => k < n - 1
        ? w === words[at + k]
        : begun(w, words[at + k] ?? ""))) {
        opening = n;
      }
    }
    if (tail.length < NEEDED)
      return current;
    let best = 0;
    let where = at;
    for (let p = Math.max(1, at - BEHIND); p <= Math.min(words.length, at + AHEAD); p++) {
      const score = matched(tail, words.slice(Math.max(0, p - HEARD - 2), p));
      if (score > best) {
        best = score;
        where = p;
      }
    }
    if (where > at && best >= (where - at > NEAR
      ? NEEDED_FAR
      : NEEDED)) {
      at = where;
      opening = 0;
      reading = true;
    }
    while (current < screens.length - 1 && at >= ends[current]! - LEFT)
      current++;
    return current;
  }

  function moveTo(screen: number) {
    if (screen === current)
      return;
    current = Math.min(Math.max(screen, 0), screens.length - 1);
    at = current
      ? ends[current - 1]!
      : 0;
    past = latest.join(" ");
    opening = 0;
    reading = false;
  }

  const position = () => Math.min(at + opening, words.length);
  function onScreen(count: number, screen: number) {
    const start = screen
      ? ends[screen - 1]!
      : 0;
    const end = ends[screen] ?? start;
    return Math.min(Math.max(count, start), end) - start;
  }

  return { heard, moveTo, position, onScreen };
}
