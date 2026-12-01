<script setup lang="ts">
import type { Screen } from "~/utils/culto/screens";

import { mediaUrl } from "~/utils/culto/media";
import { renderPage } from "~/utils/culto/screens";

// A designed screen (welcome, Lord's supper, a reading…) on the same fixed
// 1920×1080 stage as the hymn slides, scaled to its box. The markup comes
// from renderPage(), the same one used to measure while paginating. Title
// and quote layouts fit their title to the screen (largest that fits).
const props = withDefaults(defineProps<{
  screen: Extract<Screen, { type: "page" }>;
  black?: boolean;
  badge?: string;
}>(), {
  black: false,
  badge: "",
});

const STAGE_W = 1920;
const STAGE_H = 1080;
const TITLE_PX: Record<string, [number, number]> = {
  title: [56, 150],
  quote: [48, 120],
};

const frameRef = shallowRef<HTMLElement | null>(null);
const stageRef = shallowRef<HTMLElement | null>(null);
const k = ref(0.25);

const html = computed(() => renderPage(props.screen));

function fitTitle() {
  const range = TITLE_PX[props.screen.layout];
  const stage = stageRef.value;
  const title = stage?.querySelector<HTMLElement>(".page-title");
  const main = stage?.querySelector<HTMLElement>(".page-main");
  if (!range || !title || !main)
    return;
  const fits = (px: number) => {
    title.style.fontSize = `${px}px`;
    return main.scrollHeight <= main.clientHeight + 1 && title.scrollWidth <= title.clientWidth + 1;
  };
  let [lo, hi] = range;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid))
      lo = mid;
    else
      hi = mid;
  }
  const fitted = fits(hi)
    ? hi
    : lo;
  title.style.fontSize = `${Math.round(fitted * props.screen.scale)}px`;
}

// Images (logo, flyer) are referenced by id: their object URL is set here.
async function loadMedia() {
  const images = stageRef.value?.querySelectorAll<HTMLImageElement>("img[data-media]") ?? [];
  for (const img of images) {
    const url = await mediaUrl(img.dataset.media!);
    if (url)
      img.src = url;
  }
}

// Diagrams: the same SVG is on several screens at once (the stage, the
// strip, the projector); each copy gets ids of its own, or their arrows
// would point at another copy's.
let copies = 0;
function ownDiagramIds() {
  for (const svg of stageRef.value?.querySelectorAll<SVGSVGElement>(".md-diagram > svg[id]") ?? []) {
    if (svg.dataset.own)
      continue;
    const id = svg.id;
    const own = `${id}-c${++copies}`;
    svg.outerHTML = svg.outerHTML.replaceAll(id, own).replace(/^<svg/, "<svg data-own=\"1\"");
  }
}

function measureFrame() {
  const el = frameRef.value;
  if (el)
    k.value = el.clientWidth / STAGE_W;
}

useResizeObserver(frameRef, measureFrame);

watch(html, async () => {
  await nextTick();
  ownDiagramIds();
  fitTitle();
  loadMedia();
}, { flush: "post" });

onMounted(async () => {
  measureFrame();
  ownDiagramIds();
  fitTitle();
  loadMedia();
  if (document.fonts?.ready) {
    await document.fonts.ready;
    fitTitle();
  }
});
</script>

<template>
  <div ref="frameRef" class="projection-frame">
    <div
      ref="stageRef"
      class="projection-stage"
      :style="{ width: `${STAGE_W}px`, height: `${STAGE_H}px`, transform: `scale(${k})` }"
    >
      <template v-if="!black">
        <div class="projection-bg" aria-hidden="true" />
        <!-- eslint-disable-next-line vue/no-v-html -- built by renderPage from escaped text -->
        <div class="page-host" v-html="html" />
      </template>
    </div>
    <span v-if="badge" class="projection-badge">{{ badge }}</span>
  </div>
</template>

<style>
/* Shared by the measuring screen in use-culto-screens.ts: keep in sync
   through renderPage(), never with page-specific tweaks here. */
.page {
  position: absolute;
  inset: 0;
  padding: 90px 130px 60px;
  display: flex;
  flex-direction: column;
  color: var(--proj-fg, #fff);
  font-family: var(--proj-font, "Inter", sans-serif);
  text-shadow: var(--proj-shadow, var(--proj-outline));
}
/* The outline is in em: each text works it out with its own size (on .page
   alone it would be inherited as worked out there, a hairline on a title).
   Not inside code nor a diagram, which have their own box. */
:where(.page) :not(pre, pre *, .md-diagram, .md-diagram *) {
  text-shadow: var(--proj-shadow, var(--proj-outline));
}
.page-eyebrow {
  margin: 0;
  font-size: 34px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--proj-accent, inherit);
  opacity: 0.92;
}
.page-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 28px;
}
.page-title {
  margin: 0;
  font-weight: 800;
  line-height: 1.12;
  overflow-wrap: break-word;
}
.page-reference {
  margin: 0;
  font-size: 46px;
  font-weight: 600;
  opacity: 0.85;
}
.page--title .page-main {
  align-items: center;
  text-align: center;
}
/* The alignment chosen for a screen, over its layout's own. */
.page--align-start .page-main,
.page--align-start .page-eyebrow {
  align-items: flex-start;
  text-align: start;
}
.page--align-center .page-main,
.page--align-center .page-eyebrow {
  align-items: center;
  text-align: center;
}
.page--align-end .page-main,
.page--align-end .page-eyebrow {
  align-items: flex-end;
  text-align: end;
}
.page--title .page-title {
  font-size: 140px;
}
.page--quote .page-title {
  font-family: "Literata", Georgia, serif;
  font-weight: 600;
  font-size: 110px;
}
.page--text .page-main {
  justify-content: flex-start;
  padding-top: 24px;
  gap: 18px;
}
.page--text .page-title {
  font-size: 72px;
}
.page--text .page-reference {
  font-size: 40px;
}
.page-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  font-size: var(--page-body, 62px);
  font-weight: 600;
  line-height: 1.36;
}
/* Short text sits in the middle; auto margins drop to 0 when it fills the
   screen, so the measured overflow is the same either way. */
.page-body {
  display: flex;
  flex-direction: column;
}
.page-body > :first-child {
  margin-top: auto;
}
.page-body > :last-child {
  margin-bottom: auto;
}
.page-body p {
  margin: 0 0 0.42em;
}
.page-body sup {
  font-size: 0.55em;
  font-weight: 700;
  opacity: 0.75;
  margin-right: 0.2em;
  vertical-align: 0.6em;
}
/* Markdown slides (app/utils/culto/markdown.ts): each list item is a list
   of its own, so a long list can go on to the next screen. */
/* :where(), and only bottom margins: the body's first and last children
   keep their auto margins, which centre a short slide. */
.page-body :where(.md-list) {
  margin-bottom: 0.3em;
  padding-inline-start: 1.25em;
}
.page-body ul.md-list {
  list-style: disc;
}
.page-body ol.md-list {
  list-style: decimal;
}
.page-body li::marker {
  color: var(--proj-accent, currentColor);
}
.page-body li > p {
  margin: 0;
}
.page-body li ul,
.page-body li ol {
  margin: 0.15em 0 0;
  padding-inline-start: 1.1em;
  font-size: 0.85em;
}
.page-body :where(.md-h) {
  margin-bottom: 0.25em;
  font-weight: 800;
  line-height: 1.15;
  color: var(--proj-accent, inherit);
}
.page-body .md-h2 {
  font-size: 1.12em;
}
.page-body .md-h3 {
  font-size: 0.92em;
}
.page-body strong {
  font-weight: 800;
}
.page-body em {
  font-style: italic;
}
.page-body del {
  opacity: 0.7;
}
.page-body :where(blockquote) {
  margin-inline: 0;
  margin-bottom: 0.42em;
  padding-inline-start: 0.6em;
  border-inline-start: 0.12em solid var(--proj-accent, currentColor);
  font-family: "Literata", Georgia, serif;
}
.page-body code {
  font-family: ui-monospace, "SFMono-Regular", Menlo, monospace;
  font-size: 0.85em;
}
.page-body :where(pre) {
  margin-bottom: 0.42em;
  padding: 0.4em 0.6em;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.35);
  font-size: 0.6em;
  line-height: 1.3;
  white-space: pre-wrap;
  text-shadow: none;
}
.page-body :where(table) {
  margin-bottom: 0.42em;
  border-collapse: collapse;
  font-size: 0.8em;
}
.page-body th,
.page-body td {
  padding: 0.15em 0.6em;
  border-bottom: 2px solid color-mix(in srgb, currentColor 35%, transparent);
  text-align: start;
}
/* Two columns (two-cols, image-left/right): each fills from the top and
   is cut at its own height, as measured column by column. */
.page-body--cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  column-gap: 1.2em;
}
.page-body.page-body--cols > .md-col {
  margin: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
/* A diagram (```mermaid): a fixed height, like a picture, and the SVG fits
   inside it. */
.page-body :where(.md-diagram) {
  height: 520px;
  margin-bottom: 0.3em;
  text-shadow: none;
}
.page-body .md-diagram > svg {
  display: block;
  width: 100%;
  height: 100%;
}
.page-body :where(.md-diagram-error) {
  margin-bottom: 0.2em;
  font-size: 0.6em;
  color: #f87171;
}
/* Comes with a later click (<v-click>): in its place, not seen yet. */
.page-body [data-later] {
  visibility: hidden;
}
/* A fixed height: measured the same before the picture arrives. */
.page-body :where(.md-img) {
  display: block;
  width: auto;
  max-width: 100%;
  height: 480px;
  margin-inline: auto;
  margin-bottom: 0.3em;
  object-fit: contain;
  border-radius: 12px;
}
/* Image: a flyer or photo as large as the screen allows, under the title
   if there is one. Logo: the church's logo above its name. */
.page--image .page-main {
  align-items: center;
  text-align: center;
  gap: 24px;
}
.page-media {
  flex: 1;
  min-height: 0;
  max-width: 100%;
  object-fit: contain;
  border-radius: 12px;
}
.page--logo .page-main {
  align-items: center;
  text-align: center;
  gap: 40px;
}
.page-logo {
  max-width: 560px;
  max-height: 520px;
  object-fit: contain;
}
.page--logo .page-title {
  font-size: 96px;
}
.page-footer {
  display: flex;
  justify-content: space-between;
  gap: 40px;
  margin: 24px 0 0;
  font-size: 32px;
  font-weight: 600;
  opacity: 0.8;
}
</style>
