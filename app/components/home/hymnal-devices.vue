<script setup lang="ts">
// The hymnal on the phone and on the computer: what each one does best, and
// how it looks there (drawn, not a screenshot: always the light theme).
const TITLE = "Jubilosos, te adoramos";
const FOUND = "como se abre al sol";
const LINES = [
  "Jubilosos, te adoramos,",
  "Dios de gloria y salvador;",
  "nuestras vidas te entregamos,",
  "como se abre al sol la flor.",
  "Ahuyenta nuestros males",
  "y tristezas, oh Señor;",
  "danos bienes celestiales;",
  "llénanos de gozo y luz.",
] as const;
</script>

<template>
  <div class="devices">
    <article class="device">
      <div>
        <h3 class="device__title">
          En el teléfono
        </h3>
        <ul>
          <li><b>Desliza</b> y pasas al himno anterior o al siguiente.</li>
          <li><b>Ir al himno:</b> escribe el número que anunciaron y llegas directo.</li>
          <li><b>Un toque en «Aa»</b> y la letra crece, sin salir del himno.</li>
        </ul>
      </div>
      <div class="phone" role="img" aria-label="Un himno abierto en el teléfono">
        <div class="phone__screen" aria-hidden="true">
          <div class="flex items-center justify-between px-5 pt-6 text-[#5e46d6]">
            <span class="text-[0.9375rem] font-semibold">Himno 17</span>
            <span class="flex items-center gap-4">
              <span class="font-(family-name:--font-brand) text-lg font-semibold">Aa</span>
              <UIcon name="i-tabler-heart-filled" class="size-5" />
            </span>
          </div>
          <div class="sheet flex-1 px-5 pt-3.5">
            <p class="sheet__title whitespace-nowrap">
              {{ TITLE }}
            </p>
            <p class="text-[0.9375rem]/[1.6]">
              <template v-for="line in LINES" :key="line">
                {{ line }}<br>
              </template>
            </p>
          </div>
          <div class="flex justify-center pb-4.5">
            <span class="inline-flex h-11 items-center rounded-full bg-[#5e46d6] px-5 text-[0.9375rem] font-semibold text-white">Ir al himno</span>
          </div>
        </div>
      </div>
    </article>

    <article class="device">
      <div>
        <h3 class="device__title">
          En la computadora
        </h3>
        <ul>
          <li><b>La letra, al lado:</b> recorre los resultados y lee cada himno sin abrirlo.</li>
          <li>
            <b>Sin soltar el teclado:</b> <kbd>/</kbd> busca, <kbd>G</kbd> va a un número y
            <span class="whitespace-nowrap"><kbd>←</kbd> <kbd>→</kbd></span> cambian de himno.
          </li>
          <li><b>«Proyectar himno»</b> lo lleva a la pantalla, estrofa por estrofa.</li>
        </ul>
      </div>
      <div class="laptop" role="img" aria-label="La búsqueda en la computadora, con los resultados a la izquierda y la letra a la derecha">
        <div class="laptop__screen" aria-hidden="true">
          <div class="flex h-11 shrink-0 items-center gap-2.5 rounded-full bg-[#f3f0fc] px-4">
            <UIcon name="i-tabler-search" class="size-5 text-[#5e46d6]" />
            {{ FOUND }}
          </div>
          <div class="laptop__cols">
            <div class="flex items-baseline gap-3 self-start rounded-[0.625rem] bg-[#e4defb] px-3 py-2.5">
              <span class="w-7 shrink-0 font-(family-name:--font-brand) text-[1.0625rem] font-bold text-[#5e46d6]">17</span>
              <span class="min-w-0 text-sm/[1.4]">
                <b class="font-semibold">{{ TITLE }}</b><br>
                <span class="text-[#55516a]">«<mark>{{ FOUND }}</mark> la flor»</span>
              </span>
            </div>
            <div class="sheet laptop__lyric">
              <p class="sheet__title">
                {{ TITLE }}
              </p>
              <p class="text-sm/[1.65]">
                <template v-for="line in LINES" :key="line">
                  <template v-if="line.startsWith(FOUND)">
                    <mark>{{ FOUND }}</mark>{{ line.slice(FOUND.length) }}
                  </template>
                  <template v-else>
                    {{ line }}
                  </template>
                  <br>
                </template>
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.devices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 26.25rem), 1fr));
  gap: 1.125rem;
}
.device {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 2rem;
  min-width: 0;
  overflow: hidden;
  padding: 1.875rem 1.875rem 0;
  border: 1px solid var(--home-line);
  border-radius: 1.5rem;
  background: var(--home-card);
}
@media (max-width: 639px) {
  .device {
    padding-inline: 1.25rem;
  }
}
.device__title {
  margin-bottom: 1rem;
  font-family: var(--font-brand);
  font-weight: 700;
  font-size: 1.75rem;
  line-height: 1.2;
  color: var(--home-ink);
}
.device li {
  padding-block: 0.75rem;
  border-top: 1px solid var(--home-line);
  font-size: 1.0625rem;
  line-height: 1.5;
  color: var(--home-soft);
}
.device li b {
  font-weight: 600;
  color: var(--home-ink);
}
.device kbd {
  padding: 0.125rem 0.4375rem;
  border: 1px solid var(--home-line);
  border-radius: 0.375rem;
  background: var(--home-tint);
  font: 600 0.875rem var(--font-display);
  color: var(--home-ink);
}
.phone,
.laptop {
  margin-bottom: -1px;
  background: #0d0a1a;
}
.phone {
  width: 17.875rem;
  max-width: 100%;
  margin-inline: auto;
  padding: 0.5rem 0.5rem 0;
  border-radius: 2.5rem 2.5rem 0 0;
}
.phone__screen,
.laptop__screen {
  display: flex;
  flex-direction: column;
  height: 25rem;
  overflow: hidden;
  background: #fff;
  color: #17142b;
}
.phone__screen {
  border-radius: 2rem 2rem 0 0;
}
.laptop {
  padding: 0.5rem 0.5rem 0;
  border-radius: 1.125rem 1.125rem 0 0;
}
.laptop__screen {
  gap: 0.875rem;
  padding: 1.125rem;
  border-radius: 0.6875rem 0.6875rem 0 0;
}
.laptop__cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
  gap: 0.875rem;
}
.laptop__lyric {
  padding-inline-start: 0.875rem;
  border-inline-start: 1px solid #e6e3ef;
}
@media (max-width: 560px) {
  .laptop__cols {
    grid-template-columns: minmax(0, 1fr);
  }
  .laptop__lyric {
    padding-inline-start: 0.75rem;
    border: 0;
  }
}
.sheet {
  font-family: var(--font-brand);
  color: #26223a;
}
.sheet__title {
  margin-bottom: 0.7rem;
  font-weight: 700;
  font-size: 1.2rem;
  line-height: 1.2;
  color: #17142b;
}
mark {
  border-radius: 3px;
  background: #cfc5f8;
  color: #17142b;
}
</style>
