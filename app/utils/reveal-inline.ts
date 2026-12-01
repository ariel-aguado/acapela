/**
 * Brings `el` into view inside its row `box`, sideways only: scrollIntoView
 * would also scroll the page to it, which on the phone (everything one under
 * the other) jumps down to a strip the person is not looking at.
 */
export function revealInline(box: HTMLElement | null | undefined, el: Element | null | undefined, margin = 8, smooth = false) {
  if (!box || !el)
    return;
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const delta = r.left < b.left
    ? r.left - b.left - margin
    : r.right > b.right
      ? r.right - b.right + margin
      : 0;
  if (delta) {
    box.scrollBy({
      left: delta,
      behavior: smooth ? "smooth" : "auto",
    });
  }
}
