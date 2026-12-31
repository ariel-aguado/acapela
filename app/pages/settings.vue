<script lang="ts" setup>
const songbookStore = useSongbookStore();
const { manifest, currentId } = storeToRefs(songbookStore);
const { status } = useSongbookWorker();
const { canInstall, install, isInstalled } = usePwaInstall();
const { shareApp } = useShareApp();

// Favorites are kept per songbook; read the stored map directly so each
// songbook shows its own count, not the current one's.
const favoritesBySongbook = useLocalStorage<Record<string, number[]>>("favoritesBySongbook", {});

// Bibles feed Culto's readings, a desktop task: on the phone Ajustes stays
// about the hymnal (same breakpoint as the Culto button in the header).
const isLarge = useMediaQuery("(min-width: 1024px)");

const platform = usePlatform();
const isIos = platform.ios;

// The church's look on the projector (the same dialog as in the editor).
const church = useChurch();
const showTheme = ref(false);

// The first time here, the settings' tour (see utils/guide-tours.ts).
onMounted(() => useGuide().autoStart("ajustes"));

async function choose(id: string) {
  if (id === currentId.value || status.value === "loading")
    return;
  await songbookStore.selectSongbook(id);
}

function favCount(id: string) {
  return favoritesBySongbook.value[id]?.length ?? 0;
}

const songbookItems = computed(() => manifest.value.map((sb) => {
  const n = favCount(sb.id);
  const parts = [
    sb.count
      ? `${sb.count} himnos`
      : "",
    n
      ? `${n} ${n === 1
        ? "favorito"
        : "favoritos"}`
      : "",
  ].filter(Boolean);
  return {
    label: sb.name,
    value: sb.id,
    description: parts.join(" · "),
  };
}));
</script>

<template>
  <div class="page-scroll">
    <!-- Desktop: the app's container in two columns that each run on their
      own (no row lines them up, so no gap opens under a short section):
      the hymnal, the Bibles and the app on the left, the appearance on the
      right. On the phone: hymnal, appearance, app. -->
    <div class="w-full max-w-2xl lg:max-w-7xl mx-auto px-4 py-4 flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:gap-x-12 lg:items-start">
      <div class="contents lg:flex lg:flex-col lg:gap-8">
        <!-- Himnario -->
        <fieldset class="order-1 lg:order-none flex flex-col gap-2" data-guia="ajustes-himnario">
          <legend class="font-medium mb-2">
            Himnario
          </legend>
          <URadioGroup
            :model-value="currentId"
            :items="songbookItems"
            variant="table"
            size="lg"
            :disabled="status === 'loading'"
            :ui="{ item: 'min-h-16 items-center', label: 'font-semibold' }"
            @update:model-value="v => choose(String(v))"
          >
            <template #label="{ item }">
              <span class="inline-flex items-center gap-2">
                {{ item.label }}
                <UIcon
                  v-if="status === 'loading' && item.value === currentId"
                  name="i-tabler-loader-2"
                  class="size-4 animate-spin"
                  aria-label="Cargando"
                />
              </span>
            </template>
          </URadioGroup>
          <p class="text-sm opacity-70">
            Tus favoritos y el último himno abierto se guardan por separado en cada himnario.
          </p>
        </fieldset>

        <AppBibleVersions v-if="isLarge" data-guia="ajustes-biblias" />

        <!-- App -->
        <section class="order-4 lg:order-none flex flex-col gap-2" aria-labelledby="s-app" data-guia="ajustes-app">
          <h2 id="s-app" class="font-medium">
            Aplicación
          </h2>
          <div class="rounded-panel bg-default shadow-card divide-y divide-default overflow-hidden">
            <!-- The web app, on every device (use-platform.ts). In the Android
              app, nothing to install. -->
            <div v-if="!platform.native" class="flex items-center gap-3 px-4 min-h-16 py-3" data-settings-install>
              <AppIcon class="size-10" />
              <div class="flex-1 flex flex-col">
                <span class="font-semibold">Instalar en este dispositivo</span>
                <span class="text-sm opacity-70">
                  <template v-if="isInstalled">Ya está instalada. Funciona sin conexión.</template>
                  <template v-else-if="canInstall">Abre más rápido y funciona sin conexión.</template>
                  <template v-else-if="isIos">En Safari, toca <em>Compartir</em> y luego <em>Agregar a pantalla de inicio</em>.</template>
                  <template v-else>Abre el menú del navegador y elige <em>Instalar app</em> o <em>Agregar a la pantalla de inicio</em>.</template>
                </span>
              </div>
              <UButton
                v-if="canInstall && !isInstalled"
                size="lg"
                label="Instalar"
                @click="install"
              />
            </div>
            <!-- In a browser on Android, besides: the APK, which projects on the TV. -->
            <NuxtLink
              v-if="platform.android"
              to="/android"
              class="flex items-center gap-3 px-4 min-h-14 py-3 hover:bg-muted"
              data-settings-android
            >
              <Icon
                name="tabler:cast"
                size="22"
                class="opacity-70 shrink-0"
                aria-hidden="true"
              />
              <span class="flex-1 flex flex-col">
                <span class="font-semibold">Proyectar en el televisor</span>
                <span class="text-sm opacity-70">Con la app para Android diriges el culto desde el teléfono.</span>
              </span>
              <UIcon name="i-tabler-chevron-right" class="size-5 opacity-60" />
            </NuxtLink>
            <button type="button" class="w-full flex items-center gap-3 px-4 min-h-14 text-start hover:bg-muted" @click="shareApp">
              <Icon
                name="tabler:share"
                size="22"
                class="opacity-70 shrink-0"
                aria-hidden="true"
              />
              <span class="flex-1 flex flex-col">
                <span class="font-semibold">Compartir Acapela</span>
                <span class="text-sm opacity-70">Envía el enlace a quien quieras.</span>
              </span>
            </button>
            <!-- The service from the phone (on a computer it is in the
              header): prepared here or on the computer, led from here. -->
            <NuxtLink
              v-if="!isLarge"
              to="/culto"
              class="flex items-center gap-3 px-4 min-h-14 hover:bg-muted"
              data-settings-culto
            >
              <Icon
                name="tabler:presentation"
                size="22"
                class="opacity-70 shrink-0"
                aria-hidden="true"
              />
              <span class="flex-1 flex flex-col">
                <span class="font-semibold">Preparar y proyectar el culto</span>
                <span class="text-sm opacity-70">Prepáralo aquí o en la computadora, y dirígelo desde el teléfono.</span>
              </span>
              <Icon
                name="tabler:chevron-right"
                size="20"
                class="opacity-50"
                aria-hidden="true"
              />
            </NuxtLink>
            <NuxtLink to="/guia" class="flex items-center gap-3 px-4 min-h-14 hover:bg-muted" data-guia="ajustes-guia">
              <Icon
                name="tabler:help-circle"
                size="22"
                class="opacity-70 shrink-0"
                aria-hidden="true"
              />
              <span class="flex-1 flex flex-col">
                <span class="font-semibold">Guía</span>
                <span class="text-sm opacity-70">Recorridos por la app y preguntas frecuentes.</span>
              </span>
              <Icon
                name="tabler:chevron-right"
                size="20"
                class="opacity-50"
                aria-hidden="true"
              />
            </NuxtLink>
            <NuxtLink to="/about" class="flex items-center gap-3 px-4 min-h-14 hover:bg-muted">
              <Icon
                name="tabler:info-circle"
                size="22"
                class="opacity-70 shrink-0"
                aria-hidden="true"
              />
              <span class="flex-1 font-semibold">Acerca de Acapela</span>
              <Icon
                name="tabler:chevron-right"
                size="20"
                class="opacity-50"
                aria-hidden="true"
              />
            </NuxtLink>
          </div>
        </section>
      </div>

      <div class="contents lg:flex lg:flex-col lg:gap-8">
        <!-- Apariencia: the same controls as the reading view's "Aa" sheet -->
        <section class="order-2 lg:order-none flex flex-col gap-2" aria-labelledby="s-appearance" data-guia="ajustes-apariencia">
          <h2 id="s-appearance" class="font-medium">
            Apariencia
          </h2>
          <div class="rounded-panel bg-default shadow-card p-4 flex flex-col gap-6">
            <AppReadingSettings />
            <AppThemeControl />
          </div>
        </section>

        <!-- Tu iglesia: the projection theme's permanent place, the same
        dialog as in the service's editor. -->
        <section class="order-3 lg:order-none flex flex-col gap-2" aria-labelledby="s-church" data-settings-church>
          <h2 id="s-church" class="font-medium">
            Tu iglesia
          </h2>
          <button
            type="button"
            class="w-full flex items-center gap-3 rounded-panel bg-default shadow-card px-4 min-h-16 py-3 text-start hover:bg-muted"
            @click="showTheme = true"
          >
            <span class="grid size-10 shrink-0 place-items-center overflow-hidden rounded-item bg-muted ring-1 ring-(--ui-border)">
              <img
                v-if="church.logoUrl.value"
                :src="church.logoUrl.value"
                alt=""
                class="size-full object-contain p-0.5"
              >
              <UIcon v-else name="i-tabler-building-church" class="size-5 text-primary" />
            </span>
            <span class="flex-1 min-w-0 flex flex-col">
              <span class="font-semibold truncate">{{ church.name.value || 'Nombre y logo de tu iglesia' }}</span>
              <span class="text-sm opacity-70">El nombre, el logo, el fondo y la letra de las diapositivas del culto. Se guarda en este dispositivo y viaja con el culto al descargarlo como archivo.</span>
            </span>
            <UIcon name="i-tabler-chevron-right" class="size-5 opacity-60 shrink-0" />
          </button>
        </section>
      </div>
    </div>
    <CultoThemeDialog v-model:open="showTheme" />
  </div>
</template>
