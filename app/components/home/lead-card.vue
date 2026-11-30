<script setup lang="ts">
// The service, in plain sight on the phone's home (not only in Ajustes):
// prepared on the computer or right here, led from the phone, the TV showing
// only what is projected. What it offers depends on where it runs: in the
// Android app, the service itself; in a browser on Android, the app; on an
// iPhone or elsewhere, the service in the browser and the link for a
// computer (the app is Android only).
const { native, android, ios } = usePlatform();
const { shareCulto } = useShareApp();
const { release, sizeLabel } = useAndroidRelease(android);
</script>

<template>
  <section class="pt-7" aria-labelledby="home-lead">
    <div class="mb-3 flex items-baseline justify-between px-1">
      <h3 id="home-lead" class="home-lead__kicker">
        Para quien dirige
      </h3>
      <span v-if="!native" class="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">Nuevo</span>
    </div>
    <article class="flex flex-col overflow-hidden rounded-[1.75rem] bg-[#17142b] text-white" data-home-lead>
      <div class="bg-[#221e3d] px-3 pt-4">
        <AndroidHeroArt />
      </div>
      <div class="flex flex-col gap-3.5 p-5">
        <h4 class="text-2xl/tight font-extrabold tracking-tight">
          Dirige el culto desde tu teléfono
        </h4>
        <p class="text-[0.95rem]/relaxed text-[#d6d2ea]">
          Prepara el culto en la computadora o aquí mismo, y dirígelo desde el teléfono: el televisor muestra solo la letra y la Palabra.
        </p>
        <ul class="flex flex-col gap-2.5 text-[0.95rem]/snug">
          <li class="flex items-start gap-2.5">
            <UIcon name="i-tabler-cast" class="mt-px size-5 shrink-0 text-[#b9aeff]" />
            Conecta el televisor con Smart View o un cable HDMI.
          </li>
          <li class="flex items-start gap-2.5">
            <UIcon name="i-tabler-plus" class="mt-px size-5 shrink-0 text-[#b9aeff]" />
            Inserta himnos, lecturas y avisos en pleno culto.
          </li>
          <li class="flex items-start gap-2.5">
            <UIcon name="i-tabler-qrcode" class="mt-px size-5 shrink-0 text-[#b9aeff]" />
            La congregación sigue el orden en su teléfono, con un QR.
          </li>
        </ul>

        <!-- In the app: the service itself. -->
        <div v-if="native" class="mt-1 grid grid-cols-2 gap-2">
          <NuxtLink to="/culto" class="home-lead__cta">
            <UIcon name="i-tabler-list-numbers" class="size-6" />
            Preparar
          </NuxtLink>
          <NuxtLink to="/culto/vivo" class="home-lead__cta home-lead__cta--gold">
            <UIcon name="i-tabler-broadcast" class="size-6" />
            En vivo
          </NuxtLink>
        </div>
        <!-- In a browser on Android: the app. -->
        <NuxtLink
          v-else-if="android"
          to="/android"
          class="home-lead__download"
          data-home-android
        >
          <UIcon name="i-tabler-download" class="size-7 shrink-0" />
          <span class="flex flex-1 flex-col">
            <span class="text-[1.05rem] font-extrabold">Descargar la app</span>
            <span class="text-sm font-semibold opacity-80">Para Android · Gratis<template v-if="release"> · {{ sizeLabel }}</template></span>
          </span>
        </NuxtLink>
        <!-- Elsewhere: the service in this browser, and the link for a computer. -->
        <div v-else class="mt-1 flex flex-col gap-2">
          <NuxtLink to="/culto" class="home-lead__download">
            <UIcon name="i-tabler-list-numbers" class="size-7 shrink-0" />
            <span class="flex flex-1 flex-col">
              <span class="text-[1.05rem] font-extrabold">Preparar el culto</span>
              <span class="text-sm font-semibold opacity-80">Aquí mismo, en el navegador</span>
            </span>
          </NuxtLink>
          <button type="button" class="home-lead__secondary" @click="shareCulto">
            <UIcon name="i-tabler-send" class="size-5" />
            Enviarme el enlace a la computadora
          </button>
          <!-- Never on an iPhone: there is no app for it. -->
          <NuxtLink v-if="!ios" to="/android" class="home-lead__secondary">
            <UIcon name="i-tabler-brand-android" class="size-5" />
            La app para Android
          </NuxtLink>
        </div>
      </div>
    </article>
  </section>
</template>

<style scoped>
.home-lead__kicker {
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
}
.home-lead__download {
  margin-top: 0.25rem;
  display: flex;
  align-items: center;
  gap: 0.875rem;
  min-height: 4rem;
  border-radius: 1.25rem;
  padding: 0.75rem 1rem;
  background: #f4b740;
  color: #17142b;
}
.home-lead__download:active {
  transform: scale(0.99);
}
.home-lead__cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-height: 4.5rem;
  border-radius: 1.25rem;
  background: rgb(255 255 255 / 0.1);
  font-weight: 700;
}
.home-lead__cta--gold {
  background: #f4b740;
  color: #17142b;
}
.home-lead__secondary {
  display: flex;
  min-height: 3rem;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: 1rem;
  background: rgb(255 255 255 / 0.08);
  font-weight: 600;
  color: #d6d2ea;
}
</style>
