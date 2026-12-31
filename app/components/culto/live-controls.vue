<script lang="ts" setup>
// The console's controls, in a bar that never moves nor scrolls away: back,
// what the congregation sees and, the largest, «Siguiente» (NN/g: one primary
// action; Fitts's law; a small «Anterior» apart from it prevents slips).
type Mode = "content" | "black" | "logo";

defineProps<{
  modes: { value: Mode; label: string; icon: string; key?: string }[];
  /** What each one brings, for screen readers; empty: there is none. */
  before: string;
  after: string;
}>();
const emit = defineEmits<{ next: []; prev: [] }>();
const mode = defineModel<Mode>("mode", { required: true });
</script>

<template>
  <footer class="live-bar border-t border-default bg-default" data-live-controls>
    <button
      type="button"
      class="live-bar__prev flex items-center justify-center gap-2.5 rounded-item bg-default px-5 text-base font-semibold text-highlighted ring-1 ring-inset ring-accented transition-colors hover:bg-elevated disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :disabled="!before"
      :aria-label="before ? `Anterior: ${before}` : 'Anterior: es la primera diapositiva'"
      title="Anterior (←)"
      data-live-prev
      @click="emit('prev')"
    >
      <UIcon name="i-tabler-arrow-left" class="size-6 shrink-0" aria-hidden="true" />
      <span class="live-bar__word">Anterior</span>
    </button>
    <div
      class="live-bar__modes flex gap-1 rounded-item bg-elevated p-1"
      role="radiogroup"
      aria-label="En pantalla"
      data-guia="vivo-congregacion"
    >
      <button
        v-for="m in modes"
        :key="m.value"
        type="button"
        role="radio"
        :aria-checked="mode === m.value"
        class="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-tile px-4 font-semibold transition-colors max-lg:px-2 lg:min-h-12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        :class="mode !== m.value ? 'text-default hover:bg-accented' : m.value === 'content' ? 'bg-default text-highlighted shadow-sm' : 'bg-(--color-tangerine-300) text-(--color-tangerine-950)'"
        @click="mode = m.value"
      >
        <UIcon :name="m.icon" class="size-5 shrink-0 max-lg:hidden" aria-hidden="true" />
        {{ m.label }}
        <UKbd
          v-if="m.key"
          :value="m.key"
          size="sm"
          class="kbd-hint"
        />
      </button>
    </div>
    <button
      type="button"
      class="live-bar__next flex items-center justify-between gap-4 rounded-item bg-(--color-iris-500) px-6 text-2xl font-bold text-white transition-colors hover:bg-(--color-iris-600) disabled:opacity-45 max-sm:text-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :disabled="!after"
      :aria-label="after ? `Siguiente: ${after}` : 'Siguiente: es la última diapositiva'"
      title="Siguiente (→ o Espacio)"
      data-guia="vivo-siguiente"
      @click="emit('next')"
    >
      Siguiente
      <span class="flex items-center gap-3">
        <CultoKeys combo="space" class="max-xl:hidden" />
        <UIcon name="i-tabler-arrow-right" class="size-7 shrink-0" aria-hidden="true" />
      </span>
    </button>
  </footer>
</template>

<style>
.live-bar {
  display: grid;
  grid-template:
    "modes modes" auto
    "prev next" 4.5rem / 4.5rem minmax(0, 1fr);
  gap: 0.75rem;
  flex-shrink: 0;
  padding: 0.75rem 0.75rem calc(env(safe-area-inset-bottom, 0px) + 0.75rem);
}
.live-bar__prev {
  grid-area: prev;
}
.live-bar__modes {
  grid-area: modes;
}
.live-bar__next {
  grid-area: next;
}
@media (max-width: 47.99rem) {
  .live-bar__prev {
    padding: 0;
  }
  .live-bar__word {
    display: none;
  }
}
/* One line: a tablet, a computer. */
@media (min-width: 48rem) {
  .live-bar {
    grid-template: "prev modes next" 4.75rem / auto minmax(0, 1fr) min(24rem, 32%);
    align-items: center;
  }
  .live-bar__prev {
    height: 3.75rem;
  }
  .live-bar__modes {
    justify-self: center;
  }
  .live-bar__next {
    height: 100%;
  }
}
/* A phone on its side: as low as a finger allows. */
@media (max-height: 32rem) {
  .live-bar {
    grid-template: "prev modes next" 3rem / auto minmax(0, 1fr) minmax(9rem, 32%);
    padding-block: 0.5rem;
  }
  .live-bar__prev {
    height: 100%;
    padding-inline: 1rem;
  }
  .live-bar__modes {
    justify-self: stretch;
    padding: 0;
  }
}
</style>
