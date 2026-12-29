<script setup lang="ts">
// Six screens of a service, on the backgrounds Acapela brings.
const SCREENS = [
  {
    part: "Bienvenida",
    image: "bienvenida-ventana",
    lines: ["Nos alegra verte hoy"],
    note: "Domingo, 10:00",
    at: "left",
  },
  {
    part: "Himno",
    image: "bienvenida-amanecer",
    lines: ["Dios en tres personas,", "bendita Trinidad"],
    note: "Himno 306",
    at: "top",
  },
  {
    part: "Lectura",
    image: "palabra-lampara",
    lines: ["Lámpara es a mis pies", "tu palabra"],
    note: "Salmos 119:105",
    at: "right",
  },
  {
    part: "Sermón",
    image: "predica-monte",
    lines: ["El Sermón del monte"],
    note: "Mateo 5",
    at: "top",
  },
  {
    part: "Santa Cena",
    image: "cena-pan-partido",
    lines: ["Haced esto en", "memoria de mí"],
    note: "Lucas 22:19",
    at: "left",
  },
  {
    part: "Ofrenda",
    image: "ofrenda-trigo-dorado",
    lines: ["Dios ama al", "dador alegre"],
    note: "2 Corintios 9:7",
    at: "top",
  },
] as const;
</script>

<template>
  <div class="screens">
    <figure v-for="s in SCREENS" :key="s.part" class="min-w-0 flex flex-col gap-3">
      <div class="screen">
        <img
          :src="`/img/culto/fondos/${s.image}.webp`"
          alt=""
          loading="lazy"
          decoding="async"
          class="absolute inset-0 size-full object-cover"
        >
        <div class="screen__text" :class="`screen__text--${s.at}`">
          <span class="screen__title">
            <template v-for="(line, i) in s.lines" :key="line"><br v-if="i">{{ line }}</template>
          </span>
          <span class="text-sm text-[#f1ecff]">{{ s.note }}</span>
        </div>
      </div>
      <figcaption class="text-[1.0625rem] font-semibold text-(--home-ink)">
        {{ s.part }}
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.screens {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
  gap: 2rem 1.5rem;
}
.screen {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 0.875rem;
  background: #17142b;
}
.screen__text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.375rem;
  padding: 1.375rem 1.5rem;
  color: #fff;
}
.screen__text--left {
  align-items: flex-start;
}
.screen__text--right {
  align-items: flex-end;
  text-align: end;
}
.screen__text--top {
  align-items: center;
  justify-content: flex-start;
  text-align: center;
}
.screen__title {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.375rem;
  line-height: 1.2;
}
</style>
