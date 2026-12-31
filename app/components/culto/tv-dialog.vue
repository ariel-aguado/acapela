<script setup lang="ts">
import { roomUrl, siteOrigin } from "~/utils/culto/relay";

// Projecting on a smart TV (or any screen with a browser) from the device
// that leads the service, a phone included: the TV opens acapela.app/tv and
// types the room's code; then it shows what is on air, as the
// congregation's phones follow it. This device stays the console.
const props = defineProps<{ code: string | null }>();
const open = defineModel<boolean>("open", { required: true });

const tvHost = computed(() => import.meta.client
  ? `${new URL(siteOrigin()).host}/tv`
  : "acapela.app/tv");
const directLink = computed(() => props.code && import.meta.client
  ? `${siteOrigin()}/tv?sala=${props.code}`
  : "");
const { show: toast } = useUndoToast();
async function copy() {
  try {
    await navigator.clipboard.writeText(directLink.value);
    toast("Enlace del televisor copiado.");
  }
  catch {
    toast("No se pudo copiar.");
  }
}
// The phones' link, for the note below.
const phonesLink = computed(() => props.code
  ? roomUrl(props.code).replace(/^https?:\/\//, "")
  : "");
</script>

<template>
  <UModal
    v-model:open="open"
    title="Proyectar en un televisor"
  >
    <template #body>
      <AppDialogAbout>
        Un televisor inteligente con navegador hace de proyector; este dispositivo sigue siendo la consola.
      </AppDialogAbout>
      <div class="flex flex-col gap-5" data-tv-dialog>
        <ol class="flex flex-col gap-4">
          <li class="flex gap-3">
            <span class="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">1</span>
            <p>
              En el televisor, abre el navegador y entra a
              <strong class="font-mono">{{ tvHost }}</strong>
            </p>
          </li>
          <li class="flex gap-3">
            <span class="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">2</span>
            <div class="flex flex-col gap-2">
              <p>Escribe este código con el control remoto:</p>
              <p v-if="code" class="rounded-item bg-elevated px-5 py-3 text-center font-mono text-4xl font-bold tracking-[0.3em]" data-tv-room>
                {{ code }}
              </p>
              <p v-else class="flex items-center gap-2 text-sm text-muted">
                <UIcon name="i-tabler-loader-2" class="size-4 animate-spin" /> Preparando la sala…
              </p>
            </div>
          </li>
          <li class="flex gap-3">
            <span class="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">3</span>
            <p>Pon «Pantalla completa». Lo que pongas al aire aquí aparece en el televisor.</p>
          </li>
        </ol>
        <div v-if="directLink" class="flex flex-wrap items-center gap-2 text-sm">
          <span class="text-muted">¿Lo abres desde otro dispositivo conectado al televisor?</span>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-tabler-copy"
            label="Copiar su enlace"
            @click="copy"
          />
        </div>
        <p class="rounded-item bg-elevated px-4 py-3 text-sm text-muted">
          Llegan los himnos, las lecturas, las diapositivas sueltas, los mensajes y el QR. Las presentaciones en PDF o imágenes y las imágenes propias no viajan: para ellas, conecta el televisor por cable o duplica la pantalla de este dispositivo. Los teléfonos de la congregación siguen el culto en {{ phonesLink || "el enlace de la sala" }}.
        </p>
      </div>
    </template>
  </UModal>
</template>
