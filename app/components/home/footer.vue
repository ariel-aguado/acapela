<script setup lang="ts">
// The footer of the pages that present Acapela (home and /android). Its
// styles are in assets/css/site.css, which those pages load.
const { native, ios } = usePlatform();
const { shareApp } = useShareApp();
const { openHymnal } = useOpenHymnal();
// The APK: not inside it, and never on an iPhone (there is none for it).
const offersAndroid = !native && !ios;
</script>

<template>
  <footer class="foot">
    <div class="home__wrap foot__grid">
      <div class="foot__brand">
        <HomeLogo />
        <p class="mt-3 max-w-[19em] text-[1.0625rem]/[1.55] text-[#cfc9e4]">
          La adoración y la alabanza, en cada pantalla.
        </p>
      </div>
      <nav aria-labelledby="foot-culto">
        <h2 id="foot-culto">
          Culto
        </h2>
        <ul>
          <li>
            <NuxtLink to="/culto">
              Preparar el culto
            </NuxtLink>
          </li>
          <li v-if="offersAndroid">
            <NuxtLink to="/android">
              App para Android
            </NuxtLink>
          </li>
        </ul>
      </nav>
      <nav aria-labelledby="foot-himnario">
        <h2 id="foot-himnario">
          Himnario
        </h2>
        <ul>
          <li>
            <button type="button" @click="openHymnal">
              Abrir el himnario
            </button>
          </li>
          <li>
            <NuxtLink to="/search">
              Buscar un himno
            </NuxtLink>
          </li>
          <li>
            <NuxtLink to="/favorites">
              Favoritos
            </NuxtLink>
          </li>
        </ul>
      </nav>
      <nav aria-labelledby="foot-acapela">
        <h2 id="foot-acapela">
          Acapela
        </h2>
        <ul>
          <li>
            <NuxtLink to="/guia">
              Guía
            </NuxtLink>
          </li>
          <li>
            <NuxtLink to="/about">
              Acerca de
            </NuxtLink>
          </li>
          <li>
            <button type="button" @click="shareApp">
              Compartir Acapela
            </button>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
</template>
