<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";

import { DEFAULT_MOTION, DEFAULT_TRANSITIONS } from "~~/lib/culto";

// «Probar»: the presentation as the congregation will see it, with its
// clicks and its transition, on this device only. Nothing is projected.
const props = defineProps<{
  entry: ItemScreens;
  /** The slide it starts at (DeckSlide.index). */
  from: number;
}>();
const open = defineModel<boolean>("open", { required: true });

const culto = useCultoStore();
const reduced = usePreferredReducedMotion();
const at = ref(0);
const last = computed(() => props.entry.screens.length - 1);
watch(open, (on) => {
  if (on)
    at.value = Math.max(0, props.entry.keys.findIndex(k => k === `s${props.from}` || k.includes(`:s${props.from}:`)));
});
function step(by: number) {
  at.value = Math.min(last.value, Math.max(0, at.value + by));
}
function onKey(e: KeyboardEvent) {
  const by = ({
    "ArrowRight": 1,
    "ArrowDown": 1,
    "PageDown": 1,
    " ": 1,
    "Enter": 1,
    "ArrowLeft": -1,
    "ArrowUp": -1,
    "PageUp": -1,
  } as Record<string, number>)[e.key];
  if (!by || ((e.key === " " || e.key === "Enter") && (e.target as HTMLElement).closest("button")))
    return;
  e.preventDefault();
  step(by);
}
/** The left third goes back; the rest goes on. */
function onTap(e: MouseEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  step(e.clientX - box.left < box.width / 3
    ? -1
    : 1);
}
</script>

<template>
  <UModal
    v-model:open="open"
    fullscreen
    title="Probar la presentación"
    description="Solo en este dispositivo: no se proyecta."
    :ui="{ content: 'bg-black' }"
  >
    <template #content>
      <div class="rehearsal dark" data-markdown-rehearsal @keydown="onKey">
        <div class="rehearsal__stage" @click="onTap">
          <CultoLiveScreen
            class="rehearsal__screen"
            :screen="entry.screens[at] ?? null"
            :screen-key="entry.keys[at] ?? ''"
            :transition="entry.item.transition ?? (culto.theme.transitions ?? DEFAULT_TRANSITIONS).element"
            :motion="culto.theme.motion ?? DEFAULT_MOTION"
            :animate="reduced !== 'reduce'"
          />
        </div>
        <div class="flex items-center justify-center gap-2 p-3 text-sm text-white">
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            square
            icon="i-tabler-chevron-left"
            aria-label="Atrás"
            :disabled="at <= 0"
            @click="step(-1)"
          />
          <span class="min-w-16 text-center tabular-nums" aria-live="polite" data-rehearsal-at>{{ entry.screens.length ? at + 1 : 0 }} de {{ entry.screens.length }}</span>
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            square
            icon="i-tabler-chevron-right"
            aria-label="Adelante"
            :disabled="at >= last"
            data-rehearsal-next
            @click="step(1)"
          />
          <UButton
            color="neutral"
            variant="soft"
            size="lg"
            icon="i-tabler-x"
            label="Terminar"
            data-rehearsal-close
            @click="open = false"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.rehearsal {
  display: flex;
  height: 100dvh;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: #000;
}
.rehearsal__stage {
  display: grid;
  flex: 1;
  min-height: 0;
  place-items: center;
  container-type: size;
  cursor: pointer;
}
.rehearsal__screen {
  width: min(100cqw, 100cqh * 16 / 9);
}
</style>
