/**
 * Dialogs that grow out of their panel and go back to it, with the View
 * Transition API. The transition's name goes from the panel to the dialog, so
 * only one of them has it at a time; its CSS is in main.css, by name. Without
 * the API, or with reduced motion, the dialog just opens.
 */
export function useMorphDialog(onOpen?: () => void) {
  const MORPHS = import.meta.client && "startViewTransition" in document;
  const reducedMotion = usePreferredReducedMotion();
  let last: ViewTransition | null = null;

  function nameMorph(el: HTMLElement | null, name = "") {
    document.querySelectorAll<HTMLElement>("[data-morph]").forEach((old) => {
      old.style.viewTransitionName = "";
      delete old.dataset.morph;
    });
    if (el) {
      el.style.viewTransitionName = name;
      el.dataset.morph = "";
    }
  }

  function morphDialog(open: boolean, view: {
    /** The transition's name, for its CSS. */
    name: string;
    state: Ref<boolean>;
    /** Something only the dialog has. */
    inside: string;
    /** Where it comes out of, and where it goes back to. */
    from?: HTMLElement | null;
    to: string;
  }) {
    if (open === view.state.value)
      return;
    const dialog = () => document.querySelector(view.inside)?.closest<HTMLElement>("[role=dialog]") ?? null;
    const panel = () => document.querySelector<HTMLElement>(view.to);
    const change = async () => {
      view.state.value = open;
      if (open)
        onOpen?.();
      // The dialog mounts (or leaves) a few ticks later; there are no animation
      // frames to wait for in here.
      for (let i = 0; i < 10; i++) {
        await nextTick();
        if (!!dialog() === open)
          break;
      }
    };
    if (!MORPHS || reducedMotion.value === "reduce") {
      change();
      return;
    }
    nameMorph(open
      ? view.from ?? panel()
      : dialog(), view.name);
    const morph = document.startViewTransition(async () => {
      await change();
      nameMorph(open
        ? dialog()
        : panel(), view.name);
    });
    last = morph;
    // Skipped (another one started, a hidden tab): the change is made anyway.
    morph.ready.catch(() => {});
    morph.finished.catch(() => {}).finally(() => {
      if (last !== morph)
        return;
      last = null;
      nameMorph(null);
    });
  }

  return { MORPHS, morphDialog };
}
