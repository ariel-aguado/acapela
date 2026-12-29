<script lang="ts" setup>
import { qrSvg, siteOrigin } from "~/utils/culto/relay";

// The Android app's own page (acapela.app/android): what it adds, the
// download (the APK lives on our server until it is in Google Play, see
// scripts/android-publish.sh), how to install it and connect the TV. Same
// look as the home (assets/css/site.css, components/home).
// On a phone it leads with the download; on a computer, with a QR to open
// this page on the phone. Inside the app, it says so.
definePageMeta({ bare: true });
useHead({
  title: "Acapela para Android",
  meta: [
    { name: "description", content: "Proyecta en el televisor de la iglesia y dirige el culto desde el teléfono, sin computadora. Gratis, sin cuentas y sin anuncios." },
    { property: "og:title", content: "Acapela para Android" },
    { property: "og:description", content: "El culto en tu mano, la Palabra en la pantalla." },
    { property: "og:image", content: "https://acapela.app/img/android-og.jpg" },
    { property: "og:url", content: "https://acapela.app/android" },
  ],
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
const pageQr = computed(() => import.meta.client
  ? qrSvg(`${siteOrigin()}/android`)
  : "");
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

const ADDS = [
  {
    title: "Dos pantallas, no un espejo",
    text: "El televisor muestra solo lo proyectado. En el teléfono sigues editando, insertando y preparando avisos sin que la congregación lo vea.",
  },
  {
    title: "La pantalla no se apaga",
    text: "Mientras proyectas, el teléfono no se bloquea a mitad del himno.",
  },
  {
    title: "Sin conexión desde el primer día",
    text: "Los himnarios y las cuatro Biblias vienen dentro. Internet solo hace falta para que la congregación te siga en sus teléfonos.",
  },
] as const;

const STEPS = [
  { title: "Toca «Descargar Acapela»", text: "El archivo acapela.apk se guarda en Descargas." },
  { title: "Ábrelo y permite la instalación", text: "Android pregunta si tu navegador puede instalar apps. Toca Configuración y activa «Permitir de esta fuente».", prompt: true },
  { title: "Instala y abre", text: "Acapela queda en tu pantalla de inicio, lista para usar." },
];

const TV = [
  {
    title: "Sin cables",
    text: "En el panel rápido del teléfono, toca Smart View o Transmitir y elige el televisor.",
  },
  {
    title: "Con cable",
    text: "Usa un adaptador de USB-C a HDMI, si tu teléfono tiene salida de video.",
  },
  {
    title: "Chromecast o navegador",
    text: "Abre acapela.app/tv en el televisor y escribe el código de la sala. Este camino necesita internet.",
  },
] as const;
</script>

<template>
  <div class="home android min-h-dvh">
    <!-- ===================== Hero ===================== -->
    <header class="hero">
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
              class="pill pill--small pill--primary"
            >
              Descargar
            </a>
          </div>
        </div>
      </div>

      <div class="home__wrap hero__inner">
        <div class="flex min-w-0 flex-col gap-6.5">
          <div class="flex flex-col gap-3.5">
            <p class="hero__eyebrow">
              Acapela para Android
            </p>
            <h1 class="hero__title">
              El culto en tu mano, la Palabra en la pantalla.
            </h1>
          </div>
          <p class="max-w-[27em] text-xl/[1.55] text-[#f4efff]">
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
          <div v-else-if="onComputer" class="panel flex items-center gap-6">
            <!-- eslint-disable-next-line vue/no-v-html -- our own QR (uqr) -->
            <div
              class="size-34 shrink-0 overflow-hidden rounded-xl bg-white p-2 [&>svg]:size-full"
              role="img"
              aria-label="Código QR que abre acapela.app/android en el teléfono"
              v-html="pageQr"
            />
            <div class="flex flex-col gap-2">
              <h2 class="text-xl font-semibold">
                Escanéalo con tu teléfono
              </h2>
              <p class="text-[#cfc9e4]">
                Abre esta página en tu Android, con el botón para descargar.
              </p>
            </div>
          </div>

          <!-- A phone: the download. -->
          <div v-else class="flex flex-col items-start gap-3.5">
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

          <p v-if="offersDownload" class="text-[#f4efff]">
            Gratis, sin cuentas y sin anuncios.
          </p>
        </div>

        <div class="hero__card">
          <img
            src="/img/android/templo.webp"
            width="1600"
            height="1280"
            fetchpriority="high"
            alt="Un teléfono con el mando del culto y, al fondo del templo, la pantalla grande con Hebreos 13:15."
          >
        </div>
      </div>
    </header>

    <!-- ===================== What it adds ===================== -->
    <section id="ventajas" class="home__dark" aria-labelledby="android-adds">
      <div class="home__wrap home__room">
        <div class="home__head">
          <h2 id="android-adds" class="home__title">
            Todo Acapela, y el televisor como segunda pantalla.
          </h2>
          <p class="home__lead">
            El mismo himnario y el mismo culto que en el navegador, con lo que hace falta para proyectar desde el teléfono.
          </p>
        </div>
        <HomeFeatureList :items="ADDS" :foldable="false" />
      </div>
    </section>

    <!-- ===================== Install ===================== -->
    <section v-if="offersDownload" id="instalacion" aria-labelledby="android-install">
      <div class="home__wrap home__room">
        <div class="home__head">
          <h2 id="android-install" class="home__title">
            Instálala en tres pasos.
          </h2>
          <p class="home__lead">
            Mientras llega a Google Play, se descarga solo desde acapela.app.
          </p>
        </div>
        <ol class="steps">
          <li v-for="(s, i) in STEPS" :key="s.title" class="steps__item">
            <span class="steps__number" aria-hidden="true">{{ i + 1 }}</span>
            <h3 class="card__title">
              {{ s.title }}
            </h3>
            <p class="card__text">
              {{ s.text }}
            </p>
            <!-- Android's prompt, as it looks. -->
            <div v-if="s.prompt" class="prompt" aria-hidden="true">
              <span>Por tu seguridad, no puedes instalar apps desconocidas de esta fuente en el teléfono.</span>
              <span class="prompt__actions"><span>Cancelar</span><span class="prompt__on">Configuración</span></span>
            </div>
          </li>
        </ol>
        <div class="why">
          <h3 class="card__title">
            ¿Por qué ese aviso?
          </h3>
          <p class="card__text">
            Android lo muestra con cualquier app que llega de fuera de su tienda. Cada versión de Acapela va firmada con la misma clave, y Android rechaza una actualización que no la tenga.
          </p>
          <p v-if="release" class="why__key">
            Firma SHA-256: {{ release.certificate }}
          </p>
        </div>
      </div>
    </section>

    <!-- ===================== The TV ===================== -->
    <section id="televisor" class="home__tinted" aria-labelledby="android-tv">
      <div class="home__wrap home__room">
        <div class="home__head">
          <h2 id="android-tv" class="home__title">
            Conéctala al televisor.
          </h2>
          <p class="home__lead">
            Elige cómo unir el teléfono y el televisor. Después, en el culto en vivo, toca <b class="text-(--home-ink)">«Al televisor»</b>.
          </p>
        </div>
        <HomeFeatureList :items="TV" :foldable="false" />
      </div>
    </section>

    <!-- ===================== Details ===================== -->
    <section id="detalles" aria-labelledby="android-details">
      <div class="home__wrap home__room details">
        <div>
          <h2 id="android-details" class="home__title">
            Antes de descargarla.
          </h2>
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
        </div>
        <div class="flex flex-col gap-9">
          <div class="flex flex-col gap-2.5">
            <h3 class="card__title">
              ¿La app o el navegador?
            </h3>
            <p class="card__text">
              Para cantar basta con el navegador, que también se instala y funciona sin conexión. Elige la app si vas a proyectar en un televisor desde el teléfono.
            </p>
          </div>
          <div class="flex flex-col gap-2.5">
            <h3 class="card__title">
              ¿Y los cultos que ya preparé?
            </h3>
            <p class="card__text">
              La app y el navegador no comparten lo guardado. Exporta tus cultos desde Culto en el navegador e impórtalos en la app.
            </p>
          </div>
          <div class="flex flex-col gap-2.5">
            <h3 class="card__title">
              ¿Y en iPhone?
            </h3>
            <p class="card__text">
              La app es solo para Android. En iPhone, Acapela funciona completa en el navegador y se agrega a la pantalla de inicio desde Safari, con Compartir.
            </p>
          </div>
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
.hero__card img {
  object-position: 50% 60%;
}
/* Phone: the whole picture, with the phone in it. */
@media (max-width: 1023px) {
  .hero__card {
    aspect-ratio: 5 / 4;
  }
}
.panel {
  width: 100%;
  max-width: 31rem;
  padding: 1.25rem;
  border: 1px solid #3a3357;
  border-radius: 1.25rem;
  background: #211b3b;
}
.card__title {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.375rem;
  line-height: 1.25;
  color: var(--home-ink);
}
.card__text {
  max-width: 40em;
  font-size: 1.0625rem;
  line-height: 1.55;
  color: var(--home-soft);
}
.steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  gap: 1.125rem;
}
.steps__item {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 1.625rem 1.625rem 1.875rem;
  border: 1px solid var(--home-line);
  border-radius: 1.25rem;
  background: var(--home-card);
}
.steps__number {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  margin-bottom: 0.5rem;
  border-radius: 999px;
  background: var(--color-iris-500);
  color: #fff;
  font-size: 1.125rem;
  font-weight: 700;
}
.prompt {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.5rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--home-tint);
  color: var(--home-soft);
  font-size: 0.9375rem;
  line-height: 1.4;
}
.prompt__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1rem;
  font-weight: 600;
  color: var(--home-ink);
}
.prompt__on {
  padding: 0.375rem 0.875rem;
  border-radius: 999px;
  background: var(--color-iris-500);
  color: #fff;
}
.why {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  margin-top: 2.75rem;
}
.why__key {
  max-width: 48em;
  font-family: ui-monospace, monospace;
  font-size: 0.8125rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
  color: var(--home-soft);
}
.details {
  display: grid;
  gap: 3rem 4.5rem;
}
.facts {
  margin-top: 2rem;
}
.facts > div {
  display: flex;
  justify-content: space-between;
  gap: 1.5rem;
  padding-block: 0.875rem;
  border-bottom: 1px solid var(--home-line);
  font-size: 1.0625rem;
}
.facts dt {
  color: var(--home-soft);
}
.facts dd {
  text-align: end;
  font-weight: 600;
  color: var(--home-ink);
}
@media (min-width: 900px) {
  .details {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
