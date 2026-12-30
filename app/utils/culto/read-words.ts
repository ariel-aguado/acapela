// The words of a screen already read aloud, in colour. The browser paints a
// stretch of the text (CSS Custom Highlight, `::highlight(culto-read)` in
// main.css) and the markup stays as it is: nothing moves and no entrance is
// played again with every word. A browser without it just does not colour.

const NAME = "culto-read";

/** From the first word of `root` to its n-th; verse numbers are not said. */
function stretch(root: Element, count: number): Range | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let range: Range | null = null;
  let n = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest("sup"))
      continue;
    // The same words as `spokenWords`: letters and numbers.
    for (const word of node.data.matchAll(/[\p{L}\p{N}\p{M}]+/gu)) {
      if (!range) {
        range = document.createRange();
        range.setStart(node, word.index);
      }
      range.setEnd(node, word.index + word[0].length);
      if (++n >= count)
        return range;
    }
  }
  return range;
}

/** The painter of one screen: how many words are read (0: none). */
export function readPainter() {
  let mine: Range | null = null;
  return (root: Element | null | undefined, count: number) => {
    if (typeof Highlight === "undefined" || !CSS.highlights)
      return;
    let all = CSS.highlights.get(NAME);
    if (!all) {
      all = new Highlight();
      CSS.highlights.set(NAME, all);
    }
    if (mine)
      all.delete(mine);
    mine = root && count > 0
      ? stretch(root, count)
      : null;
    if (mine)
      all.add(mine);
  };
}
