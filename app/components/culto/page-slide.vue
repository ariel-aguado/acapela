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
  /* Not what it is drawn in: a miniature inside a button would be centred. */
  text-align: start;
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
/* Made of parts (`steps`, `cards`, `timeline`, `stats`, `checklist`,
   `acrostic`): each item of the list, a list of its own (so it paginates),
   is a cell of a grid, with its title (.it-h) and its text (.it-t). How many
   columns, by how many items there are. «safe»: what does not fit goes over
   the bottom, where it is measured, never over the top. */
.page .pt {
  --cols: 1;
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  align-content: safe center;
  gap: 0.5em 0.6em;
}
.page .pt > :nth-child(n) {
  grid-column: 1 / -1;
  min-width: 0;
  margin: 0;
}
.page .pt > .md-list:nth-child(n) {
  position: relative;
  grid-column: auto;
  padding: 0;
  list-style: none;
}
.page .pt li::marker {
  content: none;
}
.pt .it,
.pt .it-h,
.pt .it-t {
  display: block;
  min-width: 0;
  overflow-wrap: break-word;
}
.pt .it-h {
  font-weight: 800;
  line-height: 1.15;
}
.pt .it-t {
  margin-top: 0.2em;
  font-size: 0.8em;
  font-weight: 500;
  line-height: 1.3;
}
/* Cards, and the two sides of a comparison: a calm panel under the text. */
.page .pt-cards > .md-list:nth-child(n),
.page--v-compare .page-body > .md-col {
  padding: 0.5em 0.6em;
  border-radius: 0.42em;
  background: var(--proj-panel, rgba(14, 12, 22, 0.42));
  box-shadow: inset 0 0 0 2px color-mix(in srgb, currentColor 14%, transparent);
}
.pt-cards .it-h {
  color: var(--proj-accent, inherit);
}
.pt-cards .it {
  font-size: 1.08em;
}
.page .pt-cards:has(> .md-list:nth-of-type(2)) {
  --cols: 2;
}
.page .pt-cards:has(> .md-list:nth-of-type(3)) {
  --cols: 3;
}
.page .pt-cards:has(> .md-list:nth-of-type(4)):not(:has(> .md-list:nth-of-type(5))) {
  --cols: 2;
}
/* Three across: narrower, smaller. */
.page .pt-cards:has(> .md-list:nth-of-type(3)):not(:has(> .md-list:nth-of-type(4))) .it,
.page .pt-cards:has(> .md-list:nth-of-type(5)) .it {
  font-size: 0.92em;
}
/* Steps: the number in a ring; from five on, in two columns. */
.page .pt-steps > .md-list {
  display: flex;
  align-items: flex-start;
  gap: 0.5em;
}
.page .pt-steps > .md-list::before {
  content: "";
  display: grid;
  flex: none;
  place-items: center;
  width: 1.55em;
  height: 1.55em;
  border-radius: 50%;
  background: var(--proj-panel, rgba(14, 12, 22, 0.42));
  box-shadow: inset 0 0 0 0.08em var(--proj-accent, #f29a5c);
  color: var(--proj-accent, #f29a5c);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.page .pt-steps > ol.md-list::before {
  content: "1";
}
.page .pt-steps > ol.md-list[start]::before {
  content: attr(start);
}
.page .pt-steps li {
  flex: 1;
  min-width: 0;
  padding-top: 0.18em;
}
.page .pt-steps:has(> .md-list:nth-of-type(5)) {
  --cols: 2;
}
.page .pt-steps:not(:has(> .md-list:nth-of-type(4))) {
  row-gap: 0.75em;
  font-size: calc(var(--page-body, 62px) * 1.12);
}
.page .pt-steps:has(> .md-list:nth-of-type(5)) .it {
  font-size: 0.9em;
}
/* Figures: each number in the accent, its meaning under it. */
.page .pt-stats {
  text-align: center;
}
.pt-stats .it-h,
.pt-stats .it--one {
  color: var(--proj-accent, #f29a5c);
  font-size: 1.9em;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.05;
}
.page .pt-stats:has(> .md-list:nth-of-type(2)) {
  --cols: 2;
}
.page .pt-stats:has(> .md-list:nth-of-type(3)) {
  --cols: 3;
}
.page .pt-stats:has(> .md-list:nth-of-type(4)):not(:has(> .md-list:nth-of-type(5))) {
  --cols: 2;
}
/* A timeline: from left to right up to five moments; more, downwards. */
.page .pt-timeline > .md-list:nth-child(n) {
  padding-top: 0.95em;
}
.page .pt-timeline > .md-list::before {
  content: "";
  position: absolute;
  inset: 0.24em -0.6em auto 0;
  height: 0.07em;
  background: color-mix(in srgb, currentColor 40%, transparent);
}
.page .pt-timeline > .md-list:last-of-type::before {
  right: 0;
}
.page .pt-timeline > .md-list::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  width: 0.55em;
  height: 0.55em;
  border-radius: 50%;
  background: var(--proj-accent, #f29a5c);
}
.pt-timeline .it-h {
  color: var(--proj-accent, inherit);
}
.page .pt-timeline:has(> .md-list:nth-of-type(4)) .it {
  font-size: 0.88em;
}
.page .pt-timeline:has(> .md-list:nth-of-type(5)) .it {
  font-size: 0.76em;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) .it {
  font-size: 0.94em;
}
.page .pt-timeline:has(> .md-list:nth-of-type(2)) {
  --cols: 2;
}
.page .pt-timeline:has(> .md-list:nth-of-type(3)) {
  --cols: 3;
}
.page .pt-timeline:has(> .md-list:nth-of-type(4)) {
  --cols: 4;
}
.page .pt-timeline:has(> .md-list:nth-of-type(5)) {
  --cols: 5;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) {
  --cols: 1;
  row-gap: 0;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) > .md-list:nth-child(n) {
  padding: 0 0 0.35em 1.1em;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) > .md-list::before {
  inset: 0.5em auto -0.5em 0.24em;
  width: 0.07em;
  height: auto;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) > .md-list:last-of-type::before {
  display: none;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) > .md-list::after {
  top: 0.24em;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) .it:not(.it--one),
.pt-acrostic .it:not(.it--one) {
  display: flex;
  align-items: baseline;
  gap: 0.6em;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) .it-h {
  flex: 0 0 6em;
}
.page .pt-timeline:is(.md-col, :has(> .md-list:nth-of-type(6))) .it-t {
  flex: 1;
  margin: 0;
}
/* A checklist: a tick in the accent for each thing; from six on, in two columns. */
.page .pt-checklist > .md-list:nth-child(n) {
  padding-inline-start: 1.4em;
}
.page .pt-checklist > .md-list::before {
  content: "";
  position: absolute;
  top: 0.14em;
  left: 0;
  width: 1em;
  height: 1em;
  background: var(--proj-accent, #f29a5c);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='2' y='2' width='20' height='20' rx='6'/%3E%3Cpath d='m7 12.5 3.4 3.4L17 9'/%3E%3C/svg%3E")
    center / contain no-repeat;
}
.page .pt-checklist:has(> .md-list:nth-of-type(6)) {
  --cols: 2;
}
/* An acrostic: the first letter of each word, large, one under the other. */
.page .pt-acrostic {
  row-gap: 0.12em;
}
.pt-acrostic .it-h {
  flex: 0 0 7.6em;
}
.pt-acrostic .it-t {
  flex: 1;
  margin: 0;
}
.pt-acrostic .it-h::first-letter,
.pt-acrostic .it--one::first-letter {
  color: var(--proj-accent, #f29a5c);
  font-size: 1.65em;
  font-weight: 800;
}
/* Beside a picture or in a column (`parts:`): one under the other, smaller. */
.page .page-body--cols > .md-col.pt.pt {
  --cols: 1 !important;
  display: grid;
  gap: 0.36em;
  font-size: inherit;
}
.page .page-body--cols > .md-col.pt > .md-list {
  font-size: 0.84em;
}
/* In panels, both sides start at the same height. */
.page--v-compare .page-body--cols > .md-col.pt.pt {
  align-content: start;
}
.page--v-compare .page-body--cols:has(> .pt) > .md-col {
  justify-content: flex-start;
}
.page .page-body--cols > .md-col.pt-stats:has(> .md-list:nth-of-type(4)) {
  --cols: 2 !important;
}
.page .page-body--cols > .md-col.pt-timeline .it:not(.it--one) {
  display: block;
}
.page .page-body--cols > .md-col.pt-timeline .it-t {
  margin-top: 0.1em;
}
.page .page-body--cols > .md-col.pt-acrostic .it-h {
  flex-basis: 6em;
}
/* A comparison: each side in its panel (.page-body--cols), a little smaller. */
.page--v-compare .page-body--cols {
  column-gap: 0.6em;
  font-size: calc(var(--page-body, 62px) * 0.88);
}
.page--v-compare .page-body > .md-col:last-child {
  box-shadow: inset 0 0 0 4px var(--proj-accent, #f29a5c);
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
  width: 100%;
  margin-bottom: 0.42em;
  border-collapse: collapse;
  font-size: 0.76em;
}
.page-body th,
.page-body td {
  padding: 0.36em 0.6em;
  border-bottom: 2px solid color-mix(in srgb, currentColor 22%, transparent);
  text-align: start;
}
.page-body th {
  border-bottom-width: 4px;
  color: var(--proj-accent, inherit);
  font-size: 0.82em;
  font-weight: 800;
}
.page-body tr:last-child td {
  border-bottom: 0;
}
.page-body td:first-child {
  font-weight: 800;
}
/* Two columns (two-cols, compare, image-left/right): as tall as the longer
   one, in the middle of the screen, up to its whole height; each is cut at
   its own, as measured column by column. */
.page-body--cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: fit-content(100%);
  align-content: center;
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
/* Beside a text, a picture of the gallery fills its side (they are all
   landscapes; which part is kept, below); a photo or a flyer of one's own
   stays whole. */
.page-body .md-col > p:only-child:has(> .md-img[src^="/img/culto/"]) {
  flex: 0 1 620px;
  min-height: 0;
  margin: 0;
}
/* Its text, at the middle of the picture. */
.page-body--cols:has(> .md-col > p:only-child > .md-img) > .md-col {
  justify-content: safe center;
}
.page-body .md-col > p:only-child > .md-img[src^="/img/culto/"] {
  width: 100%;
  height: 100%;
  margin-bottom: 0;
  object-fit: cover;
  border-radius: 28px;
}
/* What it shows is at one side (backgrounds.ts, `focus`): that side stays. */
.page-body .md-col > p:only-child > .md-img.md-img--left {
  object-position: left;
}
.page-body .md-col > p:only-child > .md-img.md-img--right {
  object-position: right;
}
.page-body .md-col > p:only-child > .md-img.md-img--all {
  object-fit: contain;
}
/* ------------------------------------------------------------ dress
   The ornaments of a Markdown slide (plates.ts): around what is written, so
   they grow with it. None takes room: what fits on a slide is the same with
   them and without. --orn: the family's metal; --plate: what goes under. */
.page--dress {
  --orn: #e0b46c;
  --plate: rgba(20, 12, 7, 0.62);
}
.dress-gloria {
  --orn: #e3bb74;
  --plate: rgba(7, 10, 28, 0.62);
}
.dress-noche {
  --orn: #a9c8f2;
  --plate: rgba(6, 11, 28, 0.6);
}
.dress-alba {
  --orn: #f5b27c;
  --plate: rgba(24, 11, 34, 0.58);
}
.dress-trigal {
  --orn: #f0c668;
  --plate: rgba(23, 12, 3, 0.6);
}
.dress-campo {
  --orn: #d9c56e;
  --plate: rgba(8, 18, 12, 0.6);
}
.dress-fiesta {
  --orn: #ffc861;
  --plate: rgba(26, 10, 46, 0.6);
}
.dress-cena {
  --orn: #e6b48a;
  --plate: rgba(23, 7, 12, 0.6);
}
.dress-papel {
  --orn: #a07a42;
  --plate: rgba(255, 252, 244, 0.82);
}
.dress-cielo {
  --orn: #5c86b4;
  --plate: rgba(255, 255, 255, 0.84);
}
.dress-jardin {
  --orn: #7a9156;
  --plate: rgba(255, 255, 250, 0.84);
}
.dress-acuarela {
  --orn: #a8688a;
  --plate: rgba(255, 253, 254, 0.84);
}
/* The title's band, from the screen's edge, as tall as the title is. */
.page--dress:is(.page--text, .page--image, .page--v-section) .page-title {
  position: relative;
  isolation: isolate;
}
.page--dress:is(.page--text, .page--image, .page--v-section) .page-title::after {
  content: "";
  position: absolute;
  z-index: -1;
  inset: -16px 0 -14px -130px;
  background:
    linear-gradient(var(--orn), var(--orn)) left / 18px 100% no-repeat,
    linear-gradient(90deg, var(--orn) 55%, transparent) top / 100% 3px no-repeat,
    linear-gradient(90deg, var(--orn) 55%, transparent) bottom / 100% 3px no-repeat,
    linear-gradient(90deg, var(--plate) 60%, transparent);
}
.page--dress.page--v-section .page-title {
  align-self: stretch;
}
.page--dress.page--v-section .page-title::after {
  inset-block: 24px -40px;
}
.page--dress.page--v-section .page-title::before {
  width: 220px;
  height: 22px;
  border-radius: 0;
  background:
    conic-gradient(from 45deg at 50% 50%, var(--orn) 0 100%) center / 20px 20px no-repeat,
    linear-gradient(var(--orn), var(--orn)) left center / 90px 4px no-repeat,
    linear-gradient(var(--orn), var(--orn)) right center / 90px 4px no-repeat;
}
/* In the middle or at the end: a plaque of the title's own width. */
.page--dress:is(.page--image, .page--align-center, .page--align-end, .page--heading-middle):not(.page--heading-top)
  .page-title::after {
  inset-inline: -48px;
  background:
    linear-gradient(90deg, transparent, var(--orn) 14% 86%, transparent) top / 100% 3px no-repeat,
    linear-gradient(90deg, transparent, var(--orn) 14% 86%, transparent) bottom / 100% 3px no-repeat,
    linear-gradient(90deg, transparent, var(--plate) 14% 86%, transparent);
}
/* A list's box: grows with the list. Only where it is shown (.page-host):
   while measuring, the body is as tall as it can be. */
.page-host .dress-k-lista .page-body {
  position: relative;
  isolation: isolate;
  flex: 0 1 auto;
  overflow: visible;
  margin-block: auto;
}
.page-host .dress-k-lista .page-body::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: -30px -40px;
  border: 3px solid var(--orn);
  border-radius: 10px;
  outline: 1.5px solid color-mix(in srgb, var(--orn) 60%, transparent);
  outline-offset: -14px;
  background: var(--plate);
}
.page-host .dress-k-lista .page-title {
  z-index: 1;
}
/* Cards, and the two sides of a comparison: with the family's edge. */
.page--dress .pt-cards > .md-list:nth-child(n),
.page--dress.page--v-compare .page-body > .md-col {
  background: var(--plate);
  box-shadow:
    inset 0 0.12em 0 var(--orn),
    inset 0 0 0 2px color-mix(in srgb, var(--orn) 60%, transparent);
}
.page--dress.page--v-compare .page-body > .md-col:last-child {
  box-shadow:
    inset 0 0.12em 0 var(--orn),
    inset 0 0 0 4px var(--orn);
}
/* Each figure in its plaque. */
.page-host .page--dress .pt-stats {
  overflow: visible;
}
.page-host .page--dress .pt-stats > .md-list {
  isolation: isolate;
}
.page-host .page--dress .pt-stats > .md-list::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: -0.2em 0;
  border: 3px solid var(--orn);
  border-radius: 10px;
  background: var(--plate);
}
.page-host .page--dress .md-col.pt-stats > .md-list::before {
  inset-block: -0.12em;
}
/* A table in its box. */
.page--dress .page-body table {
  background: var(--plate);
  outline: 3px solid var(--orn);
  outline-offset: -3px;
}
.page--dress .page-body thead {
  background: color-mix(in srgb, var(--orn) 24%, transparent);
}
/* A picture's frame: the moulding and its mat, at its own size. */
.page--dress .page-body .md-img,
.page--dress .page-media {
  padding: 20px;
  border: 10px solid var(--orn);
  border-radius: 4px;
  background: var(--plate);
  box-shadow:
    0 24px 60px rgba(0, 0, 0, 0.45),
    inset 0 0 0 3px color-mix(in srgb, var(--orn) 70%, transparent);
}
.page--dress .page-body .md-col > p:only-child > .md-img[src^="/img/culto/"] {
  border-radius: 4px;
}
/* Clear of the title's band when it takes the whole height. */
.page--dress .page-body .md-col > p:only-child:has(> .md-img) {
  padding-top: 22px;
}
/* What is framed keeps off the frame: a long verse, a little smaller. */
.page--dress.dress-k-frase .page-main {
  padding: 40px 30px 20px;
}
/* A mind map in the family's colours (its own come inside the SVG). */
.page--dress .md-diagram [class*="section-edge"] {
  stroke: var(--orn) !important;
}
.page--dress .md-diagram .mindmap-node :is(circle, rect, path) {
  stroke: var(--orn) !important;
  stroke-width: 2px !important;
}
/* A verse between its marks. */
.page--dress.page--quote::before,
.page--dress.page--quote::after {
  position: absolute;
  font:
    700 480px / 1 Georgia,
    "Times New Roman",
    serif;
  color: var(--orn);
  opacity: 0.22;
  text-shadow: none;
}
.page--dress.page--quote::before {
  content: "“";
  top: 60px;
  left: 90px;
}
.page--dress.page--quote::after {
  content: "”";
  right: 90px;
  bottom: -230px;
}
/* Image: a flyer or photo as large as the screen allows, under the title
   if there is one. Logo: the church's logo above its name. */
.page--image .page-main {
  align-items: center;
  text-align: center;
  gap: 24px;
}
.page--image .page-title {
  font-size: 64px;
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
