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
  <Transition name="banner-slide">
    <div
      v-if="visible"
      class="install-banner"
      :style="{ bottom: bottomOffset }"
      role="region"
      aria-label="Instalar aplicación"
      data-install-banner
    >
      <!-- The real app icon: what will appear on the home screen. -->
      <AppIcon class="size-11" />
      <div class="install-banner__text">
        <p class="install-banner__title">
          Instala Acapela
        </p>
        <p class="install-banner__subtitle">
          Ábrela desde tu pantalla de inicio, también sin conexión
        </p>
      </div>
      <div class="install-banner__actions">
        <UButton label="Instalar" @click="install" />
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-tabler-x"
          aria-label="Más tarde"
          @click="dismiss"
        />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.install-banner {
  position: fixed;
  bottom: 0.75rem;
  left: 0.75rem;
  right: 0.75rem;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem 1rem;
  background: var(--ui-bg, #fff);
  color: var(--ui-text, #3f3f46);
  border-radius: 1rem;
  box-shadow:
    0 -4px 24px rgba(0, 0, 0, 0.15),
    0 0 0 1px rgba(0, 0, 0, 0.05);
  max-width: 32rem;
  margin: 0 auto;
}

.install-banner__text {
  flex: 1;
  min-width: 0;
}

.install-banner__title {
  font-weight: 600;
  line-height: 1.2;
  margin: 0;
}

.install-banner__subtitle {
  font-size: 0.8125rem;
  opacity: 0.7;
  line-height: 1.25;
  margin: 0;
}

.install-banner__actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
}

.banner-slide-enter-active,
.banner-slide-leave-active {
  transition:
    transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 200ms ease;
}

.banner-slide-enter-from,
.banner-slide-leave-to {
  transform: translateY(120%);
  opacity: 0;
}
</style>
