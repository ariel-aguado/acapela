import type { SpokenContext, SpokenReference } from "./spoken-reference";

// The passage being talked about, for what is said without its book: «en el
// verso 7», «el capítulo 4 versículo 3», «los Corintios». A preacher quotes
// another book in passing and comes back to the text of the day without
// naming it again; so, a moment after a quote, it is the passage on the
// screen or, without one, the one named again and again.

/** How long a quote in passing keeps what is said without a book. */
const PASSING_MS = 20000;
/** Said again: later than this. Sooner, it is one quote in two phrases («…capítulo 3» · «verso 27»). */
const AGAIN_MS = 10000;

export function followContext() {
  let last: { ref: SpokenContext; at: number } | null = null;
  let main: SpokenContext | null = null;
  /** When each passage was first said. */
  const first = new Map<string, number>();

  return {
    /** What a verse said alone is of. `onScreen`: the reading on air. */
    at(now: number, onScreen?: SpokenContext | null): SpokenContext | null {
      if (last && now - last.at <= PASSING_MS)
        return last.ref;
      return onScreen ?? main ?? last?.ref ?? null;
    },
    /** The passages of a phrase, once it is over. */
    said(refs: SpokenReference[], now: number) {
      const ref = refs.at(-1);
      if (!ref)
        return;
      last = { ref, at: now };
      for (const key of new Set(refs.filter(r => !r.either).map(r => `${r.bookId}|${r.chapter}`))) {
        const before = first.get(key);
        if (before === undefined)
          first.set(key, now);
        else if (now - before > AGAIN_MS)
          main = refs.findLast(r => `${r.bookId}|${r.chapter}` === key)!;
      }
    },
  };
}
