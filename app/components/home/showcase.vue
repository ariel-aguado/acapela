<script setup lang="ts">
// What Acapela does in the service, shown: tilted crops of the app itself
// (img/inicio, taken by scripts/brand-assets.mjs --home) and slides on the
// backgrounds it brings.
const SLIDES = [
  [
    {
      image: "bienvenida-ventana",
      lines: ["Nos alegra verte hoy"],
      note: "Domingo, 10:00",
      at: "start",
    },
    {
      image: "predica-monte",
      lines: ["El Sermón del monte"],
      note: "Mateo 5",
      at: "center",
    },
    {
      image: "cena-pan-partido",
      lines: ["Haced esto en", "memoria de mí"],
      note: "Lucas 22:19",
      at: "start",
    },
    {
      image: "anuncios-geometrico",
      lines: ["Escuela dominical"],
      note: "Domingo, 9:00",
      at: "center",
    },
  ],
  [
    {
      image: "oracion-estrellas",
      lines: ["Oremos"],
      note: "Oración",
      at: "center",
    },
    {
      image: "palabra-lampara",
      lines: ["Lámpara es a mis pies", "tu palabra"],
      note: "Salmos 119:105",
      at: "end",
    },
    {
      image: "ofrenda-trigo-dorado",
      lines: ["Dios ama al", "dador alegre"],
      note: "2 Corintios 9:7",
      at: "center",
    },
    {
      image: "bienvenida-amanecer",
      lines: ["Dios en tres personas,", "bendita Trinidad"],
      note: "Himno 306",
      at: "center",
    },
  ],
] as const;

const SLIDE_FEATURES = [
  {
    title: "Diapositivas en minutos",
    text: "Modelos para la predicación, el estudio bíblico, la escuela dominical o los anuncios. Tú solo escribes.",
  },
  {
    title: "Trae lo que ya tienes",
    text: "Importa un PDF, imágenes, Markdown o una página web, y cada página se vuelve una diapositiva.",
  },
  {
    title: "Con la imagen de tu iglesia",
    text: "Tu nombre, tu logo, tus fondos y tu letra en todas las diapositivas del culto.",
  },
] as const;

/** The voice, as bars (px). */
const WAVE = [
  12,
  26,
  40,
  22,
  52,
  34,
  58,
  30,
  44,
  18,
  36,
  14,
] as const;
</script>

<template>
  <div class="cards">
    <article class="card">
      <div class="shot" aria-hidden="true">
        <img
          class="shot__order"
          src="/img/inicio/orden.webp"
          alt=""
          loading="lazy"
          decoding="async"
        >
      </div>
      <div class="card__text">
        <h3>El orden del culto</h3>
        <p>Bienvenida, himnos, lecturas, sermón, Cena y ofrenda, en su lugar. Guárdalo como plantilla y el próximo domingo ya tienes la mitad.</p>
      </div>
    </article>

    <article class="card">
      <div class="shot" aria-hidden="true">
        <img
          class="shot__live"
          src="/img/inicio/vivo.webp"
          alt=""
          loading="lazy"
          decoding="async"
        >
      </div>
      <div class="card__text">
        <h3>Siempre sabes qué sigue</h3>
        <p>La consola te muestra lo que está al aire y lo próximo. La congregación solo ve su pantalla.</p>
      </div>
    </article>

    <div class="card card--wide">
      <div class="shot shot--slides" aria-hidden="true">
        <div class="wall">
          <div v-for="(row, r) in SLIDES" :key="r" class="wall__row">
            <div v-for="s in row" :key="s.image" class="slide">
              <img
                :src="`/img/culto/fondos/${s.image}.webp`"
                alt=""
                loading="lazy"
                decoding="async"
              >
              <div class="slide__text" :class="`slide__text--${s.at}`">
                <span class="slide__title">
                  <template v-for="(line, i) in s.lines" :key="line"><br v-if="i">{{ line }}</template>
                </span>
                <span class="text-[0.8125rem] text-[#f1ecff]">{{ s.note }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <ul class="card__text card__text--three">
        <li v-for="item in SLIDE_FEATURES" :key="item.title">
          <h3>{{ item.title }}</h3>
          <p>{{ item.text }}</p>
        </li>
      </ul>
    </div>

    <article class="card">
      <div class="shot" aria-hidden="true">
        <div class="voice">
          <div class="flex items-center gap-4.5">
            <span class="flex h-14.5 shrink-0 items-center gap-1">
              <span
                v-for="(h, i) in WAVE"
                :key="i"
                class="w-[5px] rounded-full bg-tangerine-300 max-sm:nth-[n+8]:hidden"
                :style="{ height: `${h}px` }"
              />
            </span>
            <span class="font-(family-name:--font-brand) text-base/snug italic sm:text-lg/snug">«Juan, capítulo tres, versículo dieciséis»</span>
          </div>
          <div class="voice__screen">
            <img
              src="/img/culto/fondos/palabra-lampara.webp"
              alt=""
              loading="lazy"
              decoding="async"
            >
            <div class="voice__verse">
              <span class="voice__words">Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito…</span>
              <span class="text-sm text-[#f1ecff]">Juan 3:16 · Reina-Valera 1960</span>
            </div>
          </div>
        </div>
      </div>
      <div class="card__text">
        <h3>Las Escrituras que se muestran por sí mismas</h3>
        <p>Alguien lee la cita en voz alta y Acapela la proyecta. Todo ocurre en tu equipo, sin conexión a internet.</p>
      </div>
    </article>

    <article class="card">
      <div class="shot" aria-hidden="true">
        <img
          class="shot__search"
          src="/img/inicio/buscar.webp"
          alt=""
          loading="lazy"
          decoding="async"
        >
      </div>
      <div class="card__text">
        <h3>El himnario y la Biblia, a mano</h3>
        <p>Busca el himno por número, título o frase. Escribe la cita y el pasaje queda listo en Reina-Valera 1960, NVI, LBLA o DHH.</p>
      </div>
    </article>
  </div>
</template>

<style scoped>
.cards {
  display: grid;
  gap: 1.25rem;
}
.card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--home-line);
  border-radius: 1.5rem;
  background: var(--home-card);
}
.card__text {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 1.625rem 1.75rem 2rem;
}
.card__text--three {
  display: grid;
  gap: 1.75rem 2.5rem;
}
.card__text--three h3 {
  margin-bottom: 0.625rem;
}
.card h3 {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.5rem;
  line-height: 1.2;
  text-wrap: balance;
  color: var(--home-ink);
}
.card p {
  font-size: 1.0625rem;
  line-height: 1.55;
  color: var(--home-soft);
}

/* A window onto the app: what is inside is tilted and cut by its edges. */
.shot {
  position: relative;
  height: 15.625rem;
  margin: 0.75rem 0.75rem 0;
  overflow: hidden;
  border-radius: 0.875rem;
  background: #0b0917;
}
.shot > img {
  position: absolute;
  max-width: none;
  border-radius: 0.875rem;
  box-shadow: 0 0 0 1px #3a3357;
}
.shot > .shot__order {
  top: -2.125rem;
  left: 16%;
  width: 25rem;
  transform: rotate(7deg);
}
.shot > .shot__live {
  top: -1.625rem;
  right: -14.375rem;
  width: 63.75rem;
  transform: rotate(-7deg);
}
.shot > .shot__search {
  top: -2.75rem;
  left: 18%;
  width: 23.75rem;
  transform: rotate(-7deg);
}

.wall {
  position: absolute;
  top: -2.5rem;
  left: -1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.125rem;
  transform: rotate(-6deg);
}
.wall__row {
  display: flex;
  gap: 1.125rem;
}
.wall__row + .wall__row {
  margin-left: -5.625rem;
}
.slide {
  position: relative;
  flex: none;
  width: 13.75rem;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 0.75rem;
  box-shadow: 0 0 0 1px #3a3357;
}
.slide img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.slide__text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  padding: 0.625rem 0.875rem;
  text-align: center;
  color: #fff;
}
.slide__text--start {
  align-items: flex-start;
  text-align: start;
}
.slide__text--end {
  align-items: flex-end;
  text-align: end;
}
.slide__title {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 0.9375rem;
  line-height: 1.2;
}

.voice {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 1.25rem 1.25rem 0;
  color: #fff;
}
.voice__screen {
  position: relative;
  flex: 1;
  overflow: hidden;
  border-radius: 0.875rem 0.875rem 0 0;
  box-shadow: 0 0 0 1px #3a3357;
}
.voice__screen img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.voice__verse {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  text-align: center;
  background: rgb(16 13 32 / 0.4);
}
.voice__words {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: clamp(0.9375rem, 1.5vw, 1.3125rem);
  line-height: 1.35;
}

@media (min-width: 860px) {
  .cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .card--wide {
    grid-column: 1 / -1;
  }
  .card__text--three {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .shot {
    height: 20rem;
  }
  .shot > .shot__live {
    right: -4.375rem;
  }
  .voice {
    gap: 1.125rem;
    padding: 1.625rem 1.75rem 0;
  }
  .voice__verse {
    padding: 0.75rem 1.5rem;
  }
  .slide {
    width: 20rem;
  }
  .slide__text {
    padding: 1rem 1.25rem;
  }
  .slide__title {
    font-size: 1.25rem;
  }
}
</style>
