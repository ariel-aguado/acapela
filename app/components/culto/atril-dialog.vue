<script setup lang="ts">
import { qrSvg } from "~/utils/culto/relay";

// «Conectar con SúperBiblia»: whoever preaches presents the sermon in
// SúperBiblia, and it passes the slides of the «Sermón» section here. The
// QR carries a key (whoever has it can show the sermon's screens), so it is
// shown here and never on the projector. A new code unpairs the lectern.
const props = withDefaults(defineProps<{
  /** The pairing link (with its key), or empty while it is prepared. */
  url: string;
  /** The lectern was heard from recently. */
  connected: boolean;
  /** The relay could not be reached. */
  failed: boolean;
  /** The operator took control: the lectern's requests are not followed. */
  paused: boolean;
  /** The «Sermón» section's elements. */
  items: string[];
  screens: number;
  /**
   * From the live console (default). From the editor, before the service:
   * the lectern can tie its screens already; the slides change once live.
   */
  live?: boolean;
}>(), { live: true });
const emit = defineEmits<{ rotate: []; togglePaused: [] }>();
const open = defineModel<boolean>("open", { required: true });

const svg = computed(() => props.url
  ? qrSvg(props.url)
  : "");

const copied = ref(false);
async function copy() {
  try {
    await navigator.clipboard.writeText(props.url);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  }
  catch {}
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Conectar con SúperBiblia"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <AppDialogAbout>
        Quien predica presenta el sermón en SúperBiblia y pasa desde allí las diapositivas de la sección «Sermón».
      </AppDialogAbout>
      <div v-if="!items.length" class="rounded-tile bg-warning/10 px-3 py-3 text-sm" data-atril-empty>
        Este culto no tiene una sección «Sermón». Agrupa en una sección «Sermón» las diapositivas de la predicación: SúperBiblia solo puede pasar esas.
      </div>
      <div v-else class="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div
          class="atril-qr mx-auto size-48 shrink-0 overflow-hidden rounded-item bg-white p-1"
          role="img"
          aria-label="Código QR para conectar SúperBiblia"
          data-atril-qr
          :data-atril-link="url || undefined"
        >
          <div v-if="svg" class="size-full" v-html="svg" />
          <div v-else class="grid size-full place-items-center">
            <UIcon name="i-tabler-loader-2" class="size-8 animate-spin text-primary" />
          </div>
        </div>
        <div class="flex min-w-0 flex-col gap-3 text-sm">
          <ol class="list-decimal space-y-1 ps-5">
            <li>En el equipo donde se predica, escanea el código o abre el enlace.</li>
            <li>En SúperBiblia, abre el sermón y toca «Presentar».</li>
            <li>En «Pantallas», elige en qué pantalla va cada diapositiva.</li>
          </ol>
          <p class="text-muted">
            Sección «Sermón»: {{ items.join(", ") }} · {{ screens }} {{ screens === 1 ? "diapositiva" : "diapositivas" }}.
          </p>
          <p
            class="inline-flex items-center gap-2 font-semibold"
            :class="connected ? (paused ? 'text-warning' : 'text-success') : failed ? 'text-warning' : 'text-muted'"
            role="status"
            data-atril-status
          >
            <span class="size-2.5 rounded-full" :class="connected ? (paused ? 'bg-warning' : 'bg-success') : failed ? 'bg-warning' : 'bg-inverted/30'" />
            {{ connected ? (!live ? "SúperBiblia conectado" : paused ? "SúperBiblia conectado · el control es tuyo" : "SúperBiblia lleva el sermón") : failed ? "Sin conexión con el servidor de salas" : "Esperando a SúperBiblia…" }}
          </p>
          <p v-if="!live" class="rounded-tile bg-primary/10 px-3 py-2 text-xs" data-atril-before>
            Quien predica ya puede elegir en qué pantalla va cada diapositiva. Las diapositivas pasan cuando inicies el culto: el mismo código sigue sirviendo.
          </p>
          <p v-else class="rounded-tile bg-warning/10 px-3 py-2 text-xs">
            Mientras se presenta, lo que pide SúperBiblia tiene precedencia, aunque estés en otro elemento. «Negro» y «Logo» siguen siendo tuyos.
          </p>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-tabler-refresh"
            label="Código nuevo (desconecta SúperBiblia)"
            :disabled="!items.length"
            @click="emit('rotate')"
          />
          <UButton
            color="neutral"
            variant="ghost"
            :icon="copied ? 'i-tabler-check' : 'i-tabler-copy'"
            :label="copied ? 'Copiado' : 'Copiar enlace'"
            :disabled="!url || !items.length"
            @click="copy"
          />
        </div>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="items.length && live"
            :color="paused ? 'primary' : 'neutral'"
            :variant="paused ? 'solid' : 'outline'"
            :icon="paused ? 'i-tabler-player-play' : 'i-tabler-hand-stop'"
            :label="paused ? 'Devolver el control' : 'Tomar el control'"
            data-atril-pause
            @click="emit('togglePaused')"
          />
          <UButton label="Listo" @click="open = false" />
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.atril-qr :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
