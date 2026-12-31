// Dragging the rows of the order with a finger. By the handle it starts at
// once; anywhere else on the row, after holding it a moment, as phones do
// with their own lists: a quick movement is still the page scrolling, and a
// tap still chooses the row. With the mouse, only the handle drags.

export const HOLD_MS = 280;
export const GRIP = "order-row__grip";

type StartEvent = Event & { pointerType?: string };
function byFinger(e: StartEvent) {
  return e.pointerType
    ? e.pointerType === "touch"
    : "touches" in e;
}

/**
 * Sortable's `filter`, asked before each start: true leaves the row alone.
 * It is also the only place to say how long this one has to be held.
 */
function filter(this: { options: { delay: number } }, e: StartEvent): boolean {
  const grip = !!(e.target as Element | null)?.closest(`.${GRIP}`);
  this.options.delay = grip
    ? 0
    : HOLD_MS;
  return !grip && !byFinger(e);
}

/** A row is held: felt in the hand, as the outline may be under the finger. */
function onChoose(e: Event) {
  const { originalEvent } = e as Event & { originalEvent?: StartEvent };
  if (originalEvent && byFinger(originalEvent))
    navigator.vibrate?.(12);
}

/** For every list of the order (VueDraggable's props). */
export const ORDER_DRAG = {
  filter: filter as unknown as string,
  preventOnFilter: false,
  delayOnTouchOnly: true,
  // A finger is never quite still while it holds.
  touchStartThreshold: 8,
  fallbackTolerance: 3,
  // The top and bottom bars of the phone cover the edges of the page.
  scrollSensitivity: 90,
  scrollSpeed: 14,
  animation: 150,
  forceFallback: true,
  ghostClass: "drag-ghost",
  chosenClass: "drag-chosen",
  onChoose,
};

/**
 * The slides of a presentation: the whole thumbnail drags, at once with the
 * mouse and after holding it with a finger; its buttons do not.
 */
export const DECK_DRAG = {
  ...ORDER_DRAG,
  filter: ".deck-act",
  delay: HOLD_MS,
};

/** Holding a row is to drag it: the browser's own menu does not come up. */
export function quietHold(e: MouseEvent) {
  if (byFinger(e))
    e.preventDefault();
}
