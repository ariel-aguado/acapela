// The keys of the service's two pages, in one place: the handlers, the menus
// and the help all read them from here, so what is shown is what works.
// Two rules (NN/g: consistency and standards, recognition rather than recall):
//  · a letter alone is what is done all the time on that page;
//  · ⇧ and a letter is something of «Opciones», the same letter in both
//    pages for the same thing (⇧C share, ⇧S SúperBiblia).
// What cannot be taken back asks for the key twice.

/** «Opciones» of both pages. */
const SHARED = {
  options: "o",
  help: "?",
  allSlides: "t",
  share: "shift+c",
  atril: "shift+s",
  remove: "shift+Delete",
} as const;

/** In «Ver todas», of both pages: to its search. */
export const SLIDES_FIND = "/";

export const LIVE_KEYS = {
  ...SHARED,
  projector: "shift+p",
  tv: "shift+t",
  present: "f",
  qr: "q",
  remote: "shift+r",
  listen: "e",
  content: "d",
  messages: "shift+m",
  hideMessage: "x",
  saveQuick: "s",
  closePassage: "shift+v",
  leave: "shift+e",
  resetTime: "shift+h",
} as const;

export const EDITOR_KEYS = {
  ...SHARED,
  start: "shift+Enter",
  hymn: "h",
  reading: "l",
  screen: "d",
  slides: "p",
  message: "m",
  hide: "x",
  cut: "s",
  join: "u",
  reset: "r",
  removeItem: "Delete",
  church: "shift+i",
  look: "shift+a",
  create: "shift+n",
  duplicate: "shift+d",
  template: "shift+g",
  list: "shift+l",
  download: "shift+b",
  send: "shift+v",
  open: "shift+o",
} as const;

/** The editor of a presentation (CultoMarkdownEditor). */
export const DECK_KEYS = {
  options: SHARED.options,
  help: SHARED.help,
  allSlides: SHARED.allSlides,
  rehearse: "f",
  add: "n",
  duplicate: "ctrl+d",
  remove: "Delete",
  undo: "ctrl+z",
  redo: "ctrl+shift+z",
} as const;

const NAMES: Record<string, string> = {
  shift: "⇧",
  alt: "Alt",
  ctrl: "Ctrl",
  space: "Espacio",
  Delete: "Supr",
  Enter: "↵",
  ArrowUp: "↑",
  ArrowDown: "↓",
};

/** A combination as it is drawn, key by key: "shift+m" → ⇧ M. */
export function kbdsOf(combo: string): string[] {
  return combo.split("+").map(part => NAMES[part] ?? part.toUpperCase());
}

/** And in a tooltip: «⇧M». */
export function kbdText(combo: string): string {
  return kbdsOf(combo).join(combo.startsWith("shift")
    ? ""
    : "+");
}

/** Whether a key press is that combination. Caps Lock does not matter. */
export function matchesCombo(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.split("+");
  const key = parts.pop()!;
  if ((e.ctrlKey || e.metaKey) !== parts.includes("ctrl") || e.altKey !== parts.includes("alt"))
    return false;
  // The Mac's «Delete» is Backspace.
  if (key === "Delete")
    return (e.key === "Delete" || e.key === "Backspace") && e.shiftKey === parts.includes("shift");
  if (key === "Enter" || /^[a-z]$/.test(key))
    return e.key.toLowerCase() === key.toLowerCase() && e.shiftKey === parts.includes("shift");
  return e.key === key;
}
