<script setup lang="ts">
import { copyQrImage, downloadQr, whatsappUrl } from "~/utils/culto/share-link";

// The service's link, ready to pass on: by WhatsApp (the message already
// written), through the phone's share sheet, copied (the link or the whole
// message); and its QR, to scan from this screen, copy as an image or save.
// Used where the church shares it (the editor's «Compartir», the live
// console) and on the phone following the service, to send it to someone
// else who opens it without scanning anything.
const props = withDefaults(defineProps<{
  /** The link (the program travels in it). */
  url: string;
  /** The message for a chat: a line about the service and the link. */
  message: string;
  /** For the share sheet. */
  title: string;
  /** The QR (SVG markup); none: no QR. */
  qr?: string;
  /** What the QR opens, written under it. */
  qrUrl?: string;
  /** File name when the QR is saved. */
  qrName?: string;
  /** Only the link, copying it and WhatsApp, as icons on one line; without a
   * link yet, the same line waits for it. */
  compact?: boolean;
}>(), {
  qr: "",
  qrUrl: "",
  qrName: "programa-del-culto-qr.png",
});

const { show: toast } = useUndoToast();

const canShare = ref(false);
onMounted(() => {
  canShare.value = typeof navigator.share === "function";
});

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
    return true;
  }
  catch {
    toast("No se pudo copiar. Selecciona el enlace y cópialo a mano.");
    return false;
  }
}

/** The link was just copied: its button says so for a moment. */
const copied = refAutoReset(false, 2000);
async function copyLink() {
  copied.value = await copy(props.url, "Enlace copiado.");
}

async function share() {
  try {
    await navigator.share({ title: props.title, text: props.message });
  }
  catch (err) {
    if (!(err instanceof Error && err.name === "AbortError"))
      copy(props.message, "Mensaje copiado. Pégalo donde quieras compartirlo.");
  }
}

async function copyQr() {
  if (await copyQrImage(props.qr)) {
    toast("Código QR copiado: pégalo en el chat o en un documento.");
  }
  else {
    await downloadQr(props.qr, props.qrName);
    toast("Este navegador no copia imágenes: se descargó el código QR.");
  }
}
</script>

<template>
  <div v-if="compact" class="flex items-center gap-2" data-link-share>
    <UInput
      :model-value="url"
      readonly
      size="lg"
      class="min-w-0 flex-1"
      icon="i-tabler-link"
      :loading="!url"
      placeholder="Preparando el enlace…"
      aria-label="Enlace del programa"
      data-program-link
      @focus="($event.target as HTMLInputElement).select()"
    />
    <UButton
      color="neutral"
      variant="outline"
      size="lg"
      square
      :icon="copied ? 'i-tabler-check' : 'i-tabler-copy'"
      :disabled="!url"
      aria-label="Copiar el enlace"
      title="Copiar el enlace"
      data-share-copy
      @click="copyLink"
    />
    <UButton
      size="lg"
      square
      icon="i-tabler-brand-whatsapp"
      class="bg-[#1fa855] text-white hover:bg-[#1a9049] active:bg-[#1a9049]"
      :disabled="!url"
      :to="url ? whatsappUrl(message) : undefined"
      target="_blank"
      rel="noopener"
      aria-label="Enviar por WhatsApp"
      title="Enviar por WhatsApp"
      data-share-whatsapp
    />
  </div>
  <div v-else class="flex flex-col gap-3" data-link-share>
    <div class="flex items-center gap-2">
      <UInput
        :model-value="url"
        readonly
        class="min-w-0 flex-1"
        icon="i-tabler-link"
        aria-label="Enlace del programa"
        data-program-link
        @focus="($event.target as HTMLInputElement).select()"
      />
      <UButton
        color="neutral"
        variant="outline"
        icon="i-tabler-copy"
        label="Copiar"
        data-share-copy
        @click="copy(url, 'Enlace copiado.')"
      />
    </div>
    <div class="flex flex-wrap gap-2">
      <UButton
        icon="i-tabler-brand-whatsapp"
        label="Enviar por WhatsApp"
        class="bg-[#1fa855] text-white hover:bg-[#1a9049] active:bg-[#1a9049]"
        :to="whatsappUrl(message)"
        target="_blank"
        rel="noopener"
        data-share-whatsapp
      />
      <UButton
        v-if="canShare"
        color="neutral"
        variant="outline"
        icon="i-tabler-share"
        label="Compartir…"
        @click="share"
      />
      <UButton
        color="neutral"
        variant="outline"
        icon="i-tabler-message-share"
        label="Copiar mensaje"
        @click="copy(message, 'Mensaje copiado. Pégalo en el grupo de la iglesia.')"
      />
      <slot name="actions" />
    </div>

    <!-- On a phone, large: to be scanned from its screen. -->
    <div v-if="qr" class="flex flex-col items-center gap-4 rounded-item p-3 text-center ring-1 ring-default sm:flex-row sm:text-start">
      <div
        class="link-share-qr size-52 shrink-0 overflow-hidden rounded-tile bg-white sm:size-32"
        role="img"
        :aria-label="`Código QR: ${qrUrl || url}`"
        data-program-qr
        v-html="qr"
      />
      <div class="flex min-w-0 flex-col gap-1.5 text-sm">
        <slot name="qr" />
        <p v-if="qrUrl" class="truncate font-mono text-xs text-muted">
          {{ qrUrl.replace(/^https?:\/\//, "") }}
        </p>
        <div class="flex flex-wrap justify-center gap-1.5 sm:justify-start">
          <UButton
            color="neutral"
            variant="soft"
            size="sm"
            icon="i-tabler-copy"
            label="Copiar QR"
            data-share-qr-copy
            @click="copyQr"
          />
          <UButton
            color="neutral"
            variant="soft"
            size="sm"
            icon="i-tabler-download"
            label="Descargar"
            data-share-qr-download
            @click="downloadQr(qr, qrName)"
          />
          <UButton
            v-if="qrUrl"
            color="neutral"
            variant="soft"
            size="sm"
            icon="i-tabler-link"
            label="Copiar enlace corto"
            @click="copy(qrUrl, 'Enlace corto copiado.')"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.link-share-qr :deep(svg) {
  width: 100%;
  height: 100%;
}
</style>
