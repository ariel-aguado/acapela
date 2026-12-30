<script setup lang="ts">
import type { SpeechStatus } from "~/composables/use-speech";

import { LIVE_KEYS } from "~/utils/culto/shortcuts";

// «Escuchar», as one more thing connected to the service: a chip beside the
// projector and the phones that says its state, never a band over the page
// (NN/g: visibility of system status, without competing with the work). It
// opens on what it hears, its settings and the way to stop it. Off, it is
// the button that starts it.
const props = defineProps<{
  status: SpeechStatus;
  error: string;
  heard: string;
  devices: readonly { readonly id: string; readonly label: string }[];
}>();
const emit = defineEmits<{
  (e: "device", id: string): void;
  (e: "start" | "retry" | "stop"): void;
}>();
const follow = defineModel<boolean>("follow", { required: true });
const paint = defineModel<boolean>("paint", { required: true });
const auto = defineModel<boolean>("auto", { required: true });
const deviceId = defineModel<string>("deviceId", { required: true });

const open = ref(false);
const DEFAULT_DEVICE = "default";
const device = computed({
  get: () => deviceId.value || DEFAULT_DEVICE,
  set: (id: string) => emit("device", id === DEFAULT_DEVICE
    ? ""
    : id),
});
const looks: Record<SpeechStatus, { label: string; title: string; icon: string }> = {
  off: { label: "Escuchar", title: "Escuchar las citas", icon: "i-tabler-ear" },
  starting: { label: "Escuchar", title: "Abriendo el micrófono", icon: "i-tabler-loader-2" },
  downloading: { label: "Preparando", title: "Preparando el reconocimiento de voz", icon: "i-tabler-loader-2" },
  on: { label: "Escuchando", title: "Escuchando", icon: "i-tabler-ear" },
  error: { label: "No se escucha", title: "No se puede escuchar", icon: "i-tabler-ear-off" },
};
const look = computed(() => looks[props.status]);
</script>

<template>
  <UButton
    v-if="status === 'off'"
    color="neutral"
    variant="outline"
    size="lg"
    icon="i-tabler-ear"
    title="Escuchar las citas (E)"
    aria-label="Escuchar las citas"
    data-listen-start
    @click="emit('start')"
  >
    <span class="max-xl:hidden">Escuchar</span>
    <CultoKeys :combo="LIVE_KEYS.listen" class="max-xl:hidden" />
  </UButton>
  <div v-else data-listen-bar :data-listen-status="status">
    <span class="sr-only" role="status">{{ look.title }}</span>
    <UPopover v-model:open="open" :content="{ align: 'end', sideOffset: 6 }">
      <UButton
        :color="status === 'on' ? 'success' : status === 'error' ? 'warning' : 'neutral'"
        variant="soft"
        size="lg"
        :icon="look.icon"
        class="text-highlighted"
        :ui="{ leadingIcon: status === 'on' ? 'text-success' : status === 'error' ? 'text-warning' : 'animate-spin' }"
        :title="`${look.title}. Toca para sus opciones; la tecla E deja de escuchar`"
        :aria-label="`${look.title}. Opciones de la escucha`"
        data-listen-options
      >
        <span class="max-xl:hidden">{{ look.label }}</span>
        <CultoKeys :combo="LIVE_KEYS.listen" class="max-xl:hidden" />
      </UButton>
      <template #content>
        <div class="flex max-h-[min(40rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col gap-4 overflow-y-auto p-4">
          <div class="flex flex-col items-start gap-1 text-sm">
            <p class="text-base font-bold text-highlighted">
              {{ look.title }}
            </p>
            <template v-if="status === 'error'">
              <p>{{ error }}</p>
              <UButton
                color="neutral"
                variant="outline"
                class="mt-1"
                label="Reintentar"
                @click="emit('retry')"
              />
            </template>
            <p v-else-if="status === 'downloading'" class="text-muted">
              Se descarga una sola vez; después funciona sin conexión.
            </p>
            <!-- The end of it: what was just said. -->
            <p v-else class="heard w-full text-muted" data-listen-heard>
              <bdi>{{ heard || 'Anuncia una cita: «Juan tres, dieciséis», o «…en la NVI».' }}</bdi>
            </p>
          </div>
          <UFormField label="Entrada de sonido" help="Mejor la de la consola de sonido que el micrófono de la computadora.">
            <USelect
              v-model="device"
              class="w-full"
              :items="[{ value: DEFAULT_DEVICE, label: 'La de la computadora' }, ...devices.map(d => ({ value: d.id, label: d.label }))]"
            />
          </UFormField>
          <USwitch
            v-model="follow"
            label="Pasar las diapositivas al leer"
            description="Mientras se lee la cita que está al aire, sus diapositivas avanzan solas."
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
          <UButton
            color="neutral"
            variant="outline"
            icon="i-tabler-ear-off"
            label="Dejar de escuchar"
            class="self-start"
            data-listen-off
            @click="open = false; emit('stop')"
          >
            <template #trailing>
              <UKbd value="E" size="sm" class="kbd-hint" />
            </template>
          </UButton>
        </div>
      </template>
    </UPopover>
  </div>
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
