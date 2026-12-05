<script lang="ts" setup>
import { es } from "@nuxt/ui/locale";

setupPageHeader();

// Reading settings on <html> (as in Superbiblia): dialogs and sheets are
// teleported to <body>, so <html> is the one ancestor everything shares.
// main.css turns each attribute into a CSS variable.
const { readingFont, lineHeightStep, marginStep, appFont, stanzaLabels } = useReadingPreferences();
useHead({
  htmlAttrs: {
    "data-app-font": appFont,
    "data-reading-font": readingFont,
    "data-reading-line-height": lineHeightStep,
    "data-reading-margin": marginStep,
    "data-stanza-labels": stanzaLabels,
  },
});

const { status, error } = useSongbookWorker();
const songbookStore = useSongbookStore();
// The projector window shows only slides: no loader, pickers or dialogs.
const route = useRoute();
// The TV following a room (/tv) is a projector too.
const isProjector = computed(() => route.name === "projector" || route.name === "tv");

// Show the first-run picker only after the manifest is loaded (so we know
// what songbooks to offer) AND while no songbook is currently selected.
// Not on the home page: it explains Acapela and offers the songbooks itself.
// Not on the remote either: the presenter scans it in the middle of the
// service, and the hymns it shows come with the program. Nor on the Android
// app's page, which is read before having Acapela at all.
const NO_PICKER = new Set(["/", "/mando", "/android"]);
const showFirstRunOverlay = computed(
  () => songbookStore.manifest.length > 0 && !songbookStore.currentId && !isProjector.value && !NO_PICKER.has(route.path),
);
</script>

<template>
  <!-- Nuxt UI in Spanish: its calendar, labels and announcements. -->
  <UApp :locale="es">
    <NuxtPwaManifest />
    <AppBootLoader v-if="!isProjector" :status="status" :error="error" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <AppSongbookSelector v-if="showFirstRunOverlay" />
    <AppInstallBanner />
    <AppUpdateToast />
    <AppApkUpdate />
    <AppUndoToast />
    <AppMovedDialog v-if="!isProjector" />
  </UApp>
</template>
