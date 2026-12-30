<script setup lang="ts">
import type { SpokenPassage } from "~/composables/use-spoken-passages";
import type { BibleVersionStatus } from "~~/lib/bible";

import { shortVersion } from "~/utils/bible/spoken-version";
import { kbdText, LIVE_KEYS } from "~/utils/culto/shortcuts";

// The passages just recognized, each one tap from the screen, over the foot
// of the console and near its controls: they come and go without moving what
// is on air. With them, the versions the first one can be shown in (tapped,
// or said: «en la NVI»).
defineProps<{
  offers: SpokenPassage[];
  versions: BibleVersionStatus[];
  /** The version in use. */
  versionId: string;
}>();
const emit = defineEmits<{
  (e: "show", passage: SpokenPassage): void;
  (e: "close"): void;
  (e: "version", passage: SpokenPassage, versionId: string): void;
}>();
</script>

<template>
  <section
    class="flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-panel bg-default p-2 shadow-[var(--shadow-float)] ring-1 ring-default max-lg:items-start"
    aria-label="Citas reconocidas"
  >
    <div class="flex min-w-0 items-center gap-3 max-lg:flex-1 max-lg:flex-col max-lg:items-stretch">
      <ul class="flex min-w-0 items-stretch gap-2 max-lg:flex-col" aria-label="Citas reconocidas" aria-live="polite">
        <li
          v-for="(p, i) in offers"
          :key="p.label"
          class="flex min-w-0 items-center rounded-item"
          :class="i === 0 ? 'bg-primary text-inverted' : 'bg-elevated ring-1 ring-default max-2xl:hidden'"
          data-listen-offer
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-3 rounded-item px-3 py-1.5 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            :aria-label="`Mostrar ${p.label}`"
            @click="emit('show', p)"
          >
            <span class="flex min-w-0 max-w-64 flex-col">
              <span class="truncate font-bold">{{ p.label }}</span>
              <span class="truncate text-xs opacity-80">{{ p.text || "Preparando la Biblia…" }}</span>
            </span>
            <span class="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold">
              Mostrar <UKbd v-if="i === 0" value="V" class="kbd-hint" />
            </span>
          </button>
        </li>
      </ul>

      <div
        v-if="offers[0] && versions.length > 1"
        class="flex shrink-0 gap-0.5 rounded-full bg-elevated p-0.5"
        role="group"
        :aria-label="`Versión de ${offers[0].label}`"
        data-listen-versions
      >
        <button
          v-for="v in versions"
          :key="v.id"
          type="button"
          class="min-h-9 rounded-full px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary"
          :class="v.id === (offers[0].versionId ?? versionId) ? 'bg-default text-primary shadow-sm' : 'text-muted hover:text-highlighted'"
          :aria-pressed="v.id === (offers[0].versionId ?? versionId)"
          :aria-label="v.label"
          :title="v.isReady ? v.label : `${v.label} (se descarga la primera vez)`"
          @click="emit('version', offers[0], v.id)"
        >
          {{ shortVersion(v.id) }}
        </button>
      </div>
    </div>
    <!-- Closing it, last and at its end, where any card is closed. -->
    <button
      type="button"
      class="flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-item px-1.5 text-muted hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary max-lg:mt-1"
      aria-label="Cerrar las citas reconocidas"
      :title="`Cerrar (${kbdText(LIVE_KEYS.closePassage)})`"
      data-listen-close
      @click="emit('close')"
    >
      <UIcon name="i-tabler-x" class="size-5" />
      <CultoKeys :combo="LIVE_KEYS.closePassage" class="max-xl:hidden" />
    </button>
  </section>
</template>
