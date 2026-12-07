<script lang="ts" setup>
import type { CultoItem } from "~~/lib/culto";

import { pendingOf } from "~/utils/culto/pending";

// «Por completar»: lo que falta de un culto hecho de una plantilla (el
// himno de apertura, la lectura, el título del sermón), cada cosa un botón
// que la elige en el orden. Se va sola cuando no falta nada.
const props = defineProps<{ items: CultoItem[] }>();
const emit = defineEmits<{ choose: [id: string] }>();

const missing = computed(() => props.items
  .map(item => ({
    id: item.id,
    text: pendingOf(item),
  }))
  .filter((p): p is { id: string; text: string } => Boolean(p.text)));
</script>

<template>
  <section
    v-if="missing.length"
    class="rounded-item border border-dashed border-warning bg-warning/10 p-3"
    aria-labelledby="pending-title"
    data-pending-list
  >
    <h3 id="pending-title" class="flex items-center gap-2 text-sm font-semibold text-highlighted">
      <UIcon name="i-tabler-checklist" class="size-4.5 text-warning" />
      Por completar
      <span class="ms-auto text-xs font-normal text-muted">{{ missing.length === 1 ? 'falta 1' : `faltan ${missing.length}` }}</span>
    </h3>
    <ul class="mt-2 flex flex-col">
      <li v-for="p in missing" :key="p.id">
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-tile px-1.5 py-1.5 text-start text-sm text-default hover:bg-warning/10 focus-visible:outline-2 focus-visible:outline-primary"
          :data-pending-choose="p.id"
          @click="emit('choose', p.id)"
        >
          <span class="size-3.5 shrink-0 rounded-[4px] border-[1.5px] border-warning" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate">{{ p.text }}</span>
          <UIcon name="i-tabler-chevron-right" class="size-4 shrink-0 opacity-50" />
        </button>
      </li>
    </ul>
  </section>
</template>
