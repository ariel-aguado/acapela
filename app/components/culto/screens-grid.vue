<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";

import { itemLook } from "~/utils/culto/moment";

// Every screen of the service at once, in a grid (Canva's grid view): each
// element's screens in a row of their own, under its tile and name, so the
// whole service is checked in one look before it starts (a typo, a screen
// too full, a background that does not go). A screen chooses its element.
const props = defineProps<{
  entries: ItemScreens[];
  selectedId: string | null;
  /** The name of an element («Sal 46:1-7», «Bienvenida»). */
  name: (entry: ItemScreens) => string;
}>();
const emit = defineEmits<{ choose: [id: string] }>();
const open = defineModel<boolean>("open", { required: true });

/** Thumbnails' size: three steps, as a zoom. */
const SIZES = [
  { label: "Pequeñas", value: "s", cls: "w-40" },
  { label: "Medianas", value: "m", cls: "w-56" },
  { label: "Grandes", value: "l", cls: "w-80" },
];
const size = useLocalStorage("cultoGridSize", "m");
const thumbClass = computed(() => SIZES.find(s => s.value === size.value)?.cls ?? "w-56");

const total = computed(() => props.entries.reduce((n, e) => n + e.screens.length, 0));

function choose(id: string) {
  emit("choose", id);
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    fullscreen
    title="Todas las diapositivas"
  >
    <template #body>
      <AppDialogAbout>
        {{ `${entries.length} ${entries.length === 1 ? 'elemento' : 'elementos'} · ${total} ${total === 1 ? 'diapositiva' : 'diapositivas'}. Elige una para editar su elemento.` }}
      </AppDialogAbout>
      <div class="flex flex-col gap-6" data-screens-grid>
        <div class="flex items-center gap-2">
          <span class="text-sm text-muted">Tamaño</span>
          <div class="flex gap-1 rounded-full bg-(--well-bg) p-1" role="radiogroup" aria-label="Tamaño de las miniaturas">
            <button
              v-for="s in SIZES"
              :key="s.value"
              type="button"
              role="radio"
              :aria-checked="size === s.value"
              class="rounded-full px-3 py-1 text-sm font-medium"
              :class="size === s.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-highlighted'"
              @click="size = s.value"
            >
              {{ s.label }}
            </button>
          </div>
        </div>
        <section
          v-for="(entry, n) in entries"
          :key="entry.item.id"
          class="flex flex-col gap-2"
          :class="`moment--${itemLook(entry.item).tone}`"
          :aria-label="`${n + 1}. ${name(entry)}`"
          :data-grid-item="entry.item.id"
        >
          <h3 class="flex items-center gap-2 text-sm font-bold text-highlighted">
            <span class="tabular-nums text-muted">{{ n + 1 }}</span>
            <CultoMomentTile :item="entry.item" size="sm" />
            <span class="truncate">{{ name(entry) }}</span>
            <span class="text-xs font-normal text-muted">
              {{ entry.screens.length }} {{ entry.screens.length === 1 ? 'diapositiva' : 'diapositivas' }}
            </span>
          </h3>
          <ul class="flex flex-wrap gap-3">
            <li v-for="(screen, i) in entry.screens" :key="entry.keys[i]" :class="thumbClass">
              <button
                type="button"
                class="grid-thumb block w-full overflow-hidden rounded-tile bg-[#17151d]"
                :class="{ 'grid-thumb--on': entry.item.id === selectedId }"
                :aria-label="`${name(entry)}, diapositiva ${i + 1}`"
                @click="choose(entry.item.id)"
              >
                <span class="pointer-events-none block">
                  <CultoScreen :screen="screen" :badge="entry.screens.length > 1 ? String(i + 1) : ''" />
                </span>
              </button>
            </li>
            <li v-if="!entry.screens.length" :class="thumbClass">
              <button
                type="button"
                class="grid aspect-video w-full place-items-center rounded-tile border border-dashed border-warning bg-warning/10 px-3 text-center text-sm text-warning"
                @click="choose(entry.item.id)"
              >
                {{ entry.status === 'loading' ? 'Preparando…' : (entry.error ?? 'Sin diapositivas') }}
              </button>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.grid-thumb {
  box-shadow: 0 0 0 2px var(--m-seg, var(--ui-border));
  transition:
    box-shadow 120ms ease,
    transform 120ms ease;
}
.grid-thumb:hover {
  transform: translateY(-2px);
}
.grid-thumb--on {
  box-shadow:
    0 0 0 2px var(--m-seg, var(--ui-border)),
    0 0 0 4px var(--ui-bg),
    0 0 0 6px var(--ui-primary);
}
.grid-thumb:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 3px;
}
</style>
