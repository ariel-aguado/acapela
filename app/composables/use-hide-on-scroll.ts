// The floating capsules (the top bar's and the bottom bar's, on the phone
// and the tablet) go away while the page is scrolled down and come back as
// soon as it is scrolled up, or near its top: more room to read, as in
// Superbiblia. One state for all of them, so they go and come together, and
// whatever sticks under them (the editor's «Ajustes · Vista previa») takes
// their place.
//
// Each page scrolls in its own full-height box (.page-scroll), not the
// window: the scroll is heard on the document, and only a box that starts at
// the top and fills most of the window counts (lists inside a page do not).
// Only a scroll the person makes counts (wheel, touch, keys), measured over
// a few pixels: jumps (scrollIntoView, a new page, a re-flow) and the
// bounce at the ends would otherwise make the bars blink.

const TOP_PX = 8;
const THRESHOLD_PX = 28;
const INTENT_MS = 1200;

const visible = ref(true);
let users = 0;
let lastTop = 0;
let lastBox: EventTarget | null = null;
let intentUntil = 0;
let direction = 0;
let distance = 0;

/** Brings them back (a new page, a dialog that needs them). */
export function showChrome() {
  visible.value = true;
}

function noteIntent() {
  intentUntil = Date.now() + INTENT_MS;
}

function onKey(event: KeyboardEvent) {
  const target = event.target;
  if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable=\"true\"]"))
    return;
  if ([
    "ArrowUp",
    "ArrowDown",
    "PageUp",
    "PageDown",
    "Home",
    "End",
    " ",
  ].includes(event.key)) {
    noteIntent();
  }
}

function onScroll(event: Event) {
  const el = event.target;
  let top: number;
  if (el === document || el === document.documentElement) {
    top = window.scrollY;
  }
  else if (el instanceof HTMLElement) {
    const box = el.getBoundingClientRect();
    if (box.top > 1 || box.height < window.innerHeight * 0.6)
      return;
    top = el.scrollTop;
  }
  else {
    return;
  }
  // Another box (another page): it starts from where it is.
  if (el !== lastBox) {
    lastBox = el;
    lastTop = top;
    direction = 0;
    distance = 0;
  }
  if (top <= TOP_PX) {
    visible.value = true;
    lastTop = top;
    direction = 0;
    distance = 0;
    return;
  }
  if (Date.now() > intentUntil) {
    lastTop = top;
    direction = 0;
    distance = 0;
    return;
  }
  const delta = top - lastTop;
  lastTop = top;
  if (!delta)
    return;
  const sign = Math.sign(delta);
  if (sign !== direction) {
    direction = sign;
    distance = 0;
  }
  distance += Math.abs(delta);
  if (distance >= THRESHOLD_PX) {
    visible.value = sign < 0;
    distance = 0;
  }
}

function attach() {
  visible.value = true;
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("wheel", noteIntent, { passive: true });
  window.addEventListener("touchmove", noteIntent, { passive: true });
  window.addEventListener("keydown", onKey);
}

function detach() {
  document.removeEventListener("scroll", onScroll, { capture: true });
  window.removeEventListener("wheel", noteIntent);
  window.removeEventListener("touchmove", noteIntent);
  window.removeEventListener("keydown", onKey);
}

export function useHideOnScroll() {
  onMounted(() => {
    if (++users === 1)
      attach();
  });
  onUnmounted(() => {
    if (--users === 0)
      detach();
  });
  return {
    visible: readonly(visible),
    show: showChrome,
  };
}
