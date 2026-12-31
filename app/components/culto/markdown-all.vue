<script lang="ts" setup>
import { VueDraggable } from "vue-draggable-plus";

import type { Screen } from "~/utils/culto/screens";

import { DECK_KEYS, matchesCombo } from "~/utils/culto/shortcuts";
import { DECK_DRAG, quietHold } from "~/utils/culto/touch-drag";

// «Ver todas»: the whole presentation at a glance, to put it in order.
// Dragged with the mouse, held with a finger, or Alt and the arrows.
const props = defineProps<{
  items: { index: number; n: number; title: string; screen: Screen | null; hidden: boolean; atril: string; toChange: number }[];
  chosen: number;
}>();
const emit = defineEmits<{
  choose: [index: number];
  order: [order: number[], moved: number];
  duplicate: [index: number];
  remove: [index: number];
  undo: [];
}>();
const open = defineModel<boolean>("open", { required: true });

const list = ref<typeof props.items>([]);
watch(() => props.items, items => (list.value = [
  ...items,
]), { immediate: true });
function onEnd(e: { newIndex?: number }) {
  const order = list.value.map(i => i.index);
  if (order.some((index, i) => index !== props.items[i]?.index))
    emit("order", order, order[e.newIndex ?? 0]!);
}
function onKey(e: KeyboardEvent, at: number) {
  const by = ({
    ArrowLeft: -1,
    ArrowUp: -1,
    ArrowRight: 1,
    ArrowDown: 1,
  } as Record<string, number>)[e.key];
  if (!by)
    return;
  e.preventDefault();
  const to = at + by;
  if (!props.items[to])
    return;
  if (e.altKey) {
    const order = props.items.map(i => i.index);
    const [moved] = order.splice(at, 1);
    order.splice(to, 0, moved!);
    emit("order", order, moved!);
  }
  // Once it is drawn in its new place.
  setTimeout(() => document.querySelectorAll<HTMLElement>("[data-markdown-all-slide]")[to]?.focus(), 60);
}
// Ctrl+Z, here too: the editor's keys wait while this is open.
useEventListener("keydown", (e: KeyboardEvent) => {
  if (open.value && matchesCombo(e, DECK_KEYS.undo)) {
    e.preventDefault();
    emit("undo");
  }
});
function keepForUndo(e: Event) {
  const target = (e as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent?.target;
  if (target instanceof Element && target.closest("[data-markdown-status]"))
    e.preventDefault();
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Todas las diapositivas"
    description="Arrastra para ordenarlas; con el dedo, mantén pulsada una. Toca una para abrirla."
    :content="{ onInteractOutside: keepForUndo }"
    :ui="{ content: 'max-w-none max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:translate-0 max-sm:rounded-none sm:h-[calc(100dvh-4rem)] sm:w-[calc(100vw-4rem)]' }"
  >
    <template #body>
      <div data-markdown-all>
        <VueDraggable
          v-model="list"
          tag="ol"
          class="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-4"
          v-bind="DECK_DRAG"
          @end="onEnd"
        >
          <li
            v-for="(item, at) in list"
            :key="item.index"
            class="deck-card relative"
            @contextmenu="quietHold"
          >
            <button
              type="button"
              class="block w-full rounded-tile text-start focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary"
              :aria-current="item.index === chosen ? 'true' : undefined"
              :aria-label="`Diapositiva ${item.n}: ${item.title}`"
              data-markdown-all-slide
              @click="emit('choose', item.index)"
              @keydown="onKey($event, at)"
            >
              <span class="pointer-events-none block aspect-video overflow-hidden rounded-tile" :class="[item.index === chosen ? 'ring-3 ring-primary' : 'ring-1 ring-default', { 'opacity-45': item.hidden }]">
                <CultoScreen v-if="item.screen" :screen="item.screen" />
                <span v-else class="grid h-full place-items-center p-2 text-center text-xs text-muted">{{ item.hidden ? "No se proyecta" : "Preparando…" }}</span>
              </span>
              <span class="mt-1.5 flex min-w-0 gap-1.5 text-sm">
                <b class="tabular-nums text-muted">{{ item.n }}</b>
                <span class="truncate text-highlighted">{{ item.title }}</span>
              </span>
              <span v-if="item.toChange" class="block text-xs text-warning">Por cambiar</span>
            </button>
            <span class="deck-acts deck-act">
              <button
                type="button"
                :aria-label="`Duplicar la diapositiva ${item.n}`"
                title="Duplicar"
                @click="emit('duplicate', item.index)"
              ><UIcon name="i-tabler-copy" class="size-4.5" /></button>
              <button
                type="button"
                :aria-label="`Quitar la diapositiva ${item.n}`"
                title="Quitar"
                data-markdown-all-remove
                @click="emit('remove', item.index)"
              ><UIcon name="i-tabler-trash" class="size-4.5" /></button>
            </span>
          </li>
        </VueDraggable>
      </div>
    </template>
  </UModal>
</template>
