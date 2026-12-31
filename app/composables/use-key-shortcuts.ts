import { matchesCombo } from "~/utils/culto/shortcuts";

/**
 * A page's keyboard shortcuts. Never while typing, with a dialog open (the
 * page says when: `blocked`) or inside a menu, whose arrows and letters are
 * its own; except in the page's «Opciones» (`menu`), where the keys drawn
 * beside each entry choose it.
 */
export function useKeyShortcuts(options: {
  blocked: () => boolean;
  menu: Ref<boolean>;
  /** False: the page has its own Ctrl+Z. */
  undoToast?: boolean;
}) {
  const { toast, show, hide, runAction } = useUndoToast();

  function typing(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
  }

  function bind(combos: string[], run: () => void, { inMenu = true } = {}) {
    useEventListener(window, "keydown", (e: KeyboardEvent) => {
      if (e.repeat || typing(e) || options.blocked() || !combos.some(c => matchesCombo(e, c)))
        return;
      if (options.menu.value) {
        // Only what can be drawn beside an entry: a letter, or ⇧ and a key.
        if (!inMenu || !(/^[a-z?]$/i.test(e.key) || (e.shiftKey && /^(?:Delete|Backspace|Enter)$/.test(e.key))))
          return;
        e.preventDefault();
        options.menu.value = false;
        // Once the menu has let go of the focus, so a dialog keeps it.
        setTimeout(run, 0);
        return;
      }
      if ((e.target as HTMLElement | null)?.closest?.("[role=menu], [role=listbox]"))
        return;
      e.preventDefault();
      run();
    });
  }

  /**
   * What cannot be taken back is not done by one key (NN/g: error
   * prevention): the first press asks, the second one, or its button, does it.
   */
  function twice(question: string, label: string, run: () => void) {
    if (toast.value?.message === question) {
      hide();
      run();
      return;
    }
    show(question, { label, run }, 6000);
  }

  // Ctrl+Z: the notice's «Deshacer», while it shows.
  if (options.undoToast !== false) {
    bind(["ctrl+z"], () => {
      if (toast.value?.actionLabel === "Deshacer")
        runAction();
    }, { inMenu: false });
  }

  return { bind, twice };
}
