<script setup lang="ts">
// The same service on every screen of the room: the temple's picture, and
// what each screen does.
const SCREENS = [
  {
    icon: "i-tabler-device-mobile",
    title: "El teléfono como control",
    text: "Escanea un código y pasa las diapositivas desde cualquier lugar del templo, con tus notas a la vista.",
  },
  {
    icon: "i-tabler-users",
    title: "La congregación te sigue",
    text: "Con otro código, cada uno ve en su teléfono el programa, las lecturas y lo que se proyecta.",
  },
  {
    icon: "i-tabler-device-tv",
    title: "Del teléfono al televisor",
    text: "¿No hay computadora? Con la app para Android, el televisor muestra la letra y tú diriges.",
  },
  {
    icon: "i-tabler-bell",
    title: "Avisos sobre la pantalla",
    text: "Una alerta, un pedido de oración o una cuenta regresiva, sin interrumpir lo que se proyecta.",
  },
] as const;
</script>

<template>
  <div class="room">
    <img
      class="room__photo"
      src="/img/inicio/templo.webp"
      width="2240"
      height="1260"
      loading="lazy"
      decoding="async"
      alt="Un templo visto desde la mesa de quien dirige: Hebreos 13:15 en la pantalla grande, en la computadora y en el teléfono a la vez."
    >
    <div class="room__words">
      <h2 id="home-pantallas" class="room__title">
        Un mismo culto en todas las pantallas.
      </h2>
      <p class="text-lg/[1.55] text-[#f4efff]">
        La pantalla grande, la computadora de quien dirige y el teléfono de cada persona, siempre al mismo paso.
      </p>
      <NuxtLink to="/culto" class="pill pill--primary">
        Preparar el culto
      </NuxtLink>
    </div>
    <ul class="room__screens">
      <li v-for="s in SCREENS" :key="s.title" class="room__screen">
        <span class="grid size-11 place-items-center rounded-item bg-iris-500 text-white">
          <UIcon :name="s.icon" class="size-6" />
        </span>
        <div class="flex min-w-0 flex-col gap-2">
          <h3 class="font-(family-name:--font-brand) text-xl/tight font-semibold text-balance text-(--home-ink)">
            {{ s.title }}
          </h3>
          <p class="text-(--home-soft)">
            {{ s.text }}
          </p>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.room {
  position: relative;
  overflow: hidden;
  padding: 0 1.5rem 2rem;
  border: 1px solid var(--home-line);
  border-radius: 1.75rem;
  background: var(--home-card);
}
.room__photo {
  width: calc(100% + 3rem);
  max-width: none;
  height: 15.625rem;
  margin-inline: -1.5rem;
  object-fit: cover;
  object-position: 88% 50%;
  mask-image: linear-gradient(#000 70%, transparent);
}
.room__words {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1.25rem;
}
.room__title {
  font-family: var(--font-brand);
  font-weight: 700;
  font-size: clamp(2rem, 3.6vw, 2.875rem);
  line-height: 1.08;
  letter-spacing: -0.015em;
  text-wrap: balance;
  color: var(--home-ink);
}
.room__screens {
  position: relative;
  display: grid;
  gap: 1.75rem;
  margin-top: 3.5rem;
}
.room__screen {
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr);
  gap: 1rem;
}
@media (min-width: 860px) {
  .room {
    padding: 3.5rem 3rem 3rem;
  }
  /* On the right, fading into the card: the words are at its left and the
     four screens under it. */
  .room__photo {
    position: absolute;
    top: 0;
    right: 0;
    width: 68%;
    height: 30rem;
    margin: 0;
    object-position: 70% 50%;
    mask-image: linear-gradient(90deg, transparent, #000 46%), linear-gradient(#000 62%, transparent);
    mask-composite: intersect;
  }
  .room__words {
    max-width: 26.875rem;
    min-height: 21.25rem;
  }
  .room__screens {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 2rem;
  }
}
@media (min-width: 1100px) {
  .room__screens {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .room__screen {
    display: flex;
    flex-direction: column;
  }
}
</style>
