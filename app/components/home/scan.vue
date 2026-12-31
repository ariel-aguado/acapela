<script setup lang="ts">
// On a computer: the QR that opens acapela.app/android on the phone.
import { qrSvg, siteOrigin } from "~/utils/culto/relay";

const pageQr = computed(() => import.meta.client
  ? qrSvg(`${siteOrigin()}/android`)
  : "");
</script>

<template>
  <div class="scan">
    <!-- eslint-disable vue/no-v-html -- our own QR (uqr) -->
    <div
      class="size-28 shrink-0 overflow-hidden rounded-xl bg-white p-1.5 [&>svg]:size-full"
      role="img"
      aria-label="Código QR que abre acapela.app/android en el teléfono"
      v-html="pageQr"
    />
    <!-- eslint-enable vue/no-v-html -->
    <div class="flex flex-col gap-1.5">
      <p class="text-xl font-semibold">
        Escanéalo con tu teléfono
      </p>
      <p class="max-w-[17em] text-[#dcd6f0]">
        Abre esta página en tu Android, con el botón para descargar.
      </p>
    </div>
  </div>
</template>

<style scoped>
.scan {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 1rem 1.5rem 1rem 1rem;
  border: 1px solid rgb(255 255 255 / 0.18);
  border-radius: 1.5rem;
  background: rgb(23 20 43 / 0.5);
  text-align: start;
}
</style>
