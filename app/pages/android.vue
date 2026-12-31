<script lang="ts" setup>
import { ANDROID_META, ANDROID_PAGE } from "~~/lib/android-page";

// The Android app's own page (acapela.app/android): what it adds, the
// download (the APK lives on our server until it is in Google Play, see
// scripts/android-publish.sh), how to install it and connect the TV. Same
// look as the home (assets/css/site.css, components/home).
// On a phone it leads with the download; on a computer, with a QR to open
// this page on the phone. Inside the app, it says so.
definePageMeta({ bare: true });
useHead({
  title: ANDROID_PAGE.title,
  meta: Object.entries(ANDROID_META).map(([key, content]) => key.startsWith("og:")
    ? { property: key, content }
    : { name: key, content }),
});

const { native, ios, android } = usePlatform();
const router = useRouter();
function back() {
  if (window.history.state?.back)
    router.back();
  else
    navigateTo("/");
}
const { release, loaded, sizeLabel, dateLabel } = useAndroidRelease();
const isLarge = useMediaQuery("(min-width: 1024px)");
const onComputer = computed(() => isLarge.value && !ios && !android);
const offersDownload = !native && !ios;

const SECTIONS = [
  { id: "ventajas", label: "Ventajas" },
  ...(offersDownload
    ? [
        { id: "instalacion", label: "Instalación" },
      ]
    : []),
  { id: "televisor", label: "Televisor" },
  { id: "detalles", label: "Detalles" },
];
function goToSection(id: string) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({
    behavior: still ? "auto" : "smooth",
  });
}

const STEPS = [
  { title: "Toca «Descargar Acapela»", text: "El archivo acapela.apk se guarda en Descargas." },
  { title: "Ábrelo y permite la instalación", text: "Android pregunta si tu navegador puede instalar apps. Toca Configuración y activa «Permitir de esta fuente»." },
  { title: "Instala y abre", text: "Acapela queda en tu pantalla de inicio, lista para usar." },
];

const TV = [
  {
    icon: "i-tabler-cast",
    title: "Sin cables",
    text: "En el panel rápido del teléfono, toca Smart View o Transmitir y elige el televisor.",
  },
  {
    icon: "i-tabler-plug-connected",
    title: "Con cable",
    text: "Usa un adaptador de USB-C a HDMI, si tu teléfono tiene salida de video.",
  },
  {
    icon: "i-tabler-world",
    title: "Chromecast o navegador",
    text: "Abre acapela.app/tv en el televisor y escribe el código de la sala. Este camino necesita internet.",
  },
] as const;
</script>

<template>
  <div class="home home--night android min-h-dvh">
    <!-- ===================== Hero ===================== -->
    <header class="hero front">
      <div class="hero__bar">
        <div class="home__wrap hero__row">
          <div class="flex items-center gap-1.5">
            <!-- Back where the person came from (the home, Ajustes…); opened
              straight from a link or the QR, to the home. -->
            <button
              type="button"
              class="-ms-3 grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
              aria-label="Volver"
              title="Volver"
              data-android-back
              @click="back"
            >
              <UIcon name="i-tabler-arrow-left" class="size-6" />
            </button>
            <NuxtLink to="/" aria-label="Acapela, ir al inicio">
              <HomeLogo />
            </NuxtLink>
          </div>
          <nav class="hidden items-center gap-8 font-medium lg:flex" aria-label="Secciones">
            <a
              v-for="item in SECTIONS"
              :key="item.id"
              :href="`#${item.id}`"
              class="hero__link"
              @click.prevent="goToSection(item.id)"
            >{{ item.label }}</a>
          </nav>
          <div class="hidden justify-end lg:flex">
            <a
              v-if="offersDownload && release"
              :href="release.url"
              download="acapela.apk"
              class="hero__link hero__link--primary"
            >
              Descargar
            </a>
          </div>
        </div>
      </div>

      <div class="home__wrap front__inner">
        <p class="hero__eyebrow">
          Acapela para Android
        </p>
        <h1 class="front__title">
          El culto en tu mano, la Palabra en la pantalla.
        </h1>
        <p class="max-w-[31em] text-xl/normal text-[#f4efff]">
          Dirige desde el teléfono mientras el televisor muestra solo lo que proyectas. No hace falta computadora.
        </p>

        <!-- Inside the app: nothing to download. -->
        <div v-if="native" class="panel flex items-center gap-3.5">
          <UIcon name="i-tabler-circle-check" class="size-7 shrink-0 text-(--color-iris-400)" />
          <span>Ya estás usando la app. <template v-if="release">La última versión es la {{ release.version }}.</template></span>
        </div>

        <!-- An iPhone or iPad: never the APK. Acapela there is the web app. -->
        <div v-else-if="ios" class="panel flex flex-col gap-4" data-android-ios>
          <h2 class="text-xl font-semibold">
            Estás en un iPhone
          </h2>
          <p class="text-[#cfc9e4]">
            La app es solo para Android. En tu iPhone, Acapela funciona completa en el navegador, y puedes tenerla en la pantalla de inicio:
          </p>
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
          <NuxtLink to="/" class="pill pill--primary">
            Ir a Acapela
          </NuxtLink>
        </div>

        <!-- A computer: open this page on the phone. -->
        <HomeScan v-else-if="onComputer" />

        <!-- A phone: the download. -->
        <div v-else class="flex flex-col items-center gap-3.5">
          <a
            v-if="release"
            :href="release.url"
            download="acapela.apk"
            class="pill pill--primary"
            data-android-download
          >
            <UIcon name="i-tabler-download" class="size-5.5" />
            Descargar Acapela
          </a>
          <p v-else-if="loaded" class="panel">
            No pudimos consultar la descarga. Revisa tu conexión y vuelve a abrir esta página.
          </p>
          <p v-if="release" class="text-[#cfc9e4]">
            Versión {{ release.version }} · {{ sizeLabel }} · Android {{ release.minAndroid }} o superior
          </p>
        </div>

        <p v-if="offersDownload" class="text-(--home-soft)">
          Gratis, sin cuentas y sin anuncios.
        </p>

        <!-- What the congregation sees and, in front, the phone that leads. -->
        <div class="duo">
          <div class="tv">
            <img
              src="/img/android/tv-himno.webp"
              width="1600"
              height="900"
              fetchpriority="high"
              alt="El televisor, con una estrofa del himno 4 sobre un cielo de estrellas."
            >
          </div>
          <span class="tag tag--tv"><UIcon name="i-tabler-device-tv" class="size-5" /> Lo que ve la congregación</span>
          <div class="phone">
            <img
              src="/img/android/vivo.webp"
              width="780"
              height="1600"
              alt="El teléfono, con la diapositiva al aire, la que sigue y el botón «Siguiente»."
            >
          </div>
        </div>
      </div>
    </header>

    <!-- ===================== What it adds ===================== -->
    <section id="ventajas" class="part" aria-labelledby="android-adds">
      <div class="home__wrap">
        <div class="part__head">
          <h2 id="android-adds" class="home__title">
            Todo Acapela, y el televisor como segunda pantalla.
          </h2>
          <p class="home__lead">
            El mismo himnario y el mismo culto que en el navegador, con lo que hace falta para proyectar desde el teléfono.
          </p>
        </div>
        <div class="cards">
          <article class="card card--wide">
            <div class="shot shot--two" aria-hidden="true">
              <div class="tv">
                <img
                  src="/img/android/tv-sermon.webp"
                  alt=""
                  loading="lazy"
                  decoding="async"
                >
              </div>
              <div class="phone">
                <img
                  src="/img/android/insertar.webp"
                  alt=""
                  loading="lazy"
                  decoding="async"
                >
              </div>
            </div>
            <div class="card__text">
              <h3>Dos pantallas, no un espejo</h3>
              <p>El televisor muestra solo lo proyectado. En el teléfono sigues editando, insertando y preparando avisos sin que la congregación lo vea.</p>
            </div>
          </article>
          <article class="card">
            <div class="shot" aria-hidden="true">
              <div class="phone phone--left">
                <img
                  src="/img/android/vivo.webp"
                  alt=""
                  loading="lazy"
                  decoding="async"
                >
              </div>
            </div>
            <div class="card__text">
              <h3>La pantalla no se apaga</h3>
              <p>Mientras proyectas, el teléfono no se bloquea a mitad del himno.</p>
            </div>
          </article>
          <article class="card">
            <div class="shot" aria-hidden="true">
              <div class="phone phone--right">
                <img
                  src="/img/inicio/buscar.webp"
                  alt=""
                  loading="lazy"
                  decoding="async"
                >
              </div>
              <span class="tag tag--offline"><UIcon name="i-tabler-wifi-off" class="size-5" /> Sin internet</span>
            </div>
            <div class="card__text">
              <h3>Sin conexión desde el primer día</h3>
              <p>Los himnarios y las cuatro Biblias vienen dentro. Internet solo hace falta para que la congregación te siga en sus teléfonos.</p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- ===================== Install ===================== -->
    <section
      v-if="offersDownload"
      id="instalacion"
      class="part"
      aria-labelledby="android-install"
    >
      <div class="home__wrap">
        <div class="part__head">
          <h2 id="android-install" class="home__title">
            Instálala en tres pasos.
          </h2>
          <p class="home__lead">
            Mientras llega a Google Play, se descarga solo desde acapela.app.
          </p>
        </div>
        <ol class="cards cards--steps">
          <li v-for="(s, i) in STEPS" :key="s.title" class="card">
            <!-- What the phone shows at each step. -->
            <div class="shot shot--step" aria-hidden="true">
              <div v-if="i === 0" class="done">
                <span class="done__icon"><UIcon name="i-tabler-download" class="size-6" /></span>
                <span class="flex min-w-0 flex-1 flex-col">
                  <b>acapela.apk</b>
                  <span class="text-[0.9375rem] text-(--home-soft)">Descarga completa</span>
                  <span class="mt-1.5 h-1 rounded-full bg-iris-400" />
                </span>
              </div>
              <div v-else-if="i === 1" class="prompt">
                <span>Por tu seguridad, no puedes instalar apps desconocidas de esta fuente en el teléfono.</span>
                <span class="prompt__actions"><span>Cancelar</span><span class="prompt__on">Configuración</span></span>
              </div>
              <div v-else class="apps">
                <template v-for="n in 8" :key="n">
                  <span v-if="n === 6" class="apps__own"><img src="/logo.svg" alt="">Acapela</span>
                  <span v-else class="apps__other" />
                </template>
              </div>
            </div>
            <div class="card__text">
              <span class="step" aria-hidden="true">{{ i + 1 }}</span>
              <h3>{{ s.title }}</h3>
              <p>{{ s.text }}</p>
            </div>
          </li>
        </ol>
        <div class="why">
          <UIcon name="i-tabler-shield-check" class="size-7 shrink-0 text-(--color-iris-400)" />
          <div class="min-w-0">
            <h3>¿Por qué ese aviso?</h3>
            <p>Android lo muestra con cualquier app que llega de fuera de su tienda. Cada versión de Acapela va firmada con la misma clave, y Android rechaza una actualización que no la tenga.</p>
            <p v-if="release" class="why__key">
              Firma SHA-256: {{ release.certificate }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================== The TV ===================== -->
    <section id="televisor" class="part" aria-labelledby="android-tv">
      <div class="home__wrap">
        <div class="room">
          <img
            class="room__photo"
            src="/img/android/templo.webp"
            width="1600"
            height="1280"
            loading="lazy"
            decoding="async"
            alt="Un teléfono con el mando del culto y, al fondo del templo, el televisor con Hebreos 13:15."
          >
          <div class="room__words">
            <h2 id="android-tv" class="home__title">
              Conéctala al televisor.
            </h2>
            <p class="text-lg/[1.55] text-[#f4efff]">
              Elige cómo unir el teléfono y el televisor. Después, en el culto en vivo, toca <b>«Al televisor»</b>.
            </p>
          </div>
          <ul class="ways">
            <li v-for="way in TV" :key="way.title" class="way">
              <span class="grid size-11 place-items-center rounded-item bg-iris-500 text-white">
                <UIcon :name="way.icon" class="size-6" />
              </span>
              <div>
                <h3>{{ way.title }}</h3>
                <p>{{ way.text }}</p>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- ===================== Details ===================== -->
    <section id="detalles" class="part part--last" aria-labelledby="android-details">
      <div class="home__wrap">
        <div class="part__head">
          <h2 id="android-details" class="home__title">
            Antes de descargarla.
          </h2>
        </div>
        <dl class="facts">
          <template v-if="release">
            <div>
              <dt>Versión</dt><dd>{{ release.version }}</dd>
            </div>
            <div>
              <dt>Actualizada</dt><dd>{{ dateLabel }}</dd>
            </div>
            <div>
              <dt>Tamaño</dt><dd>{{ sizeLabel }}</dd>
            </div>
          </template>
          <div>
            <dt>Requiere</dt><dd>Android {{ release?.minAndroid ?? '7.0' }} o superior</dd>
          </div>
          <div>
            <dt>Permisos</dt><dd>Solo internet</dd>
          </div>
        </dl>
        <ul class="answers">
          <li>
            <h3>¿La app o el navegador?</h3>
            <p>Para cantar basta con el navegador, que también se instala y funciona sin conexión. Elige la app si vas a proyectar en un televisor desde el teléfono.</p>
          </li>
          <li>
            <h3>¿Y los cultos que ya preparé?</h3>
            <p>La app y el navegador no comparten lo guardado. Exporta tus cultos desde Culto en el navegador e impórtalos en la app.</p>
          </li>
          <li>
            <h3>¿Y en iPhone?</h3>
            <p>La app es solo para Android. En iPhone, Acapela funciona completa en el navegador y se agrega a la pantalla de inicio desde Safari, con Compartir.</p>
          </li>
        </ul>
      </div>
    </section>

    <!-- ===================== The download, again ===================== -->
    <section v-if="offersDownload && (onComputer || release)" class="bg-[#4b36c4] text-white" aria-labelledby="android-get">
      <div class="home__wrap own">
        <h2 id="android-get" class="own__title">
          Un teléfono.<br>Un televisor.<br>Todo el culto.
        </h2>
        <div class="flex flex-col items-start gap-6">
          <p class="max-w-[34em] text-xl/[1.6] text-[#ece8ff]">
            Descárgala hoy, prepara el orden con calma y el domingo solo conecta el televisor.
          </p>
          <HomeScan v-if="onComputer" />
          <a
            v-else-if="release"
            :href="release.url"
            download="acapela.apk"
            class="pill pill--white"
          >
            <UIcon name="i-tabler-download" class="size-5" />
            Descargar Acapela
          </a>
        </div>
      </div>
    </section>

    <HomeFooter />
  </div>
</template>

<style src="~/assets/css/site.css"></style>

<style scoped>
/* No floating menu here (bare page): the footer needs no room for it. */
.android {
  --bar-bottom: env(safe-area-inset-bottom, 0px);
}
.panel {
  width: 100%;
  max-width: 31rem;
  padding: 1.25rem;
  border: 1px solid #3a3357;
  border-radius: 1.25rem;
  background: #211b3b;
  text-align: start;
}

/* The TV and the phone. */
.tv {
  position: relative;
  padding: 0.4rem;
  border: 1px solid #4a4270;
  border-radius: 1.375rem;
  background: #0b0917;
}
.tv img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 0.9375rem;
}
.phone {
  padding: 0.5rem;
  border-radius: 2.375rem;
  background: #0b0917;
  box-shadow:
    0 0 0 1.5px #4a4270,
    0 40px 70px -20px #000;
}
.phone img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 1.9375rem;
}
.tag {
  position: absolute;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid #4a4270;
  border-radius: 999px;
  background: rgb(23 20 43 / 0.92);
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  color: #fff;
}
.tag > :first-child {
  color: var(--color-iris-400);
}
/* On a phone, one over the other and fading into the page. */
.duo {
  position: relative;
  width: 100%;
  max-width: 62rem;
  height: 27rem;
  margin-top: 0.5rem;
  overflow: hidden;
  mask-image: linear-gradient(#000 78%, transparent);
}
.duo .phone {
  position: absolute;
  top: 8.5rem;
  left: 50%;
  width: 11.5rem;
  transform: translateX(-50%);
}
.tag--tv {
  display: none;
}

.cards {
  display: grid;
  gap: 1.25rem;
}
.card,
.why,
.room {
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
.android :is(.card, .why, .way, .answers) h3 {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.25rem;
  line-height: 1.2;
  text-wrap: balance;
  color: var(--home-ink);
}
.android .card h3 {
  font-size: 1.5rem;
}
.android :is(.card, .why, .way, .answers) p {
  line-height: 1.55;
  color: var(--home-soft);
}
.android .card p {
  font-size: 1.0625rem;
}
.shot {
  position: relative;
  height: 17rem;
  margin: 0.75rem 0.75rem 0;
  overflow: hidden;
  border-radius: 0.875rem;
  background: radial-gradient(30rem 16rem at 50% 100%, rgb(110 86 226 / 0.34), transparent 70%), #0b0917;
}
.shot--two {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 27rem;
  padding: 1rem;
}
.shot--two .tv {
  flex: none;
  width: 100%;
}
.shot--two .phone {
  position: relative;
  flex: none;
  width: 12rem;
  margin-top: -1.25rem;
}
.phone--left,
.phone--right {
  position: absolute;
  top: 1.625rem;
  left: 50%;
  width: 17rem;
  transform: translateX(-50%) rotate(-7deg);
}
.phone--right {
  transform: translateX(-50%) rotate(7deg);
}
.tag--offline {
  bottom: 1.125rem;
  left: 1.125rem;
}

.shot--step {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
  height: 15rem;
  padding: 1.25rem 1rem;
}
.step {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 999px;
  background: var(--color-iris-500);
  color: #fff;
  font-weight: 700;
}
.done,
.prompt {
  width: 100%;
  max-width: 20rem;
  border: 1px solid #3a3357;
  border-radius: 1.25rem;
  background: #2a2447;
  color: #fff;
}
.done {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  padding: 1rem;
}
.done__icon {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 0.8125rem;
  background: var(--color-iris-500);
}
.prompt {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
  line-height: 1.4;
}
.prompt__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  font-weight: 600;
}
.prompt__on {
  padding: 0.4375rem 1rem;
  border-radius: 999px;
  background: var(--color-iris-500);
}
.apps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 3.375rem));
  gap: 1.125rem clamp(0.625rem, 4%, 1.125rem);
}
.apps__other,
.apps__own img {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 28%;
}
.apps__other {
  background: #241e40;
}
.apps__own {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4375rem;
  font-size: 0.75rem;
  color: #fff;
}
.apps__own img {
  box-shadow:
    0 0 0 3px rgb(149 131 234 / 0.55),
    0 0 34px rgb(149 131 234 / 0.8);
}
.why {
  display: flex;
  gap: 1.125rem;
  margin-top: 1.25rem;
  padding: 1.5rem 1.75rem;
}
.why p {
  max-width: 58em;
  margin-top: 0.375rem;
}
.android .why .why__key {
  font-family: ui-monospace, monospace;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}

/* The temple's picture, fading into the card. */
.room {
  position: relative;
  padding: 0 1.5rem 2rem;
}
.room__photo {
  width: calc(100% + 3rem);
  max-width: none;
  height: 15.625rem;
  margin-inline: -1.5rem;
  object-fit: cover;
  object-position: 70% 40%;
  mask-image: linear-gradient(#000 70%, transparent);
}
.room__words {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.ways {
  position: relative;
  display: grid;
  gap: 1.75rem;
  margin-top: 3rem;
}
.way {
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr);
  gap: 1rem;
}
.way p {
  margin-top: 0.5rem;
}

/* They fill the row, whether there are two or five. */
.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
  overflow: hidden;
  border: 1px solid var(--home-line);
  border-radius: 1.5rem;
  background: var(--home-line);
}
.facts > div {
  flex: 1 1 8.5rem;
  padding: 1.375rem 1.5rem;
  background: var(--home-card);
}
.facts dt {
  color: var(--home-soft);
}
.facts dd {
  margin-top: 0.25rem;
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.1875rem;
  line-height: 1.3;
  color: var(--home-ink);
}
.answers {
  display: grid;
  column-gap: 2.5rem;
  margin-top: 2.5rem;
}
.answers li {
  padding-block: 1.375rem 1.625rem;
  border-top: 1px solid var(--home-line);
}
.answers p {
  margin-top: 0.5rem;
}

@media (min-width: 860px) {
  .duo {
    height: auto;
    margin-top: 1.5rem;
    padding-bottom: 4.5rem;
    overflow: visible;
    mask-image: none;
  }
  .duo .tv {
    width: 86%;
    padding: 0.625rem;
    box-shadow:
      0 50px 90px -40px #000,
      0 0 110px -14px rgb(149 131 234 / 0.5);
  }
  .duo .phone {
    inset: auto 0 0 auto;
    width: 25.5%;
    transform: none;
  }
  .tag--tv {
    display: inline-flex;
    top: 1.625rem;
    left: 1.625rem;
  }
  .cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cards--steps {
    grid-template-columns: minmax(0, 1fr);
  }
  .ways,
  .answers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .card--wide {
    grid-column: 1 / -1;
  }
  .shot--two {
    flex-direction: row;
    align-items: flex-start;
    justify-content: center;
    gap: 3.5rem;
    height: 23rem;
    padding: 2.25rem 2rem 0;
  }
  .shot--two .tv {
    width: min(58%, 35rem);
    margin-top: 1.25rem;
  }
  .shot--two .phone {
    width: 14.5rem;
    margin-top: 0;
  }
  .room {
    padding: 3.5rem 3rem 3rem;
  }
  .room__photo {
    position: absolute;
    top: 0;
    right: 0;
    width: 64%;
    height: 23rem;
    margin: 0;
    object-position: 50% 12%;
    mask-image: linear-gradient(90deg, transparent, #000 46%), linear-gradient(#000 62%, transparent);
    mask-composite: intersect;
  }
  .room__words {
    max-width: 27rem;
    min-height: 18rem;
  }
}
@media (min-width: 1024px) {
  .cards--steps {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
