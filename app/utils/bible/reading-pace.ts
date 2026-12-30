// The recognizer writes a word some tenths of a second after it is said, and
// in bursts. Between one and the next, the reading goes on at the reader's
// own pace: what is coloured keeps up with the voice instead of running
// after it. It only gets a little ahead of what was heard, waits at a full
// stop until the next sentence is heard, and never goes back.

/** From a word being said to being written by Chrome, in ms (measured with a real reading: scripts/lib/reading-heard.json). */
const LAG = 250;
/** How long it goes on by itself with nothing new heard: the reader has paused. */
const ALONE = 150;
/** And never farther than this from what was heard, in words. */
const WORDS_AHEAD = 2;
/** Letters a second of someone reading aloud: to begin with, and the slowest and the fastest. */
const PACE = 14;
const SLOWEST = 8;
const FASTEST = 22;
/** What was read this last while tells the pace. */
const WINDOW = 3000;
/** The breath at a comma, in letters. */
const COMMA = 3;

export type ReadingPace = {
  /** Heard up to this word (a count), now. */
  heard: (words: number, now: number) => void;
  /** Moved by hand, or another screen: from this word, without a pace yet. */
  from: (words: number) => void;
  /** Words being read or already read. */
  at: (now: number) => number;
  /** In how many ms the next word is due; null: not until more is heard. */
  next: (now: number) => number | null;
};

/** `text`: the passage as it is written, with its punctuation. */
export function readingPace(text: string): ReadingPace {
  /** Where each word starts, in letters; and the last one it can get to from each. */
  const starts: number[] = [];
  const stops: number[] = [];
  let letters = 0;
  for (const [, word, after] of text.matchAll(/([\p{L}\p{N}\p{M}]+)([^\p{L}\p{N}\p{M}]*)/gu)) {
    starts.push(letters);
    letters += word!.length + 1;
    if (/[,;:]/.test(after!))
      letters += COMMA;
    if (/[.;:?!]/.test(after!))
      stops.push(starts.length);
  }
  starts.push(letters);
  const count = starts.length - 1;

  let anchor = 0;
  let since: number | null = null;
  let shown = 0;
  let pace = PACE;
  let recent: { at: number; letters: number }[] = [];

  function from(words: number) {
    anchor = words;
    shown = words;
    since = null;
    recent = [];
  }
  function heard(words: number, now: number) {
    if (words <= anchor)
      return;
    anchor = words;
    since = now;
    recent = [
      ...recent.filter(r => now - r.at < WINDOW),
      { at: now, letters: starts[words]! },
    ];
    const first = recent[0]!;
    if (now - first.at > 600) {
      const measured = (starts[words]! - first.letters) * 1000 / (now - first.at);
      pace = Math.min(Math.max(measured, SLOWEST), FASTEST);
    }
  }
  /** The last word it can be on without hearing more. */
  const limit = () => Math.min(stops.find(s => s >= anchor) ?? count, anchor + WORDS_AHEAD);

  function at(now: number) {
    if (since === null)
      return shown;
    const reached = starts[anchor]! + pace * (LAG + Math.min(now - since, ALONE)) / 1000;
    let words = anchor;
    while (words < limit() && starts[words]! <= reached)
      words++;
    shown = Math.max(shown, words);
    return shown;
  }
  function next(now: number) {
    const words = at(now);
    if (since === null || words >= limit())
      return null;
    const due = since + (starts[words]! - starts[anchor]!) * 1000 / pace - LAG;
    return due <= since + ALONE
      ? Math.max(due - now, 0)
      : null;
  }

  return { heard, from, at, next };
}
