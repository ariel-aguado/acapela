import type { Screen } from "~/utils/culto/screens";
import type { ScreenMessage, ScreenMotion, ScreenTransition } from "~~/lib/culto";

/** A message over the screen, as it is on air. */
export type ProjectorMessage = {
  message: ScreenMessage;
  /** A new key replays its entrance. */
  key: string;
  /** Date.now() when it went on air (a countdown counts from it). */
  startedAt: number;
  /** CSS font-family of the church's theme. */
  themeFont: string;
};

/**
 * What the projector window needs to draw: nothing else crosses the channel.
 * A hymn verse or a designed page (see utils/culto/screens.ts), already laid
 * out by the console.
 */
export type ProjectorState = {
  screen: Screen | null;
  black: boolean;
  /** What is on air, so the projector knows when it changes. */
  key?: string;
  /** How it gives way to the next one. */
  transition?: ScreenTransition;
  /** How the texts come in and what the background does (the theme's). */
  motion?: ScreenMotion;
  /** A message over whatever is projected. */
  message?: ProjectorMessage | null;
  /** The room's QR in a corner, to follow the service on the phone. */
  qr?: ProjectorQr | null;
};

export type ProjectorQr = {
  /** SVG markup of the code. */
  svg: string;
  /** The short link, written under it ("acapela.app/programa?sala=K7M2QX"). */
  url: string;
};

type Message
  = | { type: "state"; state: ProjectorState }
    | { type: "hello" }
    | { type: "heartbeat" }
    | { type: "bye" }
    | { type: "close" };

const CHANNEL = "acapela-projector";
export const PROJECTOR_WINDOW_NAME = "acapela-projector";

/**
 * Operator side: publishes the live state and tracks whether a projector
 * window is listening (it says hello on load and sends a heartbeat).
 */
export function useProjectorSender(state: Ref<ProjectorState> | ComputedRef<ProjectorState>) {
  const connected = ref(false);
  let lastSeen = 0;
  let channel: BroadcastChannel | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  function post() {
    // JSON round-trip: reactive proxies are not structured-cloneable.
    channel?.postMessage({
      type: "state",
      state: JSON.parse(JSON.stringify(state.value)),
    } satisfies Message);
  }

  onMounted(() => {
    if (typeof BroadcastChannel === "undefined")
      return;
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<Message>) => {
      if (e.data.type === "hello" || e.data.type === "heartbeat") {
        lastSeen = Date.now();
        connected.value = true;
        if (e.data.type === "hello")
          post();
      }
      else if (e.data.type === "bye") {
        connected.value = false;
      }
    };
    timer = setInterval(() => {
      connected.value = Date.now() - lastSeen < 5000;
    }, 1500);
    post();
  });

  watch(state, post, { deep: true });

  /**
   * Ends the projection: every projector window closes itself. Over the
   * channel, so it works too after the console was reloaded.
   */
  function close() {
    channel?.postMessage({ type: "close" } satisfies Message);
    lastSeen = 0;
    connected.value = false;
  }

  // Leaving the console (to edit), the projector keeps what it shows; what was
  // taken off while leaving (a message) is said now, or it would stay on.
  onBeforeUnmount(() => {
    post();
    if (timer)
      clearInterval(timer);
    channel?.close();
  });

  return { connected, close };
}

/** Projector side: receives the live state and keeps announcing itself. */
export function useProjectorReceiver() {
  const state = ref<ProjectorState | null>(null);
  /** The console ended it, and the browser kept the window open. */
  const ended = ref(false);
  let channel: BroadcastChannel | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  function bye() {
    channel?.postMessage({ type: "bye" } satisfies Message);
  }

  onMounted(() => {
    if (typeof BroadcastChannel === "undefined")
      return;
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<Message>) => {
      if (ended.value)
        return;
      if (e.data.type === "state") {
        state.value = e.data.state;
      }
      else if (e.data.type === "close") {
        ended.value = true;
        state.value = null;
        if (timer)
          clearInterval(timer);
        // Only a window the console opened may close itself; one opened by
        // hand stays, with nothing projected.
        window.close();
      }
    };
    channel.postMessage({ type: "hello" } satisfies Message);
    timer = setInterval(() => channel?.postMessage({ type: "heartbeat" } satisfies Message), 2000);
    window.addEventListener("pagehide", bye);
  });

  onBeforeUnmount(() => {
    bye();
    if (timer)
      clearInterval(timer);
    window.removeEventListener("pagehide", bye);
    channel?.close();
  });

  return { state, ended };
}
