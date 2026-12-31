<script lang="ts" setup>
import type { Screen } from "~/utils/culto/screens";
import type { BackgroundMotion, Look, ScreenMotion, TextEntrance } from "~~/lib/culto";

import {
  BACKGROUND_MOTION_HINTS,
  BACKGROUND_MOTION_LABELS,
  TEXT_ENTRANCE_HINTS,
  TEXT_ENTRANCE_LABELS,
} from "~~/lib/culto";

// The movement of every screen (the church's theme): how its texts come in
// and what its background does. Chosen by seeing it (NN/g: recognition over
// recall), as the transitions: each option is a thumbnail that plays on
// hover or focus, and «Probar» plays both on two screens with the church's
// own background, one giving way to the other. Few options, all calm: a
// congregation reads them, and motion that calls attention to itself
// distracts from what is said.
const props = defineProps<{
  /** The church's look: the preview's background and letters. */
  look: Look;
}>();
const model = defineModel<ScreenMotion>({ required: true });

const TEXTS = Object.keys(TEXT_ENTRANCE_LABELS) as TextEntrance[];
const BACKGROUNDS = Object.keys(BACKGROUND_MOTION_LABELS) as BackgroundMotion[];

function setText(text: TextEntrance) {
  model.value = { ...model.value, text };
  play();
}
function setBackground(background: BackgroundMotion) {
  model.value = { ...model.value, background };
  play();
}

// «Probar»: two screens with the same background, one after the other: the
// background stays, only the texts come in.
const SAMPLES = computed<Screen[]>(() => [
  {
    type: "page",
    layout: "title",
    eyebrow: "Bienvenidos",
    title: "Nos alegra verte hoy",
    reference: "Salmo 122:1",
    html: "",
    footer: "",
    counter: "",
    scale: 1,
    look: props.look,
  },
  {
    type: "page",
    layout: "text",
    eyebrow: "Anuncios",
    title: "Esta semana",
    reference: "",
    html: "<p>Miércoles 19:30 · Estudio bíblico</p><p>Sábado 10:00 · Ensayo del coro</p>",
    footer: "",
    counter: "",
    scale: 1,
    look: props.look,
  },
]);
const sample = ref(0);
function play() {
  sample.value = 1 - sample.value;
}
</script>

<template>
  <div class="mt-1 flex flex-col gap-4" data-motion-picker>
    <div class="flex flex-col gap-2">
      <p class="text-xs font-bold uppercase tracking-wider text-muted">
        Entrada de los textos
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2" role="radiogroup" aria-label="Entrada de los textos">
        <button
          v-for="k in TEXTS"
          :key="k"
          type="button"
          role="radio"
          class="mp-tile"
          :aria-checked="model.text === k"
          :title="TEXT_ENTRANCE_HINTS[k]"
          :data-motion-text="k"
          @click="setText(k)"
        >
          <span class="mp-mini" aria-hidden="true">
            <span class="mp-lines" :class="`mp-text--${k}`">
              <span class="mp-line mp-line--eyebrow" />
              <span class="mp-line mp-line--title" />
              <span class="mp-line" />
            </span>
          </span>
          <span class="mp-name">{{ TEXT_ENTRANCE_LABELS[k] }}</span>
        </button>
      </div>
      <p class="text-xs text-muted">
        {{ TEXT_ENTRANCE_HINTS[model.text] }}
      </p>
    </div>

    <div class="flex flex-col gap-2">
      <p class="text-xs font-bold uppercase tracking-wider text-muted">
        Fondo
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2" role="radiogroup" aria-label="Movimiento del fondo">
        <button
          v-for="k in BACKGROUNDS"
          :key="k"
          type="button"
          role="radio"
          class="mp-tile"
          :aria-checked="model.background === k"
          :title="BACKGROUND_MOTION_HINTS[k]"
          :data-motion-background="k"
          @click="setBackground(k)"
        >
          <span class="mp-mini" aria-hidden="true">
            <span class="mp-bg" :class="`mp-bg--${k}`" />
          </span>
          <span class="mp-name">{{ BACKGROUND_MOTION_LABELS[k] }}</span>
        </button>
      </div>
      <p class="text-xs text-muted">
        {{ BACKGROUND_MOTION_HINTS[model.background] }} Si dos diapositivas seguidas tienen el mismo fondo, se queda y solo cambian los textos; si es otro, entra con un fundido.
      </p>
    </div>

    <div class="flex flex-col gap-2">
      <div class="w-full max-w-80 overflow-hidden rounded-tile ring-1 ring-default" data-motion-preview>
        <CultoLiveScreen
          :screen="SAMPLES[sample]!"
          :screen-key="String(sample)"
          :transition="{ kind: 'fade', speed: 'normal' }"
          :motion="model"
        />
      </div>
      <UButton
        color="neutral"
        variant="soft"
        size="sm"
        icon="i-tabler-player-play"
        label="Probar"
        class="self-start"
        data-motion-play
        @click="play"
      />
    </div>
  </div>
</template>

<style scoped>
.mp-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.375rem;
  border-radius: 0.75rem;
  outline: 1px solid var(--ui-border);
  text-align: center;
}
.mp-tile[aria-checked="true"] {
  outline: 2px solid var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 8%, transparent);
}
.mp-tile:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.mp-name {
  font-size: 0.75rem;
  font-weight: 600;
}
/* A tiny screen that plays its movement on hover or focus. */
.mp-mini {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 0.375rem;
  background: linear-gradient(135deg, var(--color-iris-600), var(--color-iris-800));
}
.mp-lines {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  width: 70%;
}
.mp-line {
  display: block;
  width: 70%;
  height: 3px;
  border-radius: 2px;
  background: rgb(255 255 255 / 0.75);
  animation: 2s ease-out infinite paused both;
}
.mp-line--eyebrow {
  width: 35%;
  height: 2px;
}
.mp-line--title {
  width: 100%;
  height: 5px;
  background: #fff;
}
.mp-tile:hover .mp-line,
.mp-tile:focus-visible .mp-line,
.mp-tile:hover .mp-bg,
.mp-tile:focus-visible .mp-bg {
  animation-play-state: running;
}
.mp-text--fade .mp-line {
  animation-name: mp-fade;
}
.mp-text--rise .mp-line {
  animation-name: mp-rise;
}
.mp-text--clarify .mp-line {
  animation-name: mp-clarify;
}
.mp-text--cascade .mp-line {
  animation-name: mp-rise;
}
.mp-text--cascade .mp-line:nth-child(2) {
  animation-delay: 0.15s;
}
.mp-text--cascade .mp-line:nth-child(3) {
  animation-delay: 0.3s;
}
@keyframes mp-fade {
  0%,
  10% {
    opacity: 0;
  }
  45%,
  100% {
    opacity: 1;
  }
}
@keyframes mp-rise {
  0%,
  10% {
    opacity: 0;
    transform: translateY(6px);
  }
  45%,
  100% {
    opacity: 1;
    transform: none;
  }
}
@keyframes mp-clarify {
  0%,
  10% {
    opacity: 0;
    filter: blur(3px);
  }
  50%,
  100% {
    opacity: 1;
    filter: none;
  }
}
.mp-bg {
  position: absolute;
  inset: -10%;
  background:
    radial-gradient(circle at 30% 70%, rgb(255 210 140 / 0.7), transparent 35%),
    linear-gradient(160deg, var(--color-iris-500), var(--color-iris-900));
  animation: 2.4s ease-in-out infinite alternate paused;
}
.mp-bg--zoom {
  animation-name: mp-zoom;
}
.mp-bg--drift {
  animation-name: mp-drift;
}
@keyframes mp-zoom {
  to {
    transform: scale(1.25);
  }
}
@keyframes mp-drift {
  from {
    transform: translateX(-8%);
  }
  to {
    transform: translateX(8%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .mp-line,
  .mp-bg {
    animation: none;
  }
}
</style>
