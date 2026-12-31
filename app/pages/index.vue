<script lang="ts" setup>
// Home, reached from the logo (as in Superbiblia), never from the bottom
// menu. It says what Acapela is, for whoever arrives: one line, two buttons
// (the service and the hymnal) and what each one does. It has its own top
// bar instead of the app's (layouts/default.vue), with a menu of its sections. On the phone, whoever
// already uses it finds theirs first, under the buttons: the hymns they were singing.
const songStore = useSongStore();
const { songs, currentSong, recentSongIds } = storeToRefs(songStore);
const { currentId } = storeToRefs(useSongbookStore());
const { canInstall, showBanner, install, isInstalled } = usePwaInstall();
const platform = usePlatform();
/** The hymn they were singing (none on a first visit). */
const lastSong = computed(() => (currentId.value && recentSongIds.value.length
  ? currentSong.value
  : null));
const recents = computed(() =>
  recentSongIds.value
    .map(id => songs.value[id - 1])
    .filter((s): s is NonNullable<typeof s> => !!s && s.songId !== lastSong.value?.songId)
    .slice(0, 6),
);

const { openHymnal } = useOpenHymnal();

// The page's sections. On a computer they are in the bar; on a phone or
// tablet, in the menu. The service goes with them as text, not as a button,
// in the primary colour.
const SECTIONS = [
  { id: "culto", label: "El culto" },
  { id: "pantallas", label: "Las pantallas" },
  { id: "himnario", label: "El himnario" },
] as const;
const menuOpen = ref(false);
const bar = useTemplateRef<HTMLElement>("bar");
const menuButton = useTemplateRef<HTMLButtonElement>("menuButton");
onClickOutside(bar, () => {
  menuOpen.value = false;
});
onKeyStroke("Escape", () => {
  if (!menuOpen.value)
    return;
  menuOpen.value = false;
  menuButton.value?.focus();
});
function goToSection(id: string) {
  menuOpen.value = false;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({
    behavior: still ? "auto" : "smooth",
  });
}

// The browser's own install (on Android, once the floating banner, which
// says the same, was closed); on an iPhone or iPad, Safari has no install
// button, so the two steps are shown.
const offersInstall = computed(() => canInstall.value && !isInstalled.value && !platform.ios && !(platform.android && showBanner.value));
const offersIosInstall = platform.ios && !platform.standalone;

const HIMNARIO = [
  {
    title: "Busca como lo recuerdes",
    text: "Por número, por una palabra del título o por una frase, aunque no pongas tildes. Si está en otro himnario, te dice en cuál.",
  },
  {
    title: "El himnario de tu iglesia",
    text: "Elige con cuál cantas y cambia cuando quieras. Cada uno guarda sus favoritos y el último himno que abriste.",
  },
  {
    title: "Letra a tu medida",
    text: "Tamaño, interlineado, margen y seis tipos de letra, con tema claro u oscuro.",
  },
  {
    title: "De favoritos al culto",
    text: "Toca el corazón, ordénalos a tu gusto y agrega varios juntos al orden del domingo.",
  },
  {
    title: "Proyecta sin preparar nada",
    text: "¿Pidieron un himno de improviso? Ábrelo y llévalo a la pantalla al momento.",
  },
  {
    title: "Vuelve a lo último",
    text: "Los himnos que abriste y lo que buscaste te esperan, para no empezar de cero.",
  },
] as const;
</script>

<template>
  <div class="home home--night h-dvh overflow-y-auto">
    <!-- ===================== Hero ===================== -->
    <header class="hero front">
      <div ref="bar" class="hero__bar">
        <div class="home__wrap hero__row">
          <HomeLogo />
          <nav class="hidden items-center gap-6 whitespace-nowrap text-sm font-medium min-[70rem]:gap-8 min-[70rem]:text-base lg:flex" aria-label="Secciones" data-home-sections>
            <a
              v-for="item in SECTIONS"
              :key="item.id"
              :href="`#${item.id}`"
              class="hero__link"
              @click.prevent="goToSection(item.id)"
            >{{ item.label }}</a>
            <NuxtLink to="/guia" class="hero__link">
              Guía
            </NuxtLink>
          </nav>
          <div class="hidden items-center justify-end gap-6 whitespace-nowrap text-sm font-medium min-[70rem]:gap-8 min-[70rem]:text-base lg:flex" data-home-actions>
            <NuxtLink to="/culto" class="hero__link hero__link--primary">
              Preparar el culto
            </NuxtLink>
          </div>
          <button
            ref="menuButton"
            type="button"
            class="hero__menu-button"
            :aria-expanded="menuOpen"
            aria-controls="home-menu"
            :aria-label="menuOpen ? 'Cerrar el menú' : 'Abrir el menú'"
            data-home-menu-button
            @click="menuOpen = !menuOpen"
          >
            <UIcon :name="menuOpen ? 'i-tabler-x' : 'i-tabler-menu-2'" class="size-6.5" />
          </button>
        </div>
        <nav
          v-show="menuOpen"
          id="home-menu"
          class="hero__menu"
          aria-label="Menú"
        >
          <a
            v-for="item in SECTIONS"
            :key="item.id"
            :href="`#${item.id}`"
            @click.prevent="goToSection(item.id)"
          >{{ item.label }}</a>
          <NuxtLink to="/guia">
            Guía
          </NuxtLink>
          <button type="button" @click="openHymnal">
            Abrir el himnario
          </button>
          <NuxtLink to="/culto" class="hero__link--primary">
            Preparar el culto
          </NuxtLink>
        </nav>
      </div>

      <div class="home__wrap front__inner">
        <h1 id="home-title" class="front__title">
          Comparte la adoración en cada pantalla.
        </h1>
        <p class="max-w-[31em] text-xl/normal text-[#f4efff]">
          Cánticos espirituales, pasajes bíblicos y diapositivas de sermones en tus pantallas.
        </p>
        <div class="flex flex-wrap justify-center gap-3">
          <NuxtLink to="/culto" class="pill pill--primary" data-home-culto>
            Preparar el culto
          </NuxtLink>
          <button
            type="button"
            class="pill pill--outline"
            data-home-hymnal
            @click="openHymnal"
          >
            Abrir el himnario
          </button>
        </div>
        <p class="text-(--home-soft)">
          Gratis, sin cuentas y desde cualquier dispositivo.
        </p>

        <!-- Phone: what is already theirs. -->
        <section v-if="lastSong" class="flex w-full min-w-0 flex-col gap-3 pt-4 lg:hidden" aria-label="Lo tuyo">
          <button
            type="button"
            class="mine"
            data-home-continue
            @click="openHymnal"
          >
            <span class="mine__icon text-lg font-bold tabular-nums">{{ lastSong.songId }}</span>
            <span class="flex min-w-0 flex-1 flex-col text-start">
              <span class="text-sm font-semibold text-[#b9aeff]">Seguir cantando</span>
              <span class="truncate text-lg font-semibold">{{ lastSong.title }}</span>
            </span>
            <UIcon name="i-tabler-chevron-right" class="size-5 shrink-0 text-[#cfc9e4]" />
          </button>

          <ul
            v-if="recents.length"
            v-scroll-fade-x
            class="recents -mx-6 flex gap-2 overflow-x-auto px-6"
            aria-label="Últimos himnos"
          >
            <li v-for="song in recents" :key="song.songId" class="shrink-0">
              <button type="button" class="recent" @click="songStore.navigateToSong(song.songId)">
                <b class="tabular-nums text-[#b9aeff]">{{ song.songId }}</b>
                <span class="max-w-40 truncate">{{ song.title }}</span>
              </button>
            </li>
          </ul>
        </section>

        <div class="front__app">
          <img
            src="/img/inicio/culto.webp"
            width="2160"
            height="1290"
            fetchpriority="high"
            alt="El culto del domingo en Acapela: el orden a la izquierda, la pantalla de bienvenida al centro y sus ajustes a la derecha."
          >
        </div>
      </div>
    </header>

    <!-- ===================== The service ===================== -->
    <section id="culto" class="part" aria-labelledby="home-culto">
      <div class="home__wrap">
        <div class="part__head">
          <h2 id="home-culto" class="home__title">
            Todo lo que un servicio de adoración necesita, en una sola ventana.
          </h2>
          <p class="home__lead">
            Pensado en los voluntarios. Fácil de armar y estable el domingo.
          </p>
        </div>
        <HomeShowcase />
      </div>
    </section>

    <section id="pantallas" class="part" aria-labelledby="home-pantallas">
      <div class="home__wrap">
        <HomeRoom />
      </div>
    </section>

    <!-- ===================== The hymnal ===================== -->
    <section id="himnario" class="part part--last" aria-labelledby="home-himnario">
      <div class="home__wrap part__head">
        <h2 id="home-himnario" class="home__title">
          Todo el himnario, en tu teléfono y en tu computadora.
        </h2>
        <p class="home__lead">
          Encuentra el himno en segundos y canta con la letra a tu medida.
        </p>
      </div>
      <HomeHymnalPhones />
      <div class="home__wrap flex flex-col items-center gap-7 pt-7">
        <ul class="hymnal">
          <li v-for="item in HIMNARIO" :key="item.title">
            <h3>{{ item.title }}</h3>
            <p>{{ item.text }}</p>
          </li>
        </ul>
        <button type="button" class="pill pill--primary" @click="openHymnal">
          Abrir el himnario
        </button>
      </div>
    </section>

    <!-- ===================== Yours, and installed ===================== -->
    <section class="bg-[#4b36c4] text-white" aria-labelledby="home-own">
      <div class="home__wrap own">
        <h2 id="home-own" class="own__title">
          Sin cuentas.<br>Sin nube.<br>Sin conexión.
        </h2>
        <div class="flex flex-col items-start gap-6">
          <p class="max-w-[34em] text-xl/[1.6] text-[#ece8ff]">
            Nadie se registra. Los himnos y los cultos se guardan en tu dispositivo y, después de abrirla una vez, Acapela funciona aunque no haya internet.
          </p>
          <button
            v-if="offersInstall"
            type="button"
            class="pill pill--white"
            data-home-install
            @click="install"
          >
            <UIcon name="i-tabler-download" class="size-5" />
            Instalar Acapela
          </button>
          <div v-else-if="offersIosInstall" class="flex flex-col gap-3 text-lg/snug" data-home-ios-install>
            <h3 class="font-semibold">
              Instálala en tu iPhone o iPad
            </h3>
            <ol class="flex flex-col gap-2.5">
              <li class="flex items-center gap-3">
                <span class="own__step">1</span>
                <span>En Safari, toca <b>Compartir</b> <UIcon name="i-tabler-square-arrow-up" class="inline-block size-5 align-[-3px]" aria-hidden="true" /></span>
              </li>
              <li class="flex items-center gap-3">
                <span class="own__step">2</span>
                <span>Elige <b>Agregar a pantalla de inicio</b></span>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>

    <HomeFooter />
  </div>
</template>

<style src="~/assets/css/site.css"></style>

<style scoped>
/* The front: everything centred and, under it, the app itself, fading into
   the page. A violet light on one side and a warm one on the other. */
.front {
  border-bottom: 0;
  background:
    radial-gradient(38rem 29rem at 12% 30%, rgb(110 86 226 / 0.36), transparent 70%),
    radial-gradient(38rem 26rem at 88% 6%, rgb(244 183 64 / 0.22), transparent 70%),
    radial-gradient(56rem 26rem at 50% 74%, rgb(110 86 226 / 0.3), transparent 70%), #100d20;
}
.front .hero__bar {
  border-bottom: 0;
}
.front__inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  padding-top: clamp(2.5rem, 5vw, 4.25rem);
  text-align: center;
}
.front__title {
  max-width: 13em;
  font-family: var(--font-brand);
  font-weight: 700;
  font-size: clamp(2.625rem, 5.4vw, 4.5rem);
  line-height: 1.03;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.front__app {
  width: 100%;
  margin-top: 1.5rem;
  overflow: hidden;
  padding: 0.625rem 0.625rem 0;
  border: 1px solid #4a4270;
  border-bottom: 0;
  border-radius: 1.375rem 1.375rem 0 0;
  background: #1b1732;
  mask-image: linear-gradient(#000 76%, transparent);
}
/* On a phone, its left part at a readable size, not the whole one tiny. */
.front__app img {
  width: 47.5rem;
  max-width: none;
  height: auto;
  border-radius: 0.8125rem 0.8125rem 0 0;
}
@media (min-width: 860px) {
  .front__app img {
    width: 100%;
  }
}

.part {
  padding-top: clamp(4rem, 8vw, 7rem);
}
.part--last {
  padding-bottom: clamp(4.5rem, 8vw, 7rem);
}
.part__head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.125rem;
  margin-bottom: 3.25rem;
  text-align: center;
}
.part__head .home__title {
  max-width: 18em;
}

.hymnal {
  display: grid;
  width: 100%;
  column-gap: 2.5rem;
}
.hymnal li {
  padding-block: 1.375rem 1.625rem;
  border-top: 1px solid var(--home-line);
}
.hymnal h3 {
  margin-bottom: 0.5rem;
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.25rem;
  line-height: 1.2;
  color: var(--home-ink);
}
.hymnal p {
  line-height: 1.55;
  color: var(--home-soft);
}
@media (min-width: 860px) {
  .hymnal {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.hero__menu-button {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-right: -0.625rem;
  border-radius: 999px;
}
.hero__menu-button:hover {
  background: rgb(255 255 255 / 0.1);
}
/* Over the page, not pushing it. */
.hero__menu {
  position: absolute;
  inset: 100% 0 auto;
  display: flex;
  flex-direction: column;
  padding: 0.75rem 1.5rem 1.25rem;
  border-block: 1px solid #2c2647;
  background: #17142b;
  box-shadow: 0 28px 40px -20px rgb(0 0 0 / 0.7);
}
.hero__menu > :is(a, button) {
  display: flex;
  align-items: center;
  min-height: 3rem;
  font-size: 1.1875rem;
  font-weight: 500;
  text-align: start;
}
.mine {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  width: 100%;
  padding: 0.875rem 1rem;
  border: 1px solid #3a3357;
  border-radius: 1.25rem;
  background: #211b3b;
}
.mine__icon {
  display: grid;
  place-items: center;
  flex: none;
  min-width: 3rem;
  height: 3rem;
  padding-inline: 0.5rem;
  border-radius: 0.875rem;
  background: #4b36c4;
}
.recents {
  scrollbar-width: none;
}
.recents::-webkit-scrollbar {
  display: none;
}
.recent {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.75rem;
  padding-inline: 1rem;
  border: 1px solid #3a3357;
  border-radius: 999px;
}

@media (min-width: 1024px) {
  .hero__menu-button,
  .hero__menu {
    display: none;
  }
}
</style>
