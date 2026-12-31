import { normalizeSlideText } from "./slide-search";

// What the search of «Ver todas» found, marked on the slides themselves: a
// stretch of their text (CSS Custom Highlight, `::highlight(culto-found)` in
// main.css), so nothing of the slide is drawn again nor moves. A browser
// without it finds the same, only unmarked.
const NAME = "culto-found";
const BLOCKS = "p, div, li, h1, h2, h3, h4, h5, h6, td, th, sup, blockquote, figcaption, pre, text, tspan";

/** The text of an element as one string, and where each piece of it is. */
function textOf(root: Element) {
  const pieces: { node: Text; at: number }[] = [];
  let text = "";
  let block: Element | null = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Element) {
      if (node.tagName === "BR")
        text += " ";
      continue;
    }
    const own = node.parentElement!.closest(BLOCKS);
    if (own !== block)
      text += " ";
    block = own;
    pieces.push({ node: node as Text, at: text.length });
    text += (node as Text).data;
  }
  return { text, pieces };
}

/** How much of a word is what was typed: «Señ» of «Señor» for «sen». */
function typedLength(word: string, typed: string): number {
  for (let end = 1; end < word.length; end++) {
    if (normalizeSlideText(word.slice(0, end)).length >= typed.length) {
      // With its accent, when it is written apart.
      while (/\p{M}/u.test(word[end] ?? ""))
        end++;
      return end;
    }
  }
  return word.length;
}

/** Marks in `roots` the words that start as one of `words` (normalized); none takes the marks off. */
export function markFound(roots: Iterable<Element>, words: string[]) {
  if (typeof Highlight === "undefined" || !CSS.highlights)
    return;
  CSS.highlights.delete(NAME);
  if (!words.length)
    return;
  // The longest first: «bendito» rather than its «b».
  const longest = [...words].sort((a, b) => b.length - a.length);
  const found = new Highlight();
  for (const root of roots) {
    const { text, pieces } = textOf(root);
    for (const match of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      const plain = normalizeSlideText(match[0]);
      const typed = longest.find(w => plain.startsWith(w));
      if (!typed)
        continue;
      const start = match.index;
      const end = start + typedLength(match[0], typed);
      // A word may be in more than one piece (a letter in bold).
      for (const { node, at } of pieces) {
        const from = Math.max(start, at);
        const to = Math.min(end, at + node.length);
        if (from >= to)
          continue;
        const range = new StaticRange({
          startContainer: node,
          startOffset: from - at,
          endContainer: node,
          endOffset: to - at,
        });
        found.add(range);
      }
    }
  }
  CSS.highlights.set(NAME, found);
}
