<script setup lang="ts">
import type { Screen } from "~/utils/culto/screens";

import { mediaUrl } from "~/utils/culto/media";
import { readPainter } from "~/utils/culto/read-words";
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
  // A figure that stands out; a statement in the brand's letter.
  fact: [80, 300],
  statement: [48, 120],
  section: [56, 170],
};

const frameRef = shallowRef<HTMLElement | null>(null);
const stageRef = shallowRef<HTMLElement | null>(null);
const k = ref(0.25);

const html = computed(() => renderPage(props.screen));

const paintRead = readPainter();
onMounted(() => watch([
  () => props.screen.read ?? 0,
  html,
  () => props.black,
], ([count]) => paintRead(stageRef.value?.querySelector(".page-body"), count), { flush: "post", immediate: true }));
onBeforeUnmount(() => paintRead(null, 0));

function fitTitle() {
  const range = (props.screen.layout === "title" && props.screen.variant && TITLE_PX[props.screen.variant]) || TITLE_PX[props.screen.layout];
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
// Its own prefix (useId), or two copies on the same page (the strip and the
// slide editor) numbered theirs the same.
const uid = useId().replace(/\W/g, "");
let copies = 0;
function ownDiagramIds() {
  for (const svg of stageRef.value?.querySelectorAll<SVGSVGElement>(".md-diagram > svg[id]") ?? []) {
    if (svg.dataset.own)
      continue;
    const id = svg.id;
    const own = `${id}-${uid}c${++copies}`;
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
  font-family: var(--proj-font, var(--font-sans));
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
/* A Markdown slide's own look (`layout: section`, `fact`, `statement`,
   `agenda`). A section: a divider, on the left under a stroke of the
   accent. A fact: a figure in the accent, very large. A statement: one
   sentence in the brand's letter. An agenda: the times in a column. */
.page--v-section .page-main {
  align-items: flex-start;
  text-align: start;
}
.page--v-section .page-title::before {
  content: "";
  display: block;
  width: 180px;
  height: 14px;
  margin-bottom: 44px;
  border-radius: 7px;
  background: var(--proj-accent, #f29a5c);
}
.page--v-fact .page-title {
  font-size: 260px;
  line-height: 1;
  color: var(--proj-accent, #f29a5c);
  font-variant-numeric: tabular-nums;
}
.page--v-fact .page-reference {
  margin-top: 24px;
  font-size: 58px;
  opacity: 0.92;
}
.page--v-statement .page-title {
  max-width: 1560px;
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 110px;
  line-height: 1.2;
}
.page--v-agenda .page-body ul.md-list,
.page--v-agenda .page-body ol.md-list {
  list-style: none;
  padding-inline-start: 0;
}
.page--v-agenda .page-body li {
  display: flex;
  align-items: baseline;
  gap: 0.6em;
  padding-block: 0.12em;
  border-bottom: 2px solid color-mix(in srgb, currentColor 16%, transparent);
}
.page--v-agenda .page-body li::marker {
  content: none;
}
.page--v-agenda .ag-time {
  flex: none;
  min-width: 3.4em;
  color: var(--proj-accent, #f29a5c);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.page--quote .page-title {
  font-family: var(--font-brand);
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
/* The title of a text page (a Markdown slide's `heading:`): at the top on
   the left, whatever the text's alignment; or together with the text, the
   two in the middle (the body no longer takes the rest of the height). */
.page--heading-top .page-title,
.page--heading-top .page-eyebrow {
  align-self: flex-start;
  text-align: start;
}
.page--text.page--heading-middle .page-main {
  justify-content: center;
  padding-top: 0;
}
.page--text.page--heading-middle .page-body {
  flex: 0 1 auto;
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
/* ==resaltado==: a marker's stroke behind the words, in the theme's
   accent; drawn from left to right when it comes with a click. */
.page-body mark.md-mark {
  color: inherit;
  background: linear-gradient(
      transparent 58%,
      color-mix(in srgb, var(--proj-accent, #f29a5c) 60%, transparent) 58%,
      color-mix(in srgb, var(--proj-accent, #f29a5c) 60%, transparent) 92%,
      transparent 92%
    )
    no-repeat;
  background-size: 100% 100%;
  padding-inline: 0.08em;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.page-body [data-reveal] mark.md-mark {
  animation: page-mark-sweep 0.9s 0.35s cubic-bezier(0.3, 0.7, 0.2, 1) both;
}
.live-screen--still .page-body [data-reveal] mark.md-mark {
  animation: none;
}
@keyframes page-mark-sweep {
  from {
    background-size: 0 100%;
  }
}
/* [palabra]{.dorado}: the projection's five colours (line-style.ts). */
.page-body .md-c-light {
  color: #fbf7f0;
}
.page-body .md-c-accent {
  color: var(--proj-accent, #f29a5c);
}
.page-body .md-c-gold {
  color: #e8c46a;
}
.page-body .md-c-soft {
  color: #c9bba6;
}
.page-body .md-c-sky {
  color: #9cc8f0;
}
.page-body del {
  opacity: 0.7;
}
.page-body :where(blockquote) {
  margin-inline: 0;
  margin-bottom: 0.42em;
  padding-inline-start: 0.6em;
  border-inline-start: 0.12em solid var(--proj-accent, currentColor);
  font-family: var(--font-brand);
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
/* Comes with this click: only it moves (the slide's `animate:`; rising
   unless it says another). Still for whoever asks for less motion. */
.page-body [data-reveal] {
  animation: page-reveal-rise 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.page--reveal-fade .page-body [data-reveal] {
  animation-name: page-reveal-fade;
}
.page--reveal-clarify .page-body [data-reveal] {
  animation-name: page-reveal-clarify;
  animation-duration: 0.9s;
}
.page--reveal-wipe .page-body [data-reveal] {
  animation-name: page-reveal-wipe;
  animation-duration: 0.8s;
}
.page--reveal-pop .page-body [data-reveal] {
  animation-name: page-reveal-pop;
  animation-duration: 0.55s;
}
.page--reveal-none .page-body [data-reveal],
.live-screen--still .page-body [data-reveal] {
  animation: none;
}
@keyframes page-reveal-rise {
  from {
    opacity: 0;
    transform: translateY(0.45em);
  }
}
@keyframes page-reveal-fade {
  from {
    opacity: 0;
  }
}
@keyframes page-reveal-clarify {
  from {
    opacity: 0;
    filter: blur(0.25em);
  }
}
@keyframes page-reveal-wipe {
  from {
    clip-path: inset(0 100% 0 0);
  }
}
@keyframes page-reveal-pop {
  0% {
    opacity: 0;
    transform: scale(0.92);
  }
  70% {
    transform: scale(1.02);
  }
}
@media (prefers-reduced-motion: reduce) {
  .page-body [data-reveal] {
    animation: page-reveal-fade 0.3s ease both;
  }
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
/* Announcements made from a template (app/utils/culto/notices.ts): pieces
   of a text page, drawn here over the church's letter and accent. Sizes in
   em of the body's letter, so «Tamaño de letra» scales them too. */
/* The accent as a background under white text: darkened, since a church's
   accent may be white (the default) or light. */
.page--nt {
  --nt-accent-ink: color-mix(in oklab, var(--proj-accent, #715de3) 45%, #17142b);
}
.nt-ico {
  width: 1em;
  height: 1em;
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* An event: the screen is its own, so larger than a text page; a calendar
   leaf beside its kind, time and place. */
.page--nt-event .page-title {
  font-size: 104px;
  line-height: 1.1;
}
.page--nt-event .page-body {
  font-size: calc(var(--page-body, 62px) * 1.3);
}
.page--nt-event .page-body .nt-event {
  gap: 1.1em;
}
.page-body .nt-event {
  display: flex;
  align-items: center;
  gap: 0.9em;
  margin-bottom: 0.5em;
}
.page-body .nt-cal {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  min-width: 3.6em;
  overflow: hidden;
  border-radius: 0.35em;
  background: #fff;
  color: #17142b;
  box-shadow: 0 0.25em 0.8em rgb(0 0 0 / 0.35);
  text-shadow: none;
  line-height: 1;
}
.page-body .nt-cal-month {
  align-self: stretch;
  padding: 0.22em 0.4em 0.18em;
  background: var(--nt-accent-ink);
  color: #fff;
  font-size: 0.62em;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-align: center;
  text-transform: uppercase;
}
.page-body .nt-cal-day {
  padding: 0.12em 0.3em 0;
  font-size: 2.1em;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.page-body .nt-cal--range .nt-cal-day {
  font-size: 1.5em;
  padding-top: 0.25em;
}
.page-body .nt-cal-week {
  padding: 0.1em 0.4em 0.45em;
  font-size: 0.5em;
  font-weight: 600;
  opacity: 0.7;
}
/* No day yet: the event's icon on the leaf, in the darkened accent (the
   accent itself may be white, like the leaf). */
.page-body .nt-cal--icon {
  justify-content: center;
  min-height: 3.6em;
  color: var(--nt-accent-ink);
}
.page-body .nt-cal--icon .nt-ico {
  width: 2em;
  height: 2em;
}
.page-body .nt-info {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.2em;
}
.page-body .nt-info > p {
  margin: 0;
}
.page-body .nt-kind,
.page-body .nt-line,
.page-body .nt-reason,
.page-body .nt-person {
  display: flex;
  align-items: center;
  gap: 0.4em;
}
.page-body .nt-kind {
  align-self: flex-start;
  margin-bottom: 0.15em !important;
  padding: 0.18em 0.6em 0.18em 0.45em;
  border-radius: 999px;
  background: var(--nt-accent-ink);
  color: #fff;
  font-size: 0.6em;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-shadow: none;
}
.page-body .nt-line .nt-ico {
  color: var(--proj-accent, currentColor);
}
.page-body .nt-detail {
  font-size: 0.8em;
  font-weight: 500;
}
/* Dark on white, or white on the accent: no outline inside. */
.page-body .nt-cal *,
.page-body .nt-kind,
.page-body .nt-kind * {
  text-shadow: none;
}
/* People to pray for: each reason with its names after it. */
.page-body .nt-group {
  margin-bottom: 0.45em;
}
.page-body .nt-reason {
  margin: 0 0 0.12em;
  color: var(--proj-accent, inherit);
  font-size: 0.72em;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.page-body .nt-group.cont .nt-reason::after {
  content: "(sigue)";
  opacity: 0.7;
  font-size: 0.8em;
  letter-spacing: 0;
  text-transform: none;
}
.page-body .nt-names {
  margin: 0;
}
.page-body .nt-name {
  white-space: nowrap;
}
.page-body .nt-name:not(:last-child)::after {
  content: " ·";
  opacity: 0.6;
}
/* Birthdays: the day, a cake (a heart for a wedding), the name. */
.page-body .nt-person {
  margin: 0 0 0.3em;
}
.page-body .nt-person .nt-ico {
  color: var(--proj-accent, currentColor);
}
.page-body .nt-pdate {
  flex-shrink: 0;
  min-width: 3.4em;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}
.page-body .nt-pname {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
