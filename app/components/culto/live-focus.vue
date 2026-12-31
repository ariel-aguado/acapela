<script lang="ts" setup>
import type { Screen } from "~/utils/culto/screens";
import type { CultoItem } from "~~/lib/culto";

import { kbdText, LIVE_KEYS } from "~/utils/culto/shortcuts";

// «Al aire», maximised: only what leading the slides needs, over the rest of
// the console. What is on air, large, and what comes next beside it, as the
// presenter views do; the one before is only a button, since it is behind.
// Always dark, whatever the theme: it says that this is another view (NN/g,
// «Modes») and the slides stand out. The page keeps the state, the keys and
// the way in and out (see setFocus in pages/culto/vivo.vue).
type Mode = "content" | "black" | "logo";
type Slide = { item: CultoItem; title: string; place: string };

const props = defineProps<{
  open: boolean;
  /** Animated by the dialog itself, where the page's transition is not available. */
  transition: boolean;
  /** The service's name. */
  name: string;
  clock: string;
  elapsed: string;
  now: Slide | null;
  /** What → shows; `changes`: it is another element. None at the end. */
  next: (Slide & { screen: Screen; changes: boolean }) | null;
  /** What it says at the end. */
  end: string;
  first: boolean;
  /** The slides of the element on air, as places in the service. */
  steps: { n: number; at: number }[];
  liveIndex: number;
  mode: Mode;
  modes: { value: Mode; label: string; icon: string; key?: string }[];
  notes: string;
  /** How long the message over the screen has left; empty: none. */
  messageLeft: string;
}>();
const emit = defineEmits<{
  "update:open": [open: boolean];
  "update:mode": [mode: Mode];
  "next": [];
  "prev": [];
  "go": [index: number];
  "hideMessage": [];
}>();

/** On the view, not on a button: the keys lead the service from the start. */
function focusView(e: Event) {
  e.preventDefault();
  document.querySelector<HTMLElement>("[data-live-focus]")?.focus({ preventScroll: true });
}

// An element with many slides: the one on air stays in sight.
const stepsRef = useTemplateRef<HTMLElement>("stepsRef");
function followSteps() {
  const box = stepsRef.value;
  const on = box?.querySelector<HTMLElement>("[aria-current=true]");
  if (box && on)
    box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
}
watch(() => props.liveIndex, followSteps, { flush: "post" });
useResizeObserver(stepsRef, followSteps);
</script>

<template>
  <UModal
    :open="open"
    :transition="transition"
    fullscreen
    title="Al aire, maximizado"
    description="La diapositiva al aire y la siguiente."
    :content="{ onOpenAutoFocus: focusView }"
    :ui="{ content: 'dark divide-y-0 bg-[#17151d] text-default' }"
    @update:open="emit('update:open', $event)"
  >
    <template #content>
      <div class="live-focus" tabindex="-1" data-live-focus>
        <header class="flex min-w-0 items-center gap-x-4 gap-y-2 max-sm:gap-x-3">
          <span class="flex shrink-0 items-center gap-2 rounded-full bg-[#c9222e] px-3 py-1 text-sm font-bold text-white">
            <span class="size-2 rounded-full bg-white" aria-hidden="true" />
            En vivo
          </span>
          <span class="min-w-0 flex-1 truncate font-semibold text-highlighted"><span class="max-sm:hidden">{{ name }}</span></span>
          <!-- One ✕: its key is also an X, and drawn inside it looked like another button; it is said in the tooltip. -->
          <UButton
            v-if="messageLeft"
            color="neutral"
            variant="outline"
            icon="i-tabler-x"
            class="shrink-0 tabular-nums"
            :title="`Quitar el mensaje de la pantalla (${kbdText(LIVE_KEYS.hideMessage)})`"
            :aria-label="`Quitar mensaje, ${messageLeft}`"
            data-hide-message
            @click="emit('hideMessage')"
          >
            <span class="max-md:hidden">Quitar mensaje · </span>{{ messageLeft }}
          </UButton>
          <span class="shrink-0 text-sm tabular-nums text-muted" role="timer" aria-label="Tiempo transcurrido del culto"><span class="max-md:hidden">Transcurrido </span><b class="text-highlighted">{{ elapsed }}</b></span>
          <span class="shrink-0 text-2xl font-bold tabular-nums leading-none text-highlighted max-sm:text-lg">{{ clock }}</span>
          <UButton
            color="neutral"
            variant="outline"
            size="lg"
            icon="i-tabler-arrows-minimize"
            class="shrink-0 max-sm:size-11 max-sm:justify-center max-sm:p-0"
            aria-label="Reducir"
            title="Volver a la consola"
            data-focus-close
            @click="emit('update:open', false)"
          >
            <span class="max-sm:hidden">Reducir</span> <UKbd value="Esc" size="sm" class="kbd-hint" />
          </UButton>
        </header>

        <section class="live-focus__now" aria-label="Al aire">
          <h2 class="flex min-w-0 items-center gap-2.5">
            <span class="shrink-0 font-bold text-[#ff8f92]">Al aire</span>
            <template v-if="now">
              <span class="min-w-0 flex-1 truncate font-semibold text-highlighted" data-focus-title>{{ now.title }}</span>
              <span class="shrink-0 text-sm tabular-nums text-muted">{{ now.place }}</span>
            </template>
          </h2>
          <div class="relative overflow-hidden rounded-item ring-3" :class="mode === 'content' ? 'ring-[#ff5a5f]' : 'ring-warning'">
            <slot />
            <div v-if="mode === 'black'" class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-white">
              <span class="text-2xl font-bold max-sm:text-lg">Pantalla en negro</span>
              <span class="text-white/80 max-sm:text-sm">«Contenido» vuelve a la diapositiva</span>
            </div>
          </div>
          <ol
            v-if="steps.length > 1"
            ref="stepsRef"
            class="live-focus__steps relative flex gap-1.5 overflow-x-auto [scrollbar-width:none]"
            aria-label="Diapositivas de este elemento"
          >
            <li v-for="s in steps" :key="s.at" class="max-w-30 min-w-9 flex-1">
              <button
                type="button"
                class="flex h-11 w-full flex-col justify-center gap-1.5 rounded-tile text-xs font-semibold tabular-nums text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                :aria-current="s.at === liveIndex ? 'true' : undefined"
                :aria-label="`Proyectar la diapositiva ${s.n}`"
                @click="emit('go', s.at)"
              >
                <span class="h-1.5 w-full rounded-full" :class="s.at === liveIndex ? 'bg-[#ff5a5f]' : s.at < liveIndex ? 'bg-[#5d5870]' : 'bg-[#b4afc2]'" />
                {{ s.n }}
              </button>
            </li>
          </ol>
        </section>

        <section class="live-focus__next soft-scrollbar" aria-label="Siguiente">
          <h2 class="flex min-w-0 items-center gap-2.5">
            <span class="min-w-0 flex-1 truncate font-bold text-(--color-iris-300)">Siguiente</span>
            <span v-if="next" class="shrink-0 text-sm tabular-nums text-muted">{{ next.place }}</span>
          </h2>
          <div class="live-focus__peek shrink-0 overflow-hidden rounded-item ring-2 ring-(--color-iris-400)">
            <CultoScreen v-if="next" :screen="next.screen" />
            <div v-else class="grid aspect-video place-items-center bg-elevated text-lg font-semibold text-highlighted">
              {{ end }}
            </div>
          </div>
          <!-- Another element comes: when knowing what is next matters most. -->
          <p v-if="next?.changes" class="flex shrink-0 items-center gap-2.5 rounded-item bg-(--color-tangerine-300) px-3 py-2 font-semibold text-(--color-tangerine-950)" data-focus-changes>
            <UIcon name="i-tabler-arrows-exchange" class="size-5 shrink-0" aria-hidden="true" />
            <span class="min-w-0 truncate">Cambia a: {{ next.title }}</span>
          </p>
          <div v-if="notes" class="shrink-0 rounded-item bg-[#24212e] px-4 py-3">
            <h3 class="text-sm text-muted">
              Notas para quien dirige
            </h3>
            <p class="whitespace-pre-line text-lg leading-snug text-highlighted">
              {{ notes }}
            </p>
          </div>
        </section>

        <footer class="live-focus__foot">
          <button
            type="button"
            class="live-focus__prev flex items-center justify-center gap-2.5 rounded-item px-5 font-semibold text-highlighted ring-1 ring-inset ring-[#4a4559] transition-colors hover:bg-elevated disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            aria-label="Anterior"
            :disabled="first"
            data-focus-prev
            @click="emit('prev')"
          >
            <UIcon name="i-tabler-arrow-left" class="size-6 shrink-0" aria-hidden="true" />
            <span>Anterior</span>
          </button>
          <div class="live-focus__modes flex gap-1 rounded-item bg-[#24212e] p-1" role="radiogroup" aria-label="En pantalla">
            <button
              v-for="m in modes"
              :key="m.value"
              type="button"
              role="radio"
              :aria-checked="mode === m.value"
              class="live-focus__mode flex min-h-11 flex-1 items-center justify-center gap-2 rounded-tile px-4 font-semibold transition-colors max-sm:px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="mode !== m.value ? 'text-highlighted hover:bg-elevated' : m.value === 'content' ? 'bg-white text-[#17151d]' : 'bg-(--color-tangerine-300) text-(--color-tangerine-950)'"
              :data-focus-mode="m.value"
              @click="emit('update:mode', m.value)"
            >
              <UIcon :name="m.icon" class="size-5 shrink-0 max-sm:hidden" aria-hidden="true" />
              {{ m.label }}
              <UKbd
                v-if="m.key"
                :value="m.key"
                size="sm"
                class="kbd-hint max-lg:hidden"
              />
            </button>
          </div>
          <button
            type="button"
            class="live-focus__go flex items-center justify-between gap-4 rounded-item bg-(--color-iris-500) px-6 text-2xl font-bold text-white transition-colors hover:bg-(--color-iris-600) disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-sm:text-xl"
            :disabled="!next"
            data-focus-next
            @click="emit('next')"
          >
            Siguiente
            <span class="flex items-center gap-3">
              <CultoKeys combo="space" class="max-xl:hidden" />
              <UIcon name="i-tabler-arrow-right" class="size-7 shrink-0" aria-hidden="true" />
            </span>
          </button>
        </footer>
      </div>
    </template>
  </UModal>
</template>

<style>
/* Everything fits the window without scrolling: --w, the width of the slide
   on air, is what the height leaves once the rest has its room (--rest).
   Side by side, the next one beside it; upright, under it. */
.live-focus {
  --gap: 1.75rem;
  --pad: 2rem;
  --rest: 20rem;
  --room: calc(100vw - 2 * var(--pad) - var(--gap));
  --w: min(var(--room) * 0.64, (100dvh - var(--rest)) * 16 / 9);
  display: grid;
  grid-template:
    "head head" auto
    "now next" minmax(0, 1fr)
    "foot foot" auto / var(--w) min(var(--w) * 0.7, var(--room) - var(--w));
  gap: 1.25rem var(--gap);
  justify-content: center;
  height: 100%;
  padding: calc(env(safe-area-inset-top, 0px) + 1rem) var(--pad) calc(env(safe-area-inset-bottom, 0px) + 1.25rem);
  outline: none;
}
.live-focus > header {
  grid-area: head;
  /* The whole width, though the columns may be narrower. */
  width: calc(100vw - 2 * var(--pad));
  justify-self: center;
}
.live-focus__now,
.live-focus__next {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  min-height: 0;
}
.live-focus__now {
  grid-area: now;
}
/* Long notes scroll; the room around is for the picture's ring. */
.live-focus__next {
  grid-area: next;
  overflow-y: auto;
  margin: -3px;
  padding: 3px;
}
.live-focus h2 {
  min-height: 1.75rem;
  flex-shrink: 0;
}
.live-focus__steps {
  flex-shrink: 0;
}
.live-focus__foot {
  grid-area: foot;
  /* In a low window the slides are narrow: the controls keep their room. */
  min-width: min(72rem, 100vw - 2 * var(--pad));
  justify-self: center;
  width: 100%;
  display: grid;
  grid-template: "prev modes go" 5.5rem / auto minmax(0, 1fr) min(var(--w) * 0.7, var(--room) - var(--w));
  align-items: center;
  column-gap: var(--gap);
}
.live-focus__prev {
  grid-area: prev;
  min-height: 3.75rem;
}
.live-focus__modes {
  grid-area: modes;
  justify-self: end;
}
.live-focus__go {
  grid-area: go;
  height: 100%;
}
/* Upright: a phone, a tablet. */
@media (max-aspect-ratio: 1/1) {
  .live-focus {
    --pad: 1rem;
    --gap: 0.75rem;
    --rest: 30rem;
    --w: min(100vw - 2 * var(--pad), (100dvh - var(--rest)) / 1.75 * 16 / 9);
    grid-template:
      "head" auto
      "now" auto
      "next" minmax(0, 1fr)
      "foot" auto / minmax(0, 1fr);
    gap: 0.75rem;
  }
  .live-focus__now {
    width: var(--w);
    justify-self: center;
  }
  .live-focus__next {
    width: calc(var(--w) + 6px);
    justify-self: center;
  }
  .live-focus__peek {
    width: 75%;
  }
  .live-focus__foot {
    grid-template:
      "modes modes" auto
      "prev go" 5rem / 5rem minmax(0, 1fr);
    gap: 0.75rem;
  }
  .live-focus__prev {
    height: 100%;
  }
  .live-focus__prev span:last-child {
    display: none;
  }
  .live-focus__modes {
    justify-self: stretch;
  }
}
/* A short phone, upright: without the row of numbers, the slides are larger. */
@media (max-aspect-ratio: 1/1) and (max-height: 44rem) {
  .live-focus {
    --rest: 25rem;
  }
  .live-focus__steps {
    display: none;
  }
}
/* A phone on its side: the slides first, the rest as low as a finger allows. */
@media (max-height: 32rem) and (min-aspect-ratio: 1/1) {
  .live-focus {
    --gap: 1rem;
    --pad: 1rem;
    --rest: 12rem;
    row-gap: 0.5rem;
    padding-block: 0.5rem;
  }
  .live-focus__now,
  .live-focus__next {
    gap: 0.375rem;
  }
  .live-focus__steps {
    display: none;
  }
  .live-focus__foot {
    grid-template-rows: 3.25rem;
  }
  .live-focus__prev {
    min-height: 100%;
  }
  .live-focus__prev span:last-child,
  .live-focus__mode > :first-child {
    display: none;
  }
  .live-focus__modes {
    justify-self: stretch;
  }
  .live-focus__mode {
    padding-inline: 0.5rem;
  }
}
</style>
