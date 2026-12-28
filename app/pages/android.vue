<script lang="ts" setup>
import { qrSvg, siteOrigin } from "~/utils/culto/relay";

// The Android app's own page (acapela.app/android): what it adds, the
// download (the APK lives on our server until it is in Google Play, see
// scripts/android-publish.sh), how to install it and connect the TV.
// On a phone it leads with the download; on a computer, with a QR to open
// this page on the phone. Inside the app, it says so.
definePageMeta({ bare: true });
useHead({
  title: "Acapela para Android",
  meta: [
    { name: "description", content: "Proyecta en el televisor de la iglesia y sigue dirigiendo desde el teléfono: el himnario, el orden del culto y los avisos. Gratis, sin cuentas y sin anuncios." },
    { property: "og:title", content: "Acapela para Android" },
    { property: "og:description", content: "El culto en tu mano, la Palabra en la pantalla." },
    { property: "og:image", content: "https://acapela.app/img/android-og.png" },
    { property: "og:url", content: "https://acapela.app/android" },
  ],
});

const { native, ios } = usePlatform();
const router = useRouter();
function back() {
  if (window.history.state?.back)
    router.back();
  else
    navigateTo("/");
}
const { release, loaded, sizeLabel, dateLabel } = useAndroidRelease();
const isLarge = useMediaQuery("(min-width: 1024px)");
const pageQr = computed(() => import.meta.client
  ? qrSvg(`${siteOrigin()}/android`)
  : "");

const STEPS = [
  { title: "Toca «Descargar Acapela»", text: "Se guarda el archivo acapela.apk en Descargas." },
  { title: "Ábrelo y permite la instalación", text: "Android pregunta si tu navegador puede instalar apps. Toca Configuración y activa «Permitir de esta fuente».", prompt: true },
  { title: "Instalar y abrir", text: "Acapela queda en tu pantalla de inicio. Lo que guardaste en el navegador no pasa solo: exporta tus cultos desde Culto si los necesitas." },
];

const ADDS = [
  { icon: "i-tabler-cast", title: "Dos pantallas, no un espejo", text: "El televisor muestra solo lo proyectado. En el teléfono sigues editando, insertando y mostrando avisos sin que la congregación lo vea." },
  { icon: "i-tabler-device-mobile", title: "La pantalla no se apaga", text: "Mientras proyectas, el teléfono no se bloquea a mitad del himno." },
  { icon: "i-tabler-book", title: "Tu himnario, como siempre", text: "Acapela sigue siendo el himnario para cantar, también sin conexión desde el primer día: los himnarios y las Biblias vienen dentro. Internet solo hace falta para el QR de la congregación." },
];
</script>

<template>
  <div class="android-page min-h-dvh bg-muted text-default">
    <!-- ===================== Hero ===================== -->
    <section class="bg-[#17142b] text-white">
      <div class="mx-auto max-w-6xl px-5 lg:px-10 pt-3 lg:pt-6 pb-0 lg:pb-16">
        <nav class="flex items-center gap-2" aria-label="Acapela">
          <!-- Back where the person came from (the home, Ajustes…); opened
            straight from a link or the QR, to the home. -->
          <button
            type="button"
            class="-ms-2 grid size-11 shrink-0 place-items-center rounded-full text-[#d6d2ea] hover:bg-white/10 hover:text-white"
            aria-label="Volver"
            title="Volver"
            data-android-back
            @click="back"
          >
            <UIcon name="i-tabler-arrow-left" class="size-6" />
          </button>
          <NuxtLink to="/" class="flex min-h-11 items-center gap-2.5 font-extrabold text-lg">
            <img src="/logo.svg" alt="" class="size-9">
            Acapela
          </NuxtLink>
        </nav>

        <div class="grid gap-8 pt-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:pt-12">
          <div class="flex flex-col items-center gap-4 text-center lg:items-start lg:text-start">
            <img src="/logo.svg" alt="" class="size-24 rounded-[1.4rem] shadow-[0_18px_40px_-12px_rgb(113_93_227/0.7)] lg:hidden">
            <p class="android-kicker">
              Acapela para Android
            </p>
            <h1 class="text-[2.15rem]/[1.08] lg:text-[3.4rem]/[1.04] font-extrabold tracking-tight">
              El culto en tu mano,<br><em class="font-lyric font-semibold text-[#b9aeff]">la Palabra en la pantalla.</em>
            </h1>
            <p class="max-w-[34ch] lg:max-w-[46ch] text-base/relaxed lg:text-lg/relaxed text-[#d6d2ea]">
              Prepara el orden del culto en la computadora o en el teléfono, y dirígelo desde el teléfono: proyecta en el televisor y sigue siendo tu consola. Y si la iglesia no tiene computadora, el teléfono basta.
            </p>

            <!-- Inside the app: nothing to download. -->
            <div v-if="native" class="mt-2 flex w-full max-w-md items-center gap-3 rounded-panel bg-white/10 px-4 py-3.5 text-start">
              <UIcon name="i-tabler-circle-check" class="size-7 shrink-0 text-[#9be3b0]" />
              <span>Ya estás usando la app. <template v-if="release">La última versión es la {{ release.version }}.</template></span>
            </div>

            <!-- A computer: open this page on the phone. -->
            <div v-else-if="isLarge && !ios" class="mt-3 flex items-center gap-5 rounded-[1.75rem] bg-[#221e3d] p-4">
              <!-- eslint-disable-next-line vue/no-v-html -- our own QR (uqr) -->
              <div
                class="size-32 shrink-0 overflow-hidden rounded-item bg-white p-1.5 [&>svg]:size-full"
                role="img"
                aria-label="Código QR que abre acapela.app/android en el teléfono"
                v-html="pageQr"
              />
              <div class="flex max-w-64 flex-col gap-1.5">
                <b class="text-lg">Escanéalo con tu teléfono Android</b>
                <span class="text-[0.95rem]/snug text-[#d6d2ea]">Abre esta página en el teléfono, con el botón para descargar.</span>
                <a
                  v-if="release"
                  :href="release.url"
                  download
                  class="mt-1 text-sm font-semibold text-[#f4b740] hover:underline"
                >O descarga el .apk aquí · {{ sizeLabel }}</a>
              </div>
            </div>

            <!-- An iPhone or iPad: never the APK. Acapela there is the web app. -->
            <div v-else-if="ios" class="mt-2 flex w-full max-w-md flex-col gap-3 rounded-[1.5rem] bg-white/10 p-4 text-start" data-android-ios>
              <b class="text-lg">Estás en un iPhone</b>
              <span class="text-[0.95rem]/relaxed text-[#d6d2ea]">La app es solo para Android. En tu iPhone, Acapela funciona completa en el navegador, y puedes tenerla en la pantalla de inicio:</span>
              <ol class="flex flex-col gap-2 text-[0.95rem]/snug">
                <li class="flex items-center gap-2.5">
                  <span class="grid size-7 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold">1</span>
                  <span>En Safari, toca <b>Compartir</b> <UIcon name="i-tabler-square-arrow-up" class="inline size-4 align-[-2px]" aria-hidden="true" /></span>
                </li>
                <li class="flex items-center gap-2.5">
                  <span class="grid size-7 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold">2</span>
                  <span>Elige <b>Agregar a pantalla de inicio</b></span>
                </li>
              </ol>
              <NuxtLink to="/" class="mt-1 flex min-h-12 items-center justify-center gap-2 rounded-item bg-[#f4b740] font-bold text-[#17142b]">
                Ir a Acapela
              </NuxtLink>
            </div>

            <!-- A phone: the download. -->
            <template v-else>
              <a
                v-if="release"
                :href="release.url"
                download="acapela.apk"
                class="android-download mt-2"
                data-android-download
              >
                <UIcon name="i-tabler-download" class="size-8 shrink-0" />
                <span class="flex flex-1 flex-col text-start">
                  <span class="text-lg font-extrabold">Descargar Acapela</span>
                  <span class="text-sm font-semibold opacity-80">Versión {{ release.version }} · {{ sizeLabel }} · archivo .apk</span>
                </span>
              </a>
              <span v-else-if="loaded" class="android-download android-download--off mt-2">
                <UIcon name="i-tabler-clock" class="size-8 shrink-0" />
                <span class="flex flex-1 flex-col text-start">
                  <span class="text-lg font-extrabold">Muy pronto</span>
                  <span class="text-sm font-semibold opacity-80">La primera versión está por publicarse</span>
                </span>
              </span>
              <p class="text-sm text-[#d6d2ea]">
                Gratis, sin cuentas y sin anuncios. Android {{ release?.minAndroid ?? '7' }} o superior.
              </p>
            </template>
          </div>

          <div class="-mx-1 lg:mx-0">
            <AndroidHeroArt />
          </div>
        </div>
      </div>
    </section>

    <div class="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-10 lg:px-10 lg:py-16">
      <!-- ===================== What it adds ===================== -->
      <section aria-labelledby="android-adds" class="flex flex-col gap-4">
        <h2 id="android-adds" class="android-h2">
          Lo que suma la app
        </h2>
        <div class="grid gap-3 lg:grid-cols-3 lg:gap-5">
          <div v-for="a in ADDS" :key="a.title" class="flex gap-4 rounded-panel bg-default p-4 shadow-card lg:flex-col lg:p-6">
            <span class="grid size-11 shrink-0 place-items-center rounded-item bg-primary/10 text-primary lg:size-12"><UIcon :name="a.icon" class="size-6" /></span>
            <span class="flex flex-col gap-1">
              <b class="text-base lg:text-lg">{{ a.title }}</b>
              <span class="text-[0.95rem]/relaxed text-muted">{{ a.text }}</span>
            </span>
          </div>
        </div>
      </section>

      <div class="grid gap-10 lg:grid-cols-2 lg:gap-5">
        <!-- ===================== Install ===================== -->
        <section v-if="!native && !ios" aria-labelledby="android-install" class="flex flex-col gap-4 lg:rounded-panel lg:bg-default lg:p-7 lg:shadow-card">
          <h2 id="android-install" class="android-h2">
            Cómo instalarla
          </h2>
          <ol class="flex flex-col gap-5">
            <li v-for="(s, i) in STEPS" :key="s.title" class="flex gap-3.5">
              <span class="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-extrabold text-white">{{ i + 1 }}</span>
              <span class="flex flex-col gap-2 pt-1.5">
                <b>{{ s.title }}</b>
                <span class="text-[0.95rem]/relaxed text-muted">{{ s.text }}</span>
                <!-- Android's prompt, as it looks. -->
                <span v-if="s.prompt" class="flex flex-col gap-2 rounded-item bg-default p-3.5 ring-1 ring-default lg:bg-muted" aria-hidden="true">
                  <span class="text-sm/snug text-muted">Por tu seguridad, no puedes instalar apps desconocidas de esta fuente en el teléfono.</span>
                  <span class="flex justify-end gap-4 text-sm font-bold text-primary"><span>Cancelar</span><span class="rounded-full bg-primary/10 px-2.5">Configuración</span></span>
                </span>
              </span>
            </li>
          </ol>
          <aside class="flex flex-col gap-1.5 rounded-panel bg-[#fff7e6] p-4 text-[#5a3d00] dark:bg-[#3a2e12] dark:text-[#f4d58a]">
            <b class="flex items-center gap-2"><UIcon name="i-tabler-shield-check" class="size-5" />¿Por qué ese aviso?</b>
            <span class="text-sm/relaxed">Todavía no estamos en Google Play, y Android avisa con cualquier app que llega de fuera de la tienda. Descárgala solo desde acapela.app: cada versión va firmada con la misma clave.</span>
            <span v-if="release" class="break-all font-mono text-xs/snug opacity-80">Firma SHA-256 {{ release.certificate }}</span>
          </aside>
        </section>

        <!-- ===================== The TV ===================== -->
        <section aria-labelledby="android-tv" class="flex flex-col gap-4 lg:rounded-panel lg:bg-[#17142b] lg:p-7 lg:text-white">
          <h2 id="android-tv" class="android-h2 lg:text-white!">
            Conéctala al televisor
          </h2>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="flex flex-col gap-2 rounded-item bg-[#17142b] p-4 text-white lg:bg-white/8">
              <UIcon name="i-tabler-cast" class="size-7 text-[#f4b740]" />
              <b>Sin cables</b>
              <span class="text-sm/snug text-[#d6d2ea]">En el panel rápido: <b class="text-white">Smart View</b> o <b class="text-white">Transmitir</b>, y elige el televisor.</span>
            </div>
            <div class="flex flex-col gap-2 rounded-item bg-[#17142b] p-4 text-white lg:bg-white/8">
              <UIcon name="i-tabler-plug-connected" class="size-7 text-[#f4b740]" />
              <b>Con cable</b>
              <span class="text-sm/snug text-[#d6d2ea]">Un adaptador <b class="text-white">USB-C a HDMI</b>, si tu teléfono tiene salida de video.</span>
            </div>
          </div>
          <p class="text-[0.95rem]/relaxed text-muted lg:text-[#d6d2ea]">
            Después, en Acapela: <b class="text-default lg:text-white">En vivo › Al televisor</b>. El punto se pone verde y el televisor muestra solo la proyección.
          </p>
          <p class="text-sm/relaxed text-muted lg:text-[#b9aeff]">
            ¿Chromecast o un televisor con navegador? Abre <b>acapela.app/tv</b> en el televisor y escribe el código de la sala.
          </p>
        </section>
      </div>

      <!-- ===================== Details ===================== -->
      <section aria-labelledby="android-details" class="flex flex-col gap-4 lg:max-w-xl">
        <h2 id="android-details" class="android-h2">
          Detalles
        </h2>
        <dl class="grid grid-cols-[auto_1fr] rounded-panel bg-default px-4 shadow-card">
          <template v-if="release">
            <dt class="android-dt">
              Versión
            </dt><dd class="android-dd">
              {{ release.version }}
            </dd>
            <dt class="android-dt">
              Tamaño
            </dt><dd class="android-dd">
              {{ sizeLabel }}
            </dd>
          </template>
          <dt class="android-dt">
            Requiere
          </dt><dd class="android-dd">
            Android {{ release?.minAndroid ?? '7.0' }} o superior
          </dd>
          <dt class="android-dt">
            Permisos
          </dt><dd class="android-dd">
            Solo internet
          </dd>
          <template v-if="release">
            <dt class="android-dt border-0">
              Actualizada
            </dt><dd class="android-dd border-0">
              {{ dateLabel }}
            </dd>
          </template>
        </dl>
        <div class="flex flex-col gap-1.5 rounded-panel bg-default p-4 shadow-card">
          <h3 class="font-bold">
            ¿Y la versión del navegador?
          </h3>
          <p class="text-[0.95rem]/relaxed text-muted">
            Las dos son Acapela y tienen el mismo himnario. Para cantar basta con la del navegador, que también se instala (en Ajustes, «Instalar en este dispositivo») y funciona sin conexión. La app de Android suma el televisor como segunda pantalla y que el teléfono no se apague mientras proyectas. No comparten lo guardado: si preparaste cultos en el navegador, expórtalos desde Culto e impórtalos en la app.
          </p>
        </div>
        <div class="flex flex-col gap-1.5 rounded-panel bg-default p-4 shadow-card">
          <h3 class="font-bold">
            ¿Y en iPhone?
          </h3>
          <p class="text-[0.95rem]/relaxed text-muted">
            La app es solo para Android. En iPhone, Acapela funciona completa en el navegador y se agrega a la pantalla de inicio desde Safari: Compartir › Agregar a pantalla de inicio.
          </p>
        </div>
        <p class="text-sm font-bold text-primary">
          Próximamente en Google Play.
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.android-kicker {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #f4b740;
}
.android-h2 {
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--ui-text-highlighted);
}
.android-download {
  display: flex;
  width: 100%;
  max-width: 28rem;
  align-items: center;
  gap: 0.875rem;
  min-height: 4.5rem;
  box-sizing: border-box;
  border-radius: 1.375rem;
  padding: 0.875rem 1.125rem;
  background: #f4b740;
  color: #17142b;
}
.android-download--off {
  background: rgb(255 255 255 / 0.1);
  color: #fff;
}
.android-dt {
  padding: 0.75rem 0;
  color: var(--ui-text-muted);
  border-bottom: 1px solid var(--ui-border);
}
.android-dd {
  margin: 0;
  padding: 0.75rem 0;
  text-align: end;
  font-weight: 600;
  border-bottom: 1px solid var(--ui-border);
}
.android-dt.border-0,
.android-dd.border-0 {
  border-bottom: 0;
}
</style>
