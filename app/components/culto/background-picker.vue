<script setup lang="ts">
import type { Background, ScreenMoment } from "~~/lib/culto";

import { GALLERY, galleryThumb, isLightGallery } from "~/utils/culto/backgrounds";
import { importImage, mediaUrl } from "~/utils/culto/media";

// What is behind the text: one of Acapela's gallery (the ones for this
// moment first), a colour or a picture of the church's own. With `inherit`,
// «Predeterminado» leaves the element on the theme's, shown with its
// picture (NN/g: show the value rather than name it).
const props = defineProps<{
  inherit?: boolean;
  /** The element's moment, to offer its backgrounds first. */
  moment?: ScreenMoment | "reading";
  /** Its name ("Santa Cena"), for the heading of those. */
  momentLabel?: string;
  /** What «Predeterminado» gives, when not the theme's (a slide gets its element's). */
  inherited?: Background;
  /** Where that one is changed. */
  inheritedNote?: string;
}>();
const model = defineModel<Background | undefined>();

const SWATCHES = [
  "#1c1b22",
  "#0f2a24",
  "#1d2a44",
  "#3b1f2b",
  "#f0eadc",
  "#ffffff",
];

type Kind = "inherit" | "gallery" | "color" | "image";
/** «Imagen propia» chosen, its picture still to come: dropped or picked. */
const wantImage = ref(false);
const kind = computed<Kind>(() => {
  if (wantImage.value && model.value?.kind !== "image")
    return "image";
  const k = model.value?.kind;
  if (!k) {
    return props.inherit
      ? "inherit"
      : "gallery";
  }
  return k === "acapela"
    ? "gallery"
    : k;
});

const items = computed(() => [
  ...(props.inherit
    ? [
        { label: "Predeterminado", value: "inherit" },
      ]
    : []),
  { label: "Galería", value: "gallery" },
  { label: "Color", value: "color" },
  { label: "Imagen propia", value: "image" },
]);

// The gallery: Acapela's cross and the illustrations, the moment's first.
type Tile = { key: string; label: string; thumb: string; value: Background };
const CROSS: Tile = {
  key: "acapela",
  label: "La cruz al amanecer",
  thumb: "/img/background-fullscreen.webp",
  value: { kind: "acapela" },
};
// Dark and light ones apart: dark text goes on the light ones.
const tone = ref<"dark" | "light">(model.value?.kind === "gallery" && isLightGallery(model.value.id)
  ? "light"
  : "dark");
const toneItems = [
  { label: "Oscuros", value: "dark" },
  { label: "Claros", value: "light" },
];
const tiles = computed(() => {
  const all: Tile[] = GALLERY
    .filter(g => !!g.light === (tone.value === "light"))
    .map(g => ({
      key: g.id,
      label: g.label,
      thumb: galleryThumb(g.id),
      value: { kind: "gallery", id: g.id },
    }));
  const mine = props.moment
    ? all.filter(t => GALLERY.find(g => g.id === t.key)!.for.includes(props.moment!))
    : [];
  const rest = all.filter(t => !mine.includes(t));
  return {
    mine,
    rest: tone.value === "dark"
      ? [CROSS, ...rest]
      : rest,
  };
});
function isChosen(tile: Tile) {
  const v = model.value;
  if (tile.value.kind === "acapela")
    return v?.kind === "acapela" || (!v && !props.inherit);
  return v?.kind === "gallery" && tile.value.kind === "gallery" && v.id === tile.value.id;
}

const fileInput = useTemplateRef<HTMLInputElement>("file");
const busy = ref(false);

function setKind(value: Kind) {
  wantImage.value = value === "image";
  if (value === "inherit") {
    model.value = undefined;
  }
  else if (value === "gallery") {
    if (model.value?.kind !== "gallery" && model.value?.kind !== "acapela")
      model.value = tiles.value.mine[0]?.value ?? { kind: "acapela" };
  }
  else if (value === "color") {
    model.value = {
      kind: "color",
      color: model.value?.kind === "color"
        ? model.value.color
        : SWATCHES[0]!,
    };
  }
}

const error = ref("");
async function useFile(file: File) {
  error.value = "";
  if (!file.type.startsWith("image/")) {
    error.value = `«${file.name}» no es una imagen.`;
    return;
  }
  busy.value = true;
  try {
    model.value = { kind: "image", mediaId: await importImage(file, file.name) };
    wantImage.value = false;
  }
  catch (err) {
    error.value = `No se pudo leer la imagen: ${err instanceof Error
      ? err.message
      : String(err)}`;
  }
  finally {
    busy.value = false;
  }
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (file)
    await useFile(file);
}

// A picture of this device dropped anywhere on the picker becomes the
// background («Imagen propia»): the page does not take it for a service file.
const dragging = ref(false);
function carriesImage(e: DragEvent) {
  return [
    ...(e.dataTransfer?.items ?? []),
  ].some(i => i.kind === "file" && i.type.startsWith("image/"));
}
function onDragOver(e: DragEvent) {
  if (!carriesImage(e))
    return;
  e.preventDefault();
  e.stopPropagation();
  if (e.dataTransfer)
    e.dataTransfer.dropEffect = "copy";
  dragging.value = true;
}
function onDragLeave(e: DragEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null))
    dragging.value = false;
}
async function onDrop(e: DragEvent) {
  dragging.value = false;
  const file = [
    ...(e.dataTransfer?.files ?? []),
  ].find(f => f.type.startsWith("image/"));
  if (!file)
    return;
  e.preventDefault();
  e.stopPropagation();
  await useFile(file);
}

const culto = useCultoStore();
const inheritedThumb = useBackgroundThumb(() => props.inherited ?? culto.theme.background);

const preview = ref<string | null>(null);
watchEffect(async () => {
  preview.value = model.value?.kind === "image"
    ? await mediaUrl(model.value.mediaId)
    : null;
});
</script>

<template>
  <div
    class="background-picker relative flex flex-col gap-3 rounded-item"
    :class="{ 'background-picker--drop': dragging }"
    data-background-picker
    @dragenter="onDragOver"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <!-- An image being dragged over it: where it goes. -->
    <div
      v-if="dragging"
      class="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-item border-2 border-dashed border-primary bg-default/85 backdrop-blur-[2px]"
    >
      <p class="flex items-center gap-2 text-sm font-semibold text-primary">
        <UIcon name="i-tabler-photo-down" class="size-5" />
        Suelta la imagen para usarla de fondo
      </p>
    </div>
    <URadioGroup
      :model-value="kind"
      :items="items"
      orientation="horizontal"
      variant="card"
      size="sm"
      @update:model-value="v => setKind(v as Kind)"
    />
    <!-- The one every screen has unless it has its own. -->
    <div v-if="kind === 'inherit'" class="flex items-center gap-3">
      <span class="h-14 aspect-video shrink-0 rounded-tile ring-1 ring-default bg-muted" :style="inheritedThumb" aria-hidden="true" />
      <p class="text-sm text-muted">
        {{ inheritedNote ?? "El mismo de todo el culto. Se cambia en ⋯ › Tema de la iglesia." }}
      </p>
    </div>
    <!-- The gallery -->
    <div v-if="kind === 'gallery'" class="flex flex-col gap-3">
      <UTabs
        v-model="tone"
        :items="toneItems"
        :content="false"
        size="sm"
        class="w-full sm:w-64"
        aria-label="Fondos oscuros o claros"
      />
      <template v-for="group in [{ name: momentLabel ? `Para ${momentLabel}` : '', list: tiles.mine }, { name: tiles.mine.length ? 'Más fondos' : '', list: tiles.rest }]" :key="group.name">
        <div v-if="group.list.length" class="flex flex-col gap-1.5">
          <p v-if="group.name" class="text-xs font-bold uppercase tracking-wider text-muted">
            {{ group.name }}
          </p>
          <div class="grid grid-cols-3 gap-2" role="radiogroup" :aria-label="group.name || 'Fondos de Acapela'">
            <button
              v-for="tile in group.list"
              :key="tile.key"
              type="button"
              role="radio"
              class="group relative aspect-video overflow-hidden rounded-tile ring-1 ring-default"
              :class="{ 'ring-[3px] ring-primary': isChosen(tile) }"
              :aria-checked="isChosen(tile)"
              :aria-label="tile.label"
              :title="tile.label"
              @click="model = tile.value"
            >
              <img
                :src="tile.thumb"
                alt=""
                loading="lazy"
                class="size-full object-cover transition-transform group-hover:scale-105"
              >
              <UIcon v-if="isChosen(tile)" name="i-tabler-circle-check-filled" class="absolute top-1 right-1 size-5 text-white drop-shadow" />
            </button>
          </div>
        </div>
      </template>
    </div>

    <div v-if="model?.kind === 'color'" class="flex flex-wrap items-center gap-2">
      <button
        v-for="c in SWATCHES"
        :key="c"
        type="button"
        class="size-9 rounded-full ring-1 ring-default"
        :class="{ 'ring-2 ring-primary ring-offset-2 ring-offset-default': model.color === c }"
        :style="{ background: c }"
        :aria-label="`Color ${c}`"
        :aria-pressed="model.color === c"
        @click="model = { kind: 'color', color: c }"
      />
      <label class="size-9 rounded-full ring-1 ring-default grid place-items-center cursor-pointer overflow-hidden relative" title="Otro color">
        <UIcon name="i-tabler-palette" class="size-5 opacity-70" />
        <input
          type="color"
          class="absolute inset-0 opacity-0 cursor-pointer"
          :value="model.color"
          aria-label="Elegir otro color"
          @input="e => model = { kind: 'color', color: (e.target as HTMLInputElement).value }"
        >
      </label>
    </div>
    <!-- Imagen propia: dropped here, or picked. -->
    <div
      v-if="kind === 'image'"
      class="flex items-center gap-3 rounded-item border-2 border-dashed border-default p-3"
      data-background-drop
    >
      <img
        v-if="model?.kind === 'image' && preview"
        :src="preview"
        alt=""
        class="h-16 aspect-video shrink-0 object-cover rounded-tile ring-1 ring-default"
      >
      <span v-else class="grid h-16 aspect-video shrink-0 place-items-center rounded-tile bg-muted text-muted" aria-hidden="true">
        <UIcon name="i-tabler-photo-down" class="size-6" />
      </span>
      <div class="flex min-w-0 flex-col items-start gap-1.5">
        <p class="text-sm text-muted">
          {{ model?.kind === 'image' ? 'Arrastra otra imagen aquí para cambiarla, o' : 'Arrastra aquí una imagen de tu dispositivo, o' }}
        </p>
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-tabler-photo"
          :label="model?.kind === 'image' ? 'Elegir otra' : 'Elegir archivo'"
          :loading="busy"
          @click="fileInput?.click()"
        />
      </div>
    </div>
    <p v-if="error" class="text-xs text-error">
      {{ error }}
    </p>
    <input
      ref="file"
      type="file"
      accept="image/*"
      class="hidden"
      @change="onFile"
    >
  </div>
</template>
