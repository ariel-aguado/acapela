<script setup lang="ts">
import type { SpeechStatus } from "~/composables/use-speech";
import type { SpokenPassage } from "~/composables/use-spoken-passages";
import type { BibleVersionStatus } from "~~/lib/bible";

import { shortVersion } from "~/utils/bible/spoken-version";

// The console listening to the service, in one line of fixed height (so
// the screen on air never moves): that it is listening and what it hears,
// the passages it recognized, each one tap from the screen, the versions
// the first one can be shown in (tapped, or said: «en la NVI»), and its
// settings (the sound input, going on with the reader, showing by itself).
defineProps<{
  status: SpeechStatus;
  error: string;
  heard: string;
  offers: SpokenPassage[];
  versions: BibleVersionStatus[];
  /** The version in use. */
  versionId: string;
  devices: readonly { readonly id: string; readonly label: string }[];
}>();
const emit = defineEmits<{
  (e: "show" | "dismiss", passage: SpokenPassage): void;
  (e: "version", passage: SpokenPassage, versionId: string): void;
  (e: "device", id: string): void;
  (e: "retry" | "stop"): void;
}>();
const follow = defineModel<boolean>("follow", { required: true });
const paint = defineModel<boolean>("paint", { required: true });
const auto = defineModel<boolean>("auto", { required: true });
const deviceId = defineModel<string>("deviceId", { required: true });

const DEFAULT_DEVICE = "default";
const device = computed({
  get: () => deviceId.value || DEFAULT_DEVICE,
  set: (id: string) => emit("device", id === DEFAULT_DEVICE
    ? ""
    : id),
});
</script>

<template>
  <section
    class="mx-3 mt-3 flex min-h-16 items-center gap-3 rounded-panel bg-default px-3 py-2 ring-1 ring-default max-lg:flex-wrap"
    aria-label="Escuchar las citas"
    data-listen-bar
    :data-listen-status="status"
  >
    <div class="flex min-w-0 flex-1 items-center gap-2.5 max-lg:basis-full">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-full"
        :class="status === 'error' ? 'bg-warning/15 text-warning' : 'bg-error/12 text-error'"
        aria-hidden="true"
      >
        <UIcon
          :name="status === 'on' ? 'i-tabler-ear' : status === 'error' ? 'i-tabler-ear-off' : 'i-tabler-loader-2'"
          class="size-5"
          :class="{ 'animate-spin': status === 'starting' || status === 'downloading' }"
        />
      </span>
      <div class="min-w-0 flex-1 text-sm">
        <p class="font-semibold text-highlighted" role="status">
          {{ status === 'on' ? 'Escuchando' : status === 'downloading' ? 'Preparando el reconocimiento de voz' : status === 'error' ? 'No se puede escuchar' : 'Abriendo el micrófono' }}
        </p>
        <p v-if="status === 'error'" class="text-muted">
          {{ error }}
        </p>
        <p v-else-if="status === 'downloading'" class="text-muted">
          Se descarga una sola vez; después funciona sin conexión.
        </p>
        <!-- The end of it: what was just said. -->
        <p v-else class="heard text-muted" data-listen-heard>
          <bdi>{{ heard || 'Anuncia una cita: «Juan tres, dieciséis», o «…en la NVI».' }}</bdi>
        </p>
      </div>
    </div>

    <ul class="flex min-w-0 items-stretch gap-2 max-lg:w-full max-lg:flex-col" aria-label="Citas reconocidas" aria-live="polite">
      <li
        v-for="(p, i) in offers"
        :key="p.label"
        class="flex min-w-0 items-center rounded-item"
        :class="i === 0 ? 'bg-primary text-inverted' : 'bg-elevated ring-1 ring-default max-2xl:hidden'"
        data-listen-offer
      >
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-3 rounded-item py-1.5 ps-3 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
        <button
          type="button"
          class="grid size-10 shrink-0 place-items-center rounded-item opacity-80 hover:opacity-100"
          :aria-label="`Descartar ${p.label}`"
          @click="emit('dismiss', p)"
        >
          <UIcon name="i-tabler-x" class="size-4" />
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

    <div class="flex shrink-0 items-center gap-1 max-lg:ms-auto">
      <UButton
        v-if="status === 'error'"
        color="neutral"
        variant="outline"
        label="Reintentar"
        @click="emit('retry')"
      />
      <UPopover :content="{ align: 'end', sideOffset: 6 }">
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          square
          icon="i-tabler-adjustments-horizontal"
          aria-label="Opciones de la escucha"
          title="Opciones de la escucha"
          data-listen-options
        />
        <template #content>
          <div class="flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-4 p-4">
            <UFormField label="Entrada de sonido" help="Mejor la de la consola de sonido que el micrófono de la computadora.">
              <USelect
                v-model="device"
                class="w-full"
                :items="[{ value: DEFAULT_DEVICE, label: 'La de la computadora' }, ...devices.map(d => ({ value: d.id, label: d.label }))]"
              />
            </UFormField>
            <USwitch
              v-model="follow"
              label="Pasar las pantallas al leer"
              description="Mientras se lee la cita que está al aire, sus pantallas avanzan solas."
              data-listen-follow
            />
            <USwitch
              v-model="paint"
              label="Resaltar lo que se va leyendo"
              description="En la pantalla, las palabras cambian de color a medida que se leen."
              data-listen-paint
            />
            <USwitch
              v-model="auto"
              label="Mostrar sin confirmar"
              description="La cita que se anuncia sale sola. Puede equivocarse: pruébalo antes del culto."
              data-listen-auto
            />
            <p class="text-sm text-muted">
              Para corregir la cita que está al aire, di «dos versículos atrás», «el capítulo siguiente» o «corrige la cita: Hechos 2:36».
            </p>
            <p class="text-xs text-muted">
              El sonido se reconoce en esta computadora: no se graba ni se envía a ningún sitio.
            </p>
          </div>
        </template>
      </UPopover>
      <UButton
        color="neutral"
        variant="ghost"
        size="lg"
        square
        icon="i-tabler-x"
        aria-label="Dejar de escuchar"
        title="Dejar de escuchar (E)"
        @click="emit('stop')"
      />
    </div>
  </section>
</template>

<style scoped>
/* Cut at the start: the last words are the ones that matter. */
.heard {
  direction: rtl;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
