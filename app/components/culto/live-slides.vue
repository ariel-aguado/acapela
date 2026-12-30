<script lang="ts" setup>
import type { FlatScreen, ItemScreens } from "~/composables/use-culto-screens";

import { plainCase, rowTitle, spokenLabel } from "~/utils/culto/moment";

// Every slide of the service being projected, from «Ver todas» in the order:
// each element's under its tile and name, marked as in the strip under «Al
// aire» (on air in red, the next one dashed, the ones shown dimmed). Tapping
// one projects it. The page opens and closes it, with its transition from
// the order's panel (see setSlides in pages/culto/vivo.vue).
const props = defineProps<{
  open: boolean;
  /** Animated by the dialog itself, where the page's transition is not available. */
  transition: boolean;
  entries: ItemScreens[];
  flat: FlatScreen[];
  /** The one on air and the one → shows, as places in `flat`. */
  liveIndex: number;
  nextIndex: number;
}>();
const emit = defineEmits<{ "update:open": [open: boolean]; "choose": [index: number]; "remove": [index: number]; "removeItem": [itemId: string] }>();

/** «Deshacer», over the dialog, does not close it. */
function keepForUndo(e: Event) {
  const target = (e as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent?.target;
  if (target instanceof Element && target.closest("[data-undo-toast]"))
    e.preventDefault();
}

const groups = computed(() => {
  const slides = new Map<string, { s: FlatScreen; at: number }[]>();
  props.flat.forEach((s, at) => {
    const list = slides.get(s.itemId);
    if (list) {
      list.push({ s, at });
    }
    else {
      slides.set(s.itemId, [
        { s, at },
      ]);
    }
  });
  return props.entries.map(entry => ({ entry, slides: slides.get(entry.item.id) ?? [] }));
});

/** It opens at the one on air, which takes the focus: Enter leaves it as it is. */
function focusLive(e: Event) {
  const on = document.querySelector<HTMLElement>("[data-live-slides] [aria-current=true]");
  if (!on)
    return;
  e.preventDefault();
  on.scrollIntoView({ block: "center" });
  on.focus({ preventScroll: true });
}
</script>

<template>
  <UModal
    :open="open"
    :transition="transition"
    title="Todas las diapositivas"
    :content="{ onOpenAutoFocus: focusLive, onInteractOutside: keepForUndo }"
    :ui="{ content: 'max-w-none sm:h-[calc(100dvh-4rem)] sm:w-[calc(100vw-4rem)]' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <AppDialogAbout>
        Toca una para proyectarla. Con la papelera se quita del culto, y se puede deshacer.
      </AppDialogAbout>
      <div class="flex flex-col gap-6" data-live-slides>
        <section
          v-for="({ entry, slides }, n) in groups"
          :key="entry.item.id"
          class="flex flex-col gap-2.5"
          :aria-label="`${n + 1}. ${spokenLabel(entry)}`"
        >
          <h3 class="flex min-w-0 items-center gap-2 text-sm font-bold text-highlighted">
            <span class="shrink-0 tabular-nums text-muted">{{ n + 1 }}</span>
            <CultoMomentTile :item="entry.item" size="sm" />
            <span class="truncate">{{ plainCase(rowTitle(entry)) }}</span>
            <span class="shrink-0 text-xs font-normal tabular-nums text-muted">{{ slides.length === 1 ? '1 diapositiva' : `${slides.length} diapositivas` }}</span>
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-tabler-trash"
              label="Quitar"
              class="ms-auto shrink-0 text-muted hover:text-error"
              :aria-label="`Quitar ${spokenLabel(entry)} del culto`"
              :data-item-remove="entry.item.id"
              @click="emit('removeItem', entry.item.id)"
            />
          </h3>
          <ul v-if="slides.length" class="grid grid-cols-[repeat(auto-fill,minmax(min(13rem,44%),1fr))] gap-3">
            <li v-for="{ s, at } in slides" :key="s.key" class="relative">
              <button
                type="button"
                class="relative block w-full overflow-hidden rounded-tile transition-opacity focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary"
                :class="at === liveIndex ? 'ring-3 ring-error' : at === nextIndex ? 'outline-2 outline-dashed outline-offset-1 outline-primary' : at < liveIndex ? 'opacity-45 hover:opacity-80' : 'ring-1 ring-default hover:ring-2 hover:ring-primary'"
                :aria-current="at === liveIndex ? 'true' : undefined"
                :aria-label="`Proyectar la diapositiva ${s.index + 1} de ${spokenLabel(entry)}`"
                :data-slide="at"
                @click="emit('choose', at)"
              >
                <span class="pointer-events-none block"><CultoScreen :screen="s.screen" /></span>
                <span
                  class="absolute bottom-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums text-white"
                  :class="at === liveIndex ? 'bg-error' : 'bg-black/70'"
                  aria-hidden="true"
                >{{ at === liveIndex ? `${s.index + 1} · Al aire` : s.index + 1 }}</span>
              </button>
              <button
                v-if="slides.length > 1"
                type="button"
                class="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full bg-black/65 text-white hover:bg-error focus-visible:outline-3 focus-visible:outline-primary"
                :aria-label="`Quitar la diapositiva ${s.index + 1} de ${spokenLabel(entry)}`"
                title="Quitar esta diapositiva"
                :data-slide-remove="at"
                @click="emit('remove', at)"
              >
                <UIcon name="i-tabler-trash" class="size-4.5" />
              </button>
            </li>
          </ul>
          <p v-else class="text-sm text-muted">
            {{ entry.status === 'loading' ? 'Preparando…' : (entry.error ?? 'Sin diapositivas') }}
          </p>
        </section>
      </div>
    </template>
  </UModal>
</template>
