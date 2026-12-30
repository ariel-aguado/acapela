<script setup lang="ts">
import { cultoWhen } from "~/stores/culto";
import { roomUrl } from "~/utils/culto/relay";

// «Compartir con la congregación»: the service as a link for the church's
// group, to copy or send by WhatsApp, and nothing else. It opens the program
// on any phone, read-only, to follow the service; the readings travel with
// their text; notes, messages and images stay here. The link also names the
// service's room, so the phones follow the screen live once the service
// starts; the room's QR is shown from the live console («Mostrar el código
// QR»). Built when the dialog opens.
const open = defineModel<boolean>("open", { required: true });

const culto = useCultoStore();
const { current } = storeToRefs(culto);
const programShare = useProgramShare();

const url = ref("");
/** Whether the room got the program (then its QR works). */
const relay = ref<"pending" | "ok" | "failed">("pending");
const failed = ref<string[]>([]);
const error = ref("");

async function build() {
  const c = current.value;
  if (!c)
    return;
  error.value = "";
  failed.value = [];
  url.value = "";
  relay.value = "pending";
  try {
    const { encoded, failed: missing } = await programShare.build(c);
    failed.value = missing;
    const room = programShare.roomFor(c.id);
    url.value = `${roomUrl(room.code)}#${encoded}`;
    // The full link works even without the relay; the QR needs it.
    programShare.publish(c.id, encoded, c.updatedAt)
      .then(({ room: kept }) => {
        if (kept.code !== room.code)
          url.value = `${roomUrl(kept.code)}#${encoded}`;
        relay.value = "ok";
      })
      .catch(() => (relay.value = "failed"));
  }
  catch (err) {
    error.value = err instanceof Error
      ? err.message
      : String(err);
  }
}

watch(open, (value) => {
  if (value)
    build();
}, { immediate: true });

const message = computed(() => current.value
  ? `Programa del culto: ${current.value.title} · ${cultoWhen(current.value)}.\nÁbrelo en el teléfono para seguir el culto:\n${url.value}`
  : url.value);
</script>

<template>
  <UModal
    v-model:open="open"
    title="Compartir con la congregación"
    :ui="{ content: 'h-auto' }"
  >
    <template #body>
      <AppDialogAbout>
        Un enlace para el grupo de la iglesia: abre el programa del culto en cualquier teléfono, sin instalar nada, para seguirlo mientras se proyecta.
      </AppDialogAbout>
      <p v-if="error" class="text-sm text-error" role="alert">
        No se pudo preparar el enlace: {{ error }}
      </p>
      <CultoLinkShare
        v-else
        compact
        :url="url"
        :message="message"
        :title="current?.title ?? 'Programa del culto'"
        :data-relay="relay"
      />
      <!-- Only when something is missing from what is sent. -->
      <p v-if="failed.length" class="mt-3 text-sm text-warning">
        No se pudo leer {{ failed.map(f => `«${f}»`).join(", ") }}: en el teléfono aparecerá solo la cita.
      </p>
    </template>
  </UModal>
</template>
