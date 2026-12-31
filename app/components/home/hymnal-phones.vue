<script setup lang="ts">
// The hymnal on the phone, in three real screens (img/inicio, taken by
// scripts/brand-assets.mjs --home). On a phone they are passed sideways.
const PHONES = [
  { image: "buscar", alt: "La búsqueda de «gracia»: 33 himnos, por título y por letra." },
  { image: "leer", alt: "Un himno abierto, con el coro resaltado." },
  { image: "letra", alt: "Los ajustes de tamaño, interlineado y margen de la letra." },
] as const;
</script>

<template>
  <div class="glow">
    <div
      class="phones"
      role="group"
      aria-label="El himnario en el teléfono"
      tabindex="0"
    >
      <div v-for="p in PHONES" :key="p.image" class="phone">
        <img
          :src="`/img/inicio/${p.image}.webp`"
          :alt="p.alt"
          width="780"
          height="1600"
          loading="lazy"
          decoding="async"
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
.glow {
  background: radial-gradient(40rem 18.75rem at 50% 46%, rgb(110 86 226 / 0.36), transparent 70%);
}
/* Their lower part fades out: the list goes on. */
.phones {
  display: flex;
  gap: 2.25rem;
  height: 29.375rem;
  max-width: 72.5rem;
  margin-inline: auto;
  padding: 0.25rem 1.5rem 0;
  overflow: auto hidden;
  scrollbar-width: none;
  mask-image: linear-gradient(#000 80%, transparent);
}
.phones::-webkit-scrollbar {
  display: none;
}
.phones:focus-visible {
  outline: 3px solid #9583ea;
  outline-offset: -3px;
}
.phone {
  flex: none;
  align-self: flex-start;
  width: 15rem;
  padding: 0.5625rem;
  border-radius: 2.75rem;
  background: #0b0917;
  box-shadow: 0 0 0 1.5px #4a4270;
}
.phone img {
  width: 100%;
  height: auto;
  border-radius: 2.1875rem;
}
@media (min-width: 1024px) {
  .phones {
    justify-content: center;
    height: 32.5rem;
  }
  .phone {
    width: 18.75rem;
  }
  .phone:not(:nth-child(2)) {
    margin-top: 3.5rem;
  }
}
</style>
