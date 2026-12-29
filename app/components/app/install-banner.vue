<script setup lang="ts">
// The web app, also on Android: the APK is for projecting on the TV and is
// offered apart (home, Ajustes and /android; see use-platform.ts).
const { showBanner, install, dismiss } = usePwaInstall();
const { android } = usePlatform();
// One notice at a time: the update notice wins because it affects the
// content the user is reading right now.
const { show: updatePending } = useUpdateNotification();
const route = useRoute();
// On an Android phone it shows as soon as the browser allows it, on any page,
// as in SúperBiblia. On a computer, only after the app proved useful (three
// hymns opened) and not on the home page, which has its own invitation. The
// option is always available in Ajustes.
const songStore = useSongStore();
const engaged = computed(() => songStore.recentSongIds.length >= 3);
// Never over the projected slides (bare pages).
const visible = computed(() =>
  showBanner.value
  && !updatePending.value
  && route.meta.bare !== true
  && (android || (engaged.value && route.path !== "/")),
);
const bottomOffset = computed(() => {
  if (route.meta.bare === true)
    return "0.75rem";
  // Above the floating bottom navigation.
  return "var(--bar-bottom)";
});
</script>

<template>
  <!-- The same card as SúperBiblia's: the logo is drawn as it appears and,
       below, what installing gives. Not in <body> as there: it would cover
       the songbook picker, the dialogs and what is being projected. -->
  <Transition name="install-banner-slide">
    <div
      v-if="visible"
      class="glass fixed inset-x-4 z-40 mx-auto flex max-w-md flex-col gap-3 rounded-xl p-4"
      :style="{ bottom: bottomOffset }"
      role="region"
      aria-label="Instalar aplicación"
      data-install-banner
    >
      <div class="flex items-center gap-3">
        <!-- The real app icon: what will appear on the home screen. -->
        <AppIcon class="size-12" animated />
        <div class="min-w-0 flex-1 pr-6">
          <p class="font-semibold">
            Instala Acapela
          </p>
          <p class="text-sm text-muted">
            Ábrela desde tu pantalla de inicio, a pantalla completa.
          </p>
        </div>
        <UButton
          icon="i-tabler-x"
          variant="ghost"
          color="neutral"
          size="sm"
          class="absolute top-2 right-2 rounded-full"
          title="Más tarde"
          aria-label="Más tarde"
          @click="dismiss"
        />
      </div>
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li class="flex items-center gap-1.5">
          <UIcon name="i-tabler-wifi-off" class="size-3.5 text-primary" />
          Canta sin conexión
        </li>
        <li class="flex items-center gap-1.5">
          <UIcon name="i-tabler-bolt" class="size-3.5 text-primary" />
          Abre al instante
        </li>
        <li class="flex items-center gap-1.5">
          <UIcon name="i-tabler-device-floppy" class="size-3.5 text-primary" />
          Tus datos, en tu equipo
        </li>
      </ul>
      <UButton
        label="Instalar la app"
        icon="i-tabler-download"
        block
        class="install-cta h-11 rounded-full bg-iris-500 font-semibold text-white hover:bg-iris-600"
        @click="install"
      />
    </div>
  </Transition>
</template>

<style scoped>
.install-banner-slide-enter-active,
.install-banner-slide-leave-active {
  transition:
    transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 0.2s ease;
}
.install-banner-slide-enter-from,
.install-banner-slide-leave-to {
  transform: translateY(120%);
  opacity: 0;
}
/* «Instalar la app» beats with a halo. */
@media (prefers-reduced-motion: no-preference) {
  .install-cta {
    animation: install-pulse 2.8s 1s ease-out infinite;
  }
}
@keyframes install-pulse {
  0% {
    box-shadow: 0 0 0 0 color-mix(in oklab, var(--color-iris-500) 60%, transparent);
  }
  70%,
  100% {
    box-shadow: 0 0 0 12px transparent;
  }
}
</style>
