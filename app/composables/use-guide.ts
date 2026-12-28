import type { Driver, DriveStep, PopoverDOM } from "driver.js";

import { useLocalStorage } from "@vueuse/core";
import { driver } from "driver.js";

import type { GuideStep, GuideTour } from "~/utils/guide-tours";

import { GUIDE_TOURS } from "~/utils/guide-tours";
import "driver.js/dist/driver.css";

// Guided tours (driver.js, as in Superbiblia; steps in utils/guide-tours.ts).
// Shared by every instance (module state): the tours already seen.
const seen = useLocalStorage<string[]>("guideSeen", []);
let active: Driver | null = null;
// Closes the tour on screen and marks it seen.
let leave: (() => void) | null = null;
// Each stop() (on leaving a page, see the layout) opens a new "generation":
// a tour still waiting for its elements is dropped instead of showing up
// over the next page.
let generation = 0;
// The generation of the tour that is starting (waiting for its elements):
// the automatic one and the one from ?guia= do not both start.
let startingGeneration: number | null = null;
// The page gets its keys back a moment after the tour closes (unless
// another one started meanwhile).
function stopGuiding() {
  setTimeout(() => {
    if (startingGeneration === null && !active)
      removeKeyGate();
  }, 400);
}

// While a tour is on, its keys (← → move it and Esc leaves) are the only
// ones: the page's shortcuts (← → changing hymn or screen in the
// live console, G, B, L…) would act behind it. Heard on the document as the
// key bubbles up: the bubble's own buttons still get Enter and Space, and
// the shortcuts, on the window, never see it. Neither does driver.js, which
// also listens there and since 1.10 ignores a key it did not see go down:
// its keys are off (allowKeyboardControl) and the tour is moved from here.
// Tab passes: driver.js keeps the focus in the bubble with it.
function keyGate(e: KeyboardEvent) {
  if (e.key === "Tab")
    return;
  e.stopPropagation();
  if (active && !e.repeat) {
    if (e.key === "Escape")
      leave?.();
    else if (e.key === "ArrowRight")
      active.moveNext();
    else if (e.key === "ArrowLeft" && active.hasPreviousStep())
      active.movePrevious();
  }
  const inBubble = !!(e.target as Element | null)?.closest?.(".driver-popover");
  if (!inBubble && [
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    " ",
    "PageUp",
    "PageDown",
    "Home",
    "End",
  ].includes(e.key)) {
    e.preventDefault();
  }
}
let gated = false;
function addKeyGate() {
  if (!gated) {
    document.addEventListener("keydown", keyGate);
    gated = true;
  }
}
function removeKeyGate() {
  if (gated) {
    document.removeEventListener("keydown", keyGate);
    gated = false;
  }
}

// On screen: with a size, and not on a slide off to the side (the reader's
// hymns are side by side).
function visibleTarget(target: string): Element | undefined {
  return [
    ...document.querySelectorAll(`[data-guia="${target}"]`),
  ].find((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth;
  });
}

function dialogOpen() {
  return !!document.querySelector("[aria-modal=\"true\"], [role=\"dialog\"][data-state=\"open\"]");
}

// Waits until `check` gives something (a page's content arrives after it
// mounts: the songbook, the program, the service's screens).
async function waitFor<T>(check: () => T | undefined | false, ms: number, gen = generation): Promise<T | undefined> {
  for (let elapsed = 0; elapsed < ms; elapsed += 100) {
    if (gen !== generation)
      return undefined;
    const result = check();
    if (result)
      return result;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return undefined;
}

// Closes the tour (destroy() skips onDestroyStarted) and lets the page
// have its keys again.
function finish(d: Driver) {
  if (active === d)
    active = null;
  d.destroy();
  stopGuiding();
}

function markSeen(id: string) {
  if (!seen.value.includes(id))
    seen.value = [...seen.value, id];
}

// The step as it fits this screen (GuideStep.variants).
function forScreen(step: GuideStep): GuideStep {
  const variant = step.variants?.find(v => window.matchMedia(v.media).matches);
  return variant
    ? {
        ...step,
        ...variant,
      }
    : step;
}

function baseConfig() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    animate: !reduceMotion,
    allowKeyboardControl: false,
    smoothScroll: !reduceMotion,
    progressText: "{{current}} de {{total}}",
    nextBtnText: "Siguiente",
    prevBtnText: "Anterior",
    doneBtnText: "Listo",
    closeBtnLabel: "Saltar el recorrido",
    popoverClass: "acapela-guide",
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 14,
    // Instead of the X, «Saltar» at the bottom left (same effect: it closes
    // the tour and marks it seen). Last in the footer, so the focus lands
    // on «Siguiente»; the CSS shows it first. Not on the last step: «Listo»
    // is there.
    onPopoverRender: (popover: PopoverDOM, { driver: d }: { driver: Driver }) => {
      const { closeButton, footer } = popover;
      closeButton.textContent = "Saltar";
      footer.append(closeButton);
      if (d.isLastStep() && popover.nextButton.style.display !== "none")
        closeButton.style.display = "none";
    },
  };
}

// Tests run in headless Chrome: a tour of its own would cover the pages
// they check. The guide's own check turns them on with guideAuto.
function autoAllowed() {
  return !navigator.userAgent.includes("HeadlessChrome") || localStorage.getItem("guideAuto") === "1";
}

/**
 * Guided tours (driver.js, steps in utils/guide-tours.ts). Each one shows
 * up by itself the first time a section is opened (autoStart) and is
 * repeated on request (start, or ?guia=<id> in the address, see the layout;
 * the Guía lists them all).
 */
export function useGuide() {
  async function start(id: string) {
    const tour: GuideTour | undefined = GUIDE_TOURS[id];
    const gen = generation;
    if (!tour || startingGeneration === gen || active?.isActive())
      return;
    startingGeneration = gen;
    try {
      // Any of its steps on screen: a page shows only what applies (no
      // favorites yet, a service without a map).
      const ready = await waitFor(() => tour.steps.some(s => visibleTarget(s.target)), 8000, gen)
      // Not over a dialog (the first-run songbook picker, a sheet left
      // open): after it closes, for a while.
        && await waitFor(() => !dialogOpen(), 120_000, gen);
      if (!ready || gen !== generation) {
        stopGuiding();
        return;
      }
      // A moment for the rest of the page to settle (the lists that fill
      // in after the first element).
      await new Promise(resolve => setTimeout(resolve, 300));
      if (gen !== generation) {
        stopGuiding();
        return;
      }
    }
    finally {
      if (startingGeneration === gen)
        startingGeneration = null;
    }
    const steps: DriveStep[] = tour.steps.map(forScreen).flatMap((step) => {
      const element = visibleTarget(step.target);
      return element
        ? [
            {
              element,
              popover: { title: step.title, description: step.description, side: step.side },
            },
          ]
        : [];
    });
    if (steps.length === 0) {
      stopGuiding();
      return;
    }
    addKeyGate();
    leave = () => {
      markSeen(id);
      if (active)
        finish(active);
    };
    active = driver({
      ...baseConfig(),
      steps,
      showProgress: steps.length > 1,
      // After the page scrolled to a step, the bubble is placed again where
      // the element ended up.
      onHighlighted: () => {
        setTimeout(() => active?.refresh(), 450);
      },
      // On «Saltar», Esc, «Listo» or a tap outside: marked seen here, as
      // it starts closing. driver.js calls onDestroyed only once a step's
      // highlight has finished moving, so a tour closed mid-animation would
      // come back.
      onDestroyStarted: () => leave?.(),
    });
    active.drive();
  }

  /** Closes the tour on screen without marking it seen (on leaving the page). */
  function stop() {
    generation++;
    if (active)
      finish(active);
  }

  /** The first time the section is opened: the tour by itself. */
  function autoStart(id: string) {
    if (!seen.value.includes(id) && autoAllowed())
      start(id);
  }

  /** Every tour shows up again by itself (the Guía's «Volver a mostrarlos»). */
  function resetSeen() {
    seen.value = [];
  }

  return {
    start,
    stop,
    autoStart,
    resetSeen,
    seen: readonly(seen),
  };
}
