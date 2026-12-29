<script lang="ts" setup>
import { cultoWhen } from "~/stores/culto";

// Home, reached from the logo (as in Superbiblia), never from the bottom
// menu. It says what Acapela is, for whoever arrives: one line, two buttons
// (the service and the hymnal) and what each one does. It has its own top
// bar instead of the app's (layouts/default.vue), with a menu of its sections. On the phone, whoever
// already uses it finds theirs first, under the buttons: today's program,
// their own service and the hymns they were singing.
const songStore = useSongStore();
const { songs, songId, currentSong, recentSongIds } = storeToRefs(songStore);
const { currentId } = storeToRefs(useSongbookStore());
const { canInstall, showBanner, install, isInstalled } = usePwaInstall();
const { shareApp } = useShareApp();
const platform = usePlatform();
// A service program received from the church's group: today's, or the next one.
const { featured: program } = storeToRefs(useProgramsStore());
// A service prepared on this phone: it is offered here, so it is found
// again without looking for it.
const { current: ownCulto } = storeToRefs(useCultoStore());
const ownCultoReady = computed(() => !!ownCulto.value?.items.length);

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
const hasMine = computed(() => !!program.value || ownCultoReady.value || !!lastSong.value);

/**
 * "Abrir el himnario": the hymn they were on. With no songbook chosen yet,
 * the reader itself asks which one (AppSongbookSelector).
 */
function openHymnal() {
  if (currentId.value && currentSong.value)
    songStore.navigateToSong(Number(songId.value) || 1);
  else
    navigateTo("/cantar");
}

// The page's sections, one word each. On a computer they are in the bar;
// on a phone or tablet, in the menu, with the two actions as plain links.
const SECTIONS = [
  { id: "culto", label: "Culto" },
  { id: "himnario", label: "Himnario" },
  { id: "privacidad", label: "Privacidad" },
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
// The APK: not inside it, and never on an iPhone (there is none for it).
const offersAndroid = !platform.native && !platform.ios;

const CULTO = [
  {
    title: "El himnario",
    text: "Busca por número, por título o por la frase que recuerdes, y mézclalos en un mismo culto.",
  },
  {
    title: "La Biblia en cuatro versiones",
    text: "Escribe la cita y el pasaje queda listo para proyectar, en Reina-Valera 1960, NVI, LBLA o DHH.",
  },
  {
    title: "El orden del culto",
    text: "Bienvenida, himnos, lecturas, sermón, Cena y ofrenda, en su lugar. Guárdalo como plantilla y el próximo domingo ya tienes la mitad.",
  },
  {
    title: "Diapositivas en minutos",
    text: "Modelos para la predicación, el estudio bíblico, la escuela dominical o los anuncios. Tú solo escribes.",
  },
  {
    title: "Trae lo que ya tienes",
    text: "Importa la presentación en PDF, en imágenes, en Markdown o como página web, y cada página se vuelve una pantalla.",
  },
  {
    title: "Avisos sobre la pantalla",
    text: "Una alerta, un pedido de oración o una cuenta regresiva, encima de lo que se está proyectando y sin interrumpirlo.",
  },
  {
    title: "Siempre sabes qué sigue",
    text: "La consola te muestra lo que está al aire y lo próximo. La congregación solo ve su pantalla.",
  },
  {
    title: "El teléfono como control",
    text: "Escanea un código y pasa las pantallas desde cualquier lugar del templo, con tus notas a la vista.",
  },
  {
    title: "La congregación te sigue",
    text: "Con otro código, cada uno ve en su teléfono el programa, las lecturas y lo que se proyecta.",
  },
  {
    title: "Del teléfono al televisor",
    text: "¿No hay computadora? Con la app para Android, el televisor muestra la letra y tú diriges desde el móvil.",
  },
  {
    title: "El sermón, desde el púlpito",
    text: "Quien predica con SúperBiblia pasa sus propias diapositivas y aparecen aquí.",
  },
  {
    title: "Con la imagen de tu iglesia",
    text: "Tu nombre, tu logo, tus fondos y tu letra en todas las pantallas del culto.",
  },
] as const;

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
    title: "Favoritos con orden",
    text: "Toca el corazón y ahí queda. Ordénalos por número, por título o por los más recientes.",
  },
  {
    title: "Vuelve a lo último",
    text: "Los himnos que abriste y lo que buscaste te esperan, para no empezar de cero.",
  },
  {
    title: "De principio a fin",
    text: "Recorre todo el himnario por número o por título, como si pasaras las páginas.",
  },
  {
    title: "Letra a tu medida",
    text: "Tamaño, interlineado, margen y seis tipos de letra, con tema claro u oscuro.",
  },
  {
    title: "De favoritos al culto",
    text: "Marca varios himnos y agrégalos juntos al orden del domingo.",
  },
  {
    title: "Proyecta sin preparar nada",
    text: "¿Pidieron un himno de improviso? Ábrelo y llévalo a la pantalla al momento.",
  },
  {
    title: "Instálala y canta sin señal",
    text: "En Android, iPhone o la computadora. Se abre como una app más y funciona sin internet.",
  },
] as const;
</script>

<template>
  <div class="home h-dvh overflow-y-auto">
    <!-- ===================== Hero ===================== -->
    <header class="hero">
      <div ref="bar" class="hero__bar">
        <div class="home__wrap hero__row">
          <HomeLogo />
          <nav class="hidden items-center gap-8 font-medium lg:flex" aria-label="Secciones" data-home-sections>
            <a
              v-for="item in SECTIONS"
              :key="item.id"
              :href="`#${item.id}`"
              class="hero__link"
              @click.prevent="goToSection(item.id)"
            >{{ item.label }}</a>
          </nav>
          <div class="hidden items-center justify-end gap-2.5 lg:flex" data-home-actions>
            <button type="button" class="pill pill--small pill--outline" @click="openHymnal">
              Abrir el himnario
            </button>
            <NuxtLink to="/culto" class="pill pill--small pill--primary">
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
          <hr class="my-2 border-[#3a3357]">
          <NuxtLink to="/culto" class="hero__menu-action">
            Preparar el culto
          </NuxtLink>
          <button type="button" class="hero__menu-action" @click="openHymnal">
            Abrir el himnario
          </button>
        </nav>
      </div>

      <div class="home__wrap hero__inner">
        <div class="flex min-w-0 flex-col gap-6.5">
          <div class="flex flex-col gap-3.5">
            <p class="hero__eyebrow">
              Herramienta de presentación
            </p>
            <h1 id="home-title" class="hero__title">
              Comparte la adoración en cada pantalla.
            </h1>
          </div>
          <p class="max-w-[27em] text-xl/[1.55] text-[#f4efff]">
            Cánticos espirituales, pasajes bíblicos y diapositivas de sermones en tus pantallas.
          </p>
          <div class="flex flex-wrap gap-3">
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
          <p class="text-[#f4efff]">
            Gratis, sin cuentas y desde cualquier dispositivo.
          </p>
        </div>

        <!-- Phone: what is already theirs. -->
        <section v-if="hasMine" class="flex min-w-0 flex-col gap-3 lg:hidden" aria-label="Lo tuyo">
          <NuxtLink
            v-if="program"
            :to="{ path: '/programa', query: { id: program.program.id } }"
            class="mine"
            data-home-program
          >
            <span class="mine__icon"><UIcon name="i-tabler-list-details" class="size-6" /></span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="text-sm font-semibold text-[#f4b740]">{{ program.today ? "Hoy en el culto" : "Próximo culto" }}</span>
              <span class="truncate text-lg font-semibold">{{ program.program.title }}</span>
              <span class="truncate text-sm text-[#cfc9e4] first-letter:uppercase">{{ cultoWhen(program.program) }}</span>
            </span>
            <UIcon name="i-tabler-chevron-right" class="size-5 shrink-0 text-[#cfc9e4]" />
          </NuxtLink>

          <div v-if="ownCultoReady && ownCulto" class="mine" data-home-own-culto>
            <NuxtLink to="/culto" class="flex min-w-0 flex-1 flex-col" :aria-label="`Editar tu culto: ${ownCulto.title}`">
              <span class="text-sm font-semibold text-[#b9aeff]">Tu culto</span>
              <span class="truncate text-lg font-semibold">{{ ownCulto.title }}</span>
              <span class="truncate text-sm text-[#cfc9e4] first-letter:uppercase">{{ cultoWhen(ownCulto) }}</span>
            </NuxtLink>
            <NuxtLink to="/culto/vivo" class="mine__start">
              <UIcon name="i-tabler-player-play-filled" class="size-4.5" />
              Iniciar
            </NuxtLink>
          </div>

          <button
            v-if="lastSong"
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

        <div class="hero__card">
          <img
            src="/img/inicio/templo.webp"
            width="2240"
            height="1260"
            fetchpriority="high"
            alt="Un templo visto desde la mesa de quien dirige: Hebreos 13:15 en la pantalla grande, en la computadora y en el teléfono a la vez."
          >
        </div>
      </div>
    </header>

    <!-- ===================== The service ===================== -->
    <section id="culto" class="home__dark" aria-labelledby="home-culto">
      <div class="home__wrap home__room">
        <div class="home__head">
          <h2 id="home-culto" class="home__title">
            Todo lo que un servicio de adoración necesita, en una sola ventana.
          </h2>
          <p class="home__lead">
            Pensado en los voluntarios. Fácil de armar y estable el domingo.
          </p>
        </div>
        <HomeFeatureList :items="CULTO" />
      </div>
    </section>

    <section aria-labelledby="home-screens">
      <div class="home__wrap home__room">
        <div class="home__head">
          <h2 id="home-screens" class="home__title">
            El culto entero, en orden y listo para proyectar.
          </h2>
          <p class="home__lead">
            Ordénalo en la computadora o en el teléfono. Cada parte ya trae su pantalla; tú pones el nombre y el logo de tu iglesia.
          </p>
        </div>
        <HomeCultoScreens />
        <NuxtLink to="/culto" class="pill pill--violet mt-9">
          Preparar el culto
        </NuxtLink>
      </div>
    </section>

    <!-- ===================== The hymnal ===================== -->
    <section id="himnario" class="home__tinted" aria-labelledby="home-himnario">
      <div class="home__wrap home__room">
        <div class="home__head">
          <h2 id="home-himnario" class="home__title">
            Todo el himnario, en tu teléfono y en tu computadora.
          </h2>
          <p class="home__lead">
            Encuentra el himno en segundos y canta con la letra a tu medida.
          </p>
        </div>
        <HomeHymnalDevices />
        <HomeFeatureList :items="HIMNARIO" class="mt-4.5" />
        <button type="button" class="pill pill--violet mt-9" @click="openHymnal">
          Abrir el himnario
        </button>
      </div>
    </section>

    <!-- ===================== Yours, and installed ===================== -->
    <section id="privacidad" class="bg-[#4b36c4] text-white" aria-labelledby="home-own">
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
                <span>En Safari, toca <b>Compartir</b> <UIcon name="i-tabler-square-arrow-up" class="inline size-5 align-[-3px]" aria-hidden="true" /></span>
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

    <!-- ===================== Footer ===================== -->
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
  </div>
</template>

<style scoped>
/* The page's colours; each section sets its own, and the cards inside
   (components/home) take them from there. */
.home {
  --home-ink: #17142b;
  --home-soft: #55516a;
  --home-line: #dcd6f0;
  --home-card: #fff;
  --home-tint: #f3f0fc;
  background: #fff;
}
.dark .home {
  --home-ink: #fff;
  --home-soft: #cfc9e4;
  --home-line: #3a3357;
  --home-card: #211b3b;
  --home-tint: #17142b;
  background: #100d20;
}
.home__dark {
  --home-ink: #fff;
  --home-soft: #cfc9e4;
  --home-line: #3a3357;
  --home-card: #211b3b;
  background: #17142b;
}
.home__tinted {
  background: var(--home-tint);
}
.home__wrap {
  width: 100%;
  max-width: 72.5rem;
  margin-inline: auto;
  padding-inline: 1.5rem;
}
.home__room {
  padding-block: clamp(4.5rem, 10vw, 8.5rem);
}
.home__head {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  margin-bottom: 3rem;
}
.home__title {
  max-width: 17em;
  font-family: var(--font-brand);
  font-weight: 700;
  font-size: clamp(2rem, 4.2vw, 3.25rem);
  line-height: 1.08;
  letter-spacing: -0.015em;
  text-wrap: balance;
  color: var(--home-ink);
}
.home__lead {
  max-width: 34em;
  font-size: 1.25rem;
  line-height: 1.55;
  color: var(--home-soft);
}

.hero {
  padding-top: env(safe-area-inset-top, 0px);
  background: #100d20;
  color: #fff;
}
.hero,
.hero__bar {
  border-bottom: 1px solid #2c2647;
}
.hero__bar {
  position: relative;
  z-index: 10;
}
.hero__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  min-height: 4.25rem;
}
.hero__link {
  padding-block: 0.75rem;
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
.hero__menu > .hero__menu-action {
  font-weight: 600;
  color: var(--color-iris-400);
}
/* The primary colour, in the shade that reads on the dark. */
.hero__eyebrow {
  font-size: 1.0625rem;
  font-weight: 600;
  color: var(--color-iris-400);
}
.hero__link:hover {
  text-decoration: underline;
  text-underline-offset: 0.3em;
}
.hero__inner {
  display: grid;
  gap: 2.5rem;
  padding-block: 2.25rem 3.5rem;
}
.hero__title {
  font-family: var(--font-brand);
  font-weight: 700;
  font-size: clamp(2.625rem, 5vw, 3.875rem);
  line-height: 1.02;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.hero__card {
  aspect-ratio: 3 / 2;
  overflow: hidden;
  border: 1px solid #3a3357;
  border-radius: 1rem;
  box-shadow: 0 36px 70px -28px rgb(0 0 0 / 0.85);
}
.hero__card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  /* The cross, the big screen, the computer and the phone. */
  object-position: 88% 50%;
}
@media (min-width: 1024px) {
  .hero__inner {
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    align-items: center;
    gap: 3.5rem;
    padding-block: clamp(3.5rem, 7vw, 6rem) clamp(4rem, 8vw, 7rem);
  }
  .hero__card {
    aspect-ratio: 5 / 4;
    border-radius: 1.25rem;
  }
  .hero__row {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
  }
  .hero__menu-button,
  .hero__menu {
    display: none;
  }
}

.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.625rem;
  min-height: 3.375rem;
  padding-inline: 1.625rem;
  border-radius: 999px;
  font-size: 1.0625rem;
  font-weight: 600;
  transition: background-color 0.15s;
}
.pill--small {
  min-height: 2.75rem;
  padding-inline: 1.125rem;
  font-size: 1rem;
  white-space: nowrap;
}
.pill--primary {
  background: var(--color-iris-500);
  color: #fff;
}
.pill--primary:hover {
  background: var(--color-iris-600);
}
.pill--white {
  background: #fff;
  color: #17142b;
}
.pill--white:hover {
  background: #e4defb;
}
.pill--outline {
  border: 1px solid rgb(255 255 255 / 0.55);
}
.pill--outline:hover {
  background: rgb(255 255 255 / 0.1);
}
.pill--violet {
  background: #5e46d6;
  color: #fff;
}
.pill--violet:hover {
  background: #4b36c4;
}
.home :is(a, button):focus-visible {
  outline: 3px solid #9583ea;
  outline-offset: 3px;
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
.mine__start {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.75rem;
  padding-inline: 1.125rem;
  border-radius: 999px;
  background: #fff;
  color: #17142b;
  font-weight: 600;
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

.own {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 21.25rem), 1fr));
  align-items: end;
  gap: 2rem 4.5rem;
  padding-block: clamp(4.5rem, 9vw, 8rem);
}
.own__title {
  font-family: var(--font-brand);
  font-weight: 700;
  font-size: clamp(2.625rem, 6vw, 4.75rem);
  line-height: 1.04;
  letter-spacing: -0.015em;
}
.own__step {
  display: grid;
  place-items: center;
  flex: none;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.16);
  font-size: 1rem;
  font-weight: 700;
}

/* The footer closes the page: the room the floating bottom menu needs is
   inside it (its dark runs to the edge), not a strip under it. */
.foot {
  padding-bottom: var(--bar-bottom);
  background: #17142b;
  color: #fff;
}
.foot__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2.5rem 2rem;
  padding-block: clamp(3.5rem, 7vw, 5.5rem) 2.5rem;
}
.foot__brand {
  grid-column: 1 / -1;
}
.foot h2 {
  margin-bottom: 0.375rem;
  font-size: 1.0625rem;
  font-weight: 600;
}
.foot li > * {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  font-size: 1.0625rem;
  text-align: start;
  color: #d9d4ec;
}
.foot li > *:hover {
  color: #fff;
  text-decoration: underline;
  text-underline-offset: 0.25em;
}
@media (min-width: 860px) {
  .foot__grid {
    grid-template-columns: minmax(0, 1.9fr) repeat(3, minmax(0, 1fr));
  }
  .foot__brand {
    grid-column: auto;
  }
}
</style>
