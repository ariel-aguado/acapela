<script lang="ts" setup>
import type { ProjectorMessage, ProjectorQr } from "~/composables/use-projector-channel";
import type { Screen } from "~/utils/culto/screens";
import type { ScreenMotion, ScreenTransition } from "~~/lib/culto";

import { lookVars } from "~/utils/culto/look";
import { mediaUrl } from "~/utils/culto/media";
import { TRANSITION_MS } from "~~/lib/culto";

// A projected screen that gives way to the next one with its transition:
// the leaving and the entering one stacked while it lasts. Used by the
// projector window, the console's live screen and the transition previews.
// Changes quicker than the transition (→ → →) are cut, so nothing piles up
// and the congregation never sees what is on air late.
//
// The background is a layer of its own, under the screens: the same one
// from screen to screen stays (and keeps its slow movement), only the texts
// change; a different one comes in with a fade as long as the transition.
// With `motion`, the texts of a screen that comes on enter with its
// animation, after the transition has begun.
const props = withDefaults(defineProps<{
  screen: Screen | null;
  black?: boolean;
  /** Identity of what is on air: a new key is a change of screen. */
  screenKey?: string;
  transition?: ScreenTransition;
  /** False: always a cut (the operator asked for less motion). */
  animate?: boolean;
  /** A message over the screen (hidden while the screen is black). */
  message?: ProjectorMessage | null;
  /** The room's QR, in a corner (hidden while the screen is black). */
  qr?: ProjectorQr | null;
  /** How the texts come in and what the background does (the theme's); none: still. */
  motion?: ScreenMotion;
}>(), {
  motion: undefined,
  message: null,
  qr: null,
  black: false,
  screenKey: "",
  transition: undefined,
  animate: true,
});

/**
 * Another click on the same slide (its key with «@step», see
 * useCultoScreens) is not a change of screen: the layer stays and only
 * what comes with the click appears, with the slide's own animation.
 */
const slideKey = (key: string) => key.replace(/@\d+$/, "");
const shownKey = computed(() => `${slideKey(props.screenKey)}|${props.black ? "black" : ""}`);

const kind = ref("cut");
const ms = ref(0);
let lastChange = 0;
let lastScreenKey = props.screenKey;
// Before rendering, once all the props are in (the key and its transition
// change together).
watch(shownKey, () => {
  const now = performance.now();
  // Only black on or off: always a short fade.
  const t = props.screenKey === lastScreenKey
    ? { kind: "fade" as const, speed: "fast" as const }
    : props.transition;
  lastScreenKey = props.screenKey;
  const duration = t
    ? TRANSITION_MS[t.speed]
    : 0;
  const tooSoon = now - lastChange < duration;
  lastChange = now;
  kind.value = props.animate && t && !tooSoon
    ? t.kind
    : "cut";
  ms.value = kind.value === "cut"
    ? 0
    : duration;
});

// ------------------------------------------------------------ background
const look = computed(() => props.screen && props.screen.type !== "image"
  ? props.screen.look
  : undefined);
const backgroundUrl = ref<string | null>(null);
watchEffect(async () => {
  const bg = look.value?.background;
  backgroundUrl.value = bg?.kind === "image"
    ? await mediaUrl(bg.mediaId)
    : null;
});
/** Black (and an uploaded slide, which brings its own): none under it. */
const bare = computed(() => props.black || !props.screen || props.screen.type === "image");
const backgroundKey = computed(() => bare.value
  ? "none"
  : JSON.stringify(look.value?.background ?? null));
const backgroundVars = computed(() => lookVars(look.value, backgroundUrl.value));
/** Its own change: a fade as long as the screen's transition, or a cut. */
const backgroundMs = ref(0);
watch(backgroundKey, () => {
  backgroundMs.value = kind.value === "cut"
    ? 0
    : Math.max(ms.value, 300);
}, { flush: "sync" });

// ------------------------------------------------------------ texts
const moving = computed(() => props.animate && !!props.motion);
const entrance = computed(() => moving.value
  ? props.motion!.text
  : "none");
const backgroundMotion = computed(() => moving.value
  ? props.motion!.background
  : "still");
/** What comes in: one after another with «cascade» (their order on the screen). */
const PARTS = ".page-eyebrow, .page-logo, .page-title, .page-reference, .page-body > *, .page-media, .projection-tag, .projection-lyric, .projection-footer";
/**
 * The screen that has just come on, while its texts come in. Only then: a
 * later click on the same slide draws its text again, and that must not
 * enter again (only what comes with the click moves).
 */
const entering = ref("");
let enterTimer: ReturnType<typeof setTimeout> | undefined;
function onEnter(el: Element) {
  clearTimeout(enterTimer);
  if (entrance.value === "none" || bare.value) {
    entering.value = "";
    return;
  }
  // After the transition has begun: the texts follow the screen.
  const delay = Math.min(ms.value * 0.4, 240);
  (el as HTMLElement).style.setProperty("--enter-delay", `${Math.round(delay)}ms`);
  let n = 0;
  for (const part of (el as HTMLElement).querySelectorAll<HTMLElement>(PARTS))
    part.style.setProperty("--enter-i", String(Math.min(n++, 7)));
  entering.value = shownKey.value;
  enterTimer = setTimeout(() => (entering.value = ""), delay + 700 + 7 * 110);
}
onBeforeUnmount(() => clearTimeout(enterTimer));
</script>

<template>
  <div
    class="live-screen"
    :class="[
      { 'live-screen--still': !animate },
      `live-screen--text-${entrance}`,
      `live-screen--bg-${backgroundMotion}`,
    ]"
    :style="{ '--t-dur': `${ms}ms`, '--bg-dur': `${backgroundMs}ms` }"
  >
    <Transition name="bg" :duration="backgroundMs">
      <div
        :key="backgroundKey"
        class="live-screen__bg"
        :class="{ 'live-screen__bg--none': bare }"
        :style="backgroundVars"
        aria-hidden="true"
      >
        <div v-if="!bare" class="projection-bg" />
      </div>
    </Transition>
    <Transition :name="`t-${kind}`" :duration="ms" @enter="onEnter">
      <div
        :key="shownKey"
        class="live-screen__layer"
        :class="{ 'live-screen__layer--entering': entering === shownKey }"
      >
        <CultoScreen :screen="screen" :black="black" />
      </div>
    </Transition>
    <Transition name="cmsg">
      <CultoScreenMessage
        v-if="message && !black"
        :key="message.key"
        :message="message.message"
        :started-at="message.startedAt"
        :theme-font="message.themeFont"
      />
    </Transition>
    <Transition name="cmsg">
      <div v-if="qr && !black" class="live-qr-layer" data-live-qr>
        <div class="live-qr">
          <div class="live-qr__code" v-html="qr.svg" />
          <div class="live-qr__text">
            <strong>Sigue el culto en tu teléfono</strong>
            <span>{{ qr.url }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
/* Both screens in the same cell while the change lasts. */
.live-screen {
  position: relative;
  display: grid;
  overflow: hidden;
  background: #000;
  /* Its layers (background, screens, message) stack among themselves. */
  isolation: isolate;
}
.live-screen__layer {
  grid-area: 1 / 1;
  min-width: 0;
  /* Over the background layer. */
  position: relative;
  z-index: 1;
}
/* The background, on its own under the screens: theirs is not drawn. */
.live-screen__bg {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #000;
}
.live-screen__bg .projection-bg {
  will-change: transform;
}
.live-screen__layer .projection-bg {
  display: none;
}
.live-screen__layer .projection-frame {
  background: transparent;
}
.bg-enter-active,
.bg-leave-active {
  transition: opacity var(--bg-dur) ease;
}
.bg-enter-active {
  z-index: 0;
}
.bg-enter-from,
.bg-leave-to {
  opacity: 0;
}
/* The leaving one under the entering one, still seen while it fades in. */
.bg-leave-active {
  z-index: -1;
  opacity: 1;
}
/* Its slow movement: so slow that it is felt more than seen. */
.live-screen--bg-zoom .live-screen__bg .projection-bg {
  animation: bg-zoom 40s ease-in-out infinite alternate;
}
.live-screen--bg-drift .live-screen__bg .projection-bg {
  inset: 0 -6%;
  animation: bg-drift 50s ease-in-out infinite alternate;
}
@keyframes bg-zoom {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(1.12);
  }
}
@keyframes bg-drift {
  from {
    transform: translateX(-4%) scale(1.04);
  }
  to {
    transform: translateX(4%) scale(1.04);
  }
}

/* The texts of the screen that has just come on (live-screen__layer--entering). */
.live-screen__layer--entering
  :is(
    .page-eyebrow,
    .page-logo,
    .page-title,
    .page-reference,
    .page-body > *,
    .page-media,
    .projection-tag,
    .projection-lyric,
    .projection-footer
  ) {
  animation-duration: 650ms;
  animation-timing-function: cubic-bezier(0.2, 0.7, 0.2, 1);
  animation-fill-mode: both;
  animation-delay: var(--enter-delay, 0ms);
}
.live-screen--text-fade
  .live-screen__layer--entering
  :is(
    .page-eyebrow,
    .page-logo,
    .page-title,
    .page-reference,
    .page-body > *,
    .page-media,
    .projection-tag,
    .projection-lyric,
    .projection-footer
  ) {
  animation-name: text-fade;
}
.live-screen--text-rise
  .live-screen__layer--entering
  :is(
    .page-eyebrow,
    .page-logo,
    .page-title,
    .page-reference,
    .page-body > *,
    .page-media,
    .projection-tag,
    .projection-lyric,
    .projection-footer
  ) {
  animation-name: text-rise;
}
.live-screen--text-clarify
  .live-screen__layer--entering
  :is(
    .page-eyebrow,
    .page-logo,
    .page-title,
    .page-reference,
    .page-body > *,
    .page-media,
    .projection-tag,
    .projection-lyric,
    .projection-footer
  ) {
  animation-name: text-clarify;
  animation-duration: 800ms;
}
.live-screen--text-cascade
  .live-screen__layer--entering
  :is(
    .page-eyebrow,
    .page-logo,
    .page-title,
    .page-reference,
    .page-body > *,
    .page-media,
    .projection-tag,
    .projection-lyric,
    .projection-footer
  ) {
  animation-name: text-rise;
  animation-delay: calc(var(--enter-delay, 0ms) + var(--enter-i, 0) * 110ms);
}
@keyframes text-fade {
  from {
    opacity: 0;
  }
}
@keyframes text-rise {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
}
@keyframes text-clarify {
  from {
    opacity: 0;
    filter: blur(14px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .live-screen__layer--entering * {
    animation: none !important;
  }
  .live-screen__bg .projection-bg {
    animation: none !important;
  }
}
/* The room's QR: a white card in the bottom right corner, sized to the
   screen (container units), large enough to scan from the pews. */
.live-qr-layer {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  container-type: size;
}
.live-qr {
  position: absolute;
  right: 3cqw;
  bottom: 4cqw;
  display: flex;
  align-items: center;
  gap: 1.6cqw;
  padding: 1.2cqw 2cqw 1.2cqw 1.2cqw;
  border-radius: 1.6cqw;
  background: #fff;
  color: #17142b;
  box-shadow: 0 1cqw 3cqw rgb(0 0 0 / 0.35);
  font-family: var(--font-sans);
}
.live-qr__code {
  width: 15cqw;
  aspect-ratio: 1;
}
.live-qr__code svg {
  width: 100%;
  height: 100%;
  display: block;
}
.live-qr__text {
  display: flex;
  flex-direction: column;
  gap: 0.5cqw;
  max-width: 24cqw;
}
.live-qr__text strong {
  font-size: 2.1cqw;
  line-height: 1.15;
}
.live-qr__text span {
  font-size: 1.3cqw;
  color: #4b36c4;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.t-fade-enter-active,
.t-fade-leave-active,
.t-rise-enter-active,
.t-rise-leave-active,
.t-zoom-enter-active,
.t-zoom-leave-active {
  transition:
    opacity var(--t-dur) ease,
    transform var(--t-dur) cubic-bezier(0.2, 0.7, 0.2, 1);
}
.t-slide-enter-active,
.t-slide-leave-active {
  transition:
    transform var(--t-dur) cubic-bezier(0.3, 0.7, 0.2, 1),
    opacity var(--t-dur) ease;
}
.t-fade-enter-from,
.t-fade-leave-to,
.t-rise-leave-to,
.t-zoom-leave-to {
  opacity: 0;
}
.t-slide-enter-from {
  transform: translateX(100%);
}
.t-slide-leave-to {
  transform: translateX(-35%);
  opacity: 0;
}
.t-rise-enter-from {
  transform: translateY(6%);
  opacity: 0;
}
.t-zoom-enter-from {
  transform: scale(1.06);
  opacity: 0;
}
/* The one entering goes over the one leaving. */
.t-fade-enter-active,
.t-slide-enter-active,
.t-rise-enter-active,
.t-zoom-enter-active {
  z-index: 2;
}
</style>
