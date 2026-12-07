<script setup lang="ts">
import type { Background, RevealKind, TextAlign } from "~~/lib/culto";

import { galleryByName, galleryThumb } from "~/utils/culto/backgrounds";
import { appendToSlide, backgroundValue, parseDeck, setSlideMeta, slideBackground, slidePage } from "~/utils/culto/markdown";
import { mediaUrl } from "~/utils/culto/media";
import { REVEAL_LABELS } from "~~/lib/culto";

// The slide where the cursor is, set by hand instead of written: its
// layout, its picture, its alignment, its background and whether it is
// projected. Each choice is written in the slide's frontmatter (layout:,
// image:, align:, heading:, background:, hide:), so the text stays the only source
// and still opens in Slidev.
const props = defineProps<{
  /** The slide's index (DeckSlide.index). */
  index: number;
  /** The element's background, which a slide without its own has. */
  inherited?: Background;
  /** Inside the editor's «Ajustes» panel: without its own frame. */
  bare?: boolean;
}>();
const markdown = defineModel<string>({ required: true });

const deck = computed(() => parseDeck(markdown.value));
const slide = computed(() => deck.value.slides.find(s => s.index === props.index) ?? deck.value.slides[0]);
const meta = computed(() => slide.value?.meta ?? {});

/** Keys of its frontmatter set (null: taken away), in one change of the text. */
function setMeta(...changes: [key: string, value: string | null][]) {
  const s = slide.value;
  if (s)
    markdown.value = changes.reduce((text, [key, value]) => setSlideMeta(text, s.index, key, value), markdown.value);
}

const heading = computed(() => {
  const s = slide.value;
  if (!s)
    return "";
  return /^#{1,3} (\S.*)$/m.exec(s.content)?.[1]?.replace(/[*_`]/g, "").trim()
    ?? s.content.split("\n").find(l => l.trim() && !l.trim().startsWith("<"))?.replace(/^[>\-*\d.\s]+/, "").trim()
    ?? "";
});

// ------------------------------------------------------------ picture
const image = computed(() => typeof meta.value.image === "string"
  ? meta.value.image.trim()
  : "");
const imageUrl = ref("");
watch(image, async (value) => {
  const id = /^media:([\w-]+)$/.exec(value)?.[1];
  imageUrl.value = id
    ? await mediaUrl(id) ?? ""
    : galleryByName(value)
      ? galleryThumb(galleryByName(value)!.id)
      : /^https:\/\//i.test(value)
        ? value
        : "";
}, { immediate: true });
const galleryOpen = ref(false);

// ------------------------------------------------------------ layout
const LAYOUTS = [
  { label: "Automático", value: "auto" },
  { label: "Portada", value: "cover" },
  { label: "Texto", value: "default" },
  { label: "Cita", value: "quote" },
  { label: "Imagen (sola, o con el texto debajo)", value: "image" },
  { label: "Imagen a la izquierda, texto al lado", value: "image-left" },
  { label: "Texto, e imagen a la derecha", value: "image-right" },
  { label: "Dos columnas (::right:: empieza la segunda)", value: "two-cols" },
  { label: "Sección (un separador: «Segundo punto»)", value: "section" },
  { label: "Dato (un número grande y su explicación)", value: "fact" },
  { label: "Frase (una sola, grande)", value: "statement" },
  { label: "Agenda (las horas en columna)", value: "agenda" },
];
const layout = computed({
  get: () => typeof meta.value.layout === "string"
    ? meta.value.layout.toLowerCase()
    : "auto",
  set: (value: string) => {
    const s = slide.value;
    if (!s)
      return;
    const text = setSlideMeta(markdown.value, s.index, "layout", value === "auto"
      ? null
      : value);
    // Two columns: where the second one starts, at the end, to write in it.
    markdown.value = value === "two-cols" && !/^::right::\s*$/m.test(s.content)
      ? appendToSlide(text, s.index, "::right::")
      : text;
  },
});
// One written by hand that is not offered (two-cols, section…): shown as it is.
const layoutItems = computed(() => LAYOUTS.some(l => l.value === layout.value)
  ? LAYOUTS
  : [
      ...LAYOUTS,
      { label: layout.value, value: layout.value },
    ]);
const autoHelp = computed(() => slide.value?.index === 0
  ? "Automático: la primera es una portada."
  : "Automático: texto, o una cita si solo tiene una.");

// ------------------------------------------------------------ alignment
const ALIGNS: { label: string; value: TextAlign | "auto"; icon: string }[] = [
  { label: "Automática", value: "auto", icon: "i-tabler-wand" },
  { label: "Izquierda", value: "start", icon: "i-tabler-align-left" },
  { label: "Centro", value: "center", icon: "i-tabler-align-center" },
  { label: "Derecha", value: "end", icon: "i-tabler-align-right" },
];
const align = computed(() => typeof meta.value.align === "string" && ALIGNS.some(a => a.value === meta.value.align)
  ? meta.value.align
  : "auto");

// ------------------------------------------------------------ title
// Where the title of a text slide goes (`heading:`): at the top on the
// left, or together with the text in the middle. Only with a title.
const HEADINGS: { label: string; value: "auto" | "top" | "middle" }[] = [
  { label: "Automático", value: "auto" },
  { label: "Arriba a la izquierda", value: "top" },
  { label: "Con el texto", value: "middle" },
];
const hasHeading = computed(() => {
  if (!slide.value)
    return false;
  const page = slidePage(slide.value, "h:");
  return page.layout === "text" && !!page.title;
});
const headingPlace = computed(() => meta.value.heading === "top" || meta.value.heading === "middle"
  ? meta.value.heading
  : "auto");

// ------------------------------------------------------------ background
const background = computed({
  get: () => slideBackground(meta.value.background),
  set: (value: Background | undefined) => {
    const written = value
      ? backgroundValue(value)
      : null;
    // «#» starts a comment in YAML: Slidev needs the colour in quotes.
    setMeta([
      "background",
      written?.startsWith("#")
        ? `"${written}"`
        : written,
    ]);
  },
});

// ------------------------------------------------------------ clicks
// How what comes with a click appears (`animate:`): only with clicks.
const hasClicks = computed(() => /<v-clicks?\b/i.test(slide.value?.content ?? ""));
const REVEALS = [
  { label: "Como la presentación (subir)", value: "auto" },
  ...(Object.entries(REVEAL_LABELS) as [RevealKind, string][]).map(([value, label]) => ({ label, value })),
];
const reveal = computed({
  get: () => typeof meta.value.animate === "string" && meta.value.animate in REVEAL_LABELS
    ? meta.value.animate
    : "auto",
  set: (value: string) => setMeta([
    "animate",
    value === "auto"
      ? null
      : value,
  ]),
});

const hidden = computed({
  get: () => meta.value.hide === true || meta.value.disabled === true,
  set: (value: boolean) => {
    setMeta(["disabled", null], [
      "hide",
      value
        ? "true"
        : null,
    ]);
  },
});
</script>

<template>
  <section
    v-if="slide"
    class="flex flex-col gap-4"
    :class="bare ? '' : 'rounded-item p-3 ring-1 ring-default'"
    data-markdown-slide
    :aria-label="`Diapositiva ${deck.slides.indexOf(slide) + 1} de ${deck.slides.length}`"
  >
    <header class="flex items-start gap-3">
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Diapositiva {{ deck.slides.indexOf(slide) + 1 }} de {{ deck.slides.length }}
        </span>
        <span class="truncate text-sm font-bold text-highlighted">{{ heading || "Sin título" }}</span>
      </span>
      <USwitch v-model="hidden" label="No proyectar" size="sm" />
    </header>
    <p class="-mt-2 text-xs text-muted">
      La del cursor. Lo que elijas aquí se escribe arriba de ella, entre dos ---.
    </p>

    <UFormField label="Diseño" :help="layout === 'auto' ? autoHelp : undefined">
      <USelect
        v-model="layout"
        :items="layoutItems"
        class="w-full"
        data-slide-layout
      />
    </UFormField>

    <UFormField v-if="layout.startsWith('image')" label="Imagen" help="Las de la galería también llegan al televisor y a los teléfonos; tus fotos, solo al proyector.">
      <div class="flex items-center gap-3">
        <img
          v-if="imageUrl"
          :src="imageUrl"
          alt=""
          class="h-14 aspect-video rounded-tile object-cover ring-1 ring-default"
        >
        <UPopover v-model:open="galleryOpen" :content="{ align: 'start' }">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-tabler-photo"
            :label="image ? 'Cambiar imagen' : 'Elegir imagen'"
            data-slide-choose-image
          />
          <template #content>
            <CultoPicturePicker :selected="image" @pick="refs => { setMeta(['image', refs[0]!]); galleryOpen = false }" />
          </template>
        </UPopover>
        <code v-if="image" class="min-w-0 truncate font-mono text-xs text-muted">{{ image }}</code>
      </div>
    </UFormField>

    <UFormField v-if="layout !== 'image'" label="Alineación">
      <UFieldGroup role="radiogroup" aria-label="Alineación de la diapositiva">
        <UButton
          v-for="a in ALIGNS"
          :key="a.value"
          color="neutral"
          :variant="align === a.value ? 'solid' : 'outline'"
          :icon="a.icon"
          :aria-label="a.label"
          :title="a.label"
          role="radio"
          :aria-checked="align === a.value"
          @click="setMeta(['align', a.value === 'auto' ? null : a.value])"
        />
      </UFieldGroup>
    </UFormField>

    <UFormField v-if="hasHeading" label="Título" help="Arriba a la izquierda, o junto al texto, los dos en el medio.">
      <UFieldGroup role="radiogroup" aria-label="Dónde va el título">
        <UButton
          v-for="h in HEADINGS"
          :key="h.value"
          color="neutral"
          :variant="headingPlace === h.value ? 'solid' : 'outline'"
          :label="h.label"
          role="radio"
          :aria-checked="headingPlace === h.value"
          :data-slide-heading="h.value"
          @click="setMeta(['heading', h.value === 'auto' ? null : h.value])"
        />
      </UFieldGroup>
    </UFormField>

    <UFormField v-if="hasClicks" label="Al hacer clic" help="Cómo aparece cada punto: solo se mueve el que llega.">
      <USelect
        v-model="reveal"
        :items="REVEALS"
        class="w-full"
        data-slide-reveal
      />
    </UFormField>

    <UFormField label="Fondo">
      <CultoBackgroundPicker
        v-model="background"
        inherit
        :inherited="inherited"
        inherited-note="El de toda la presentación. Se cambia en «Presentación», más abajo."
      />
    </UFormField>
  </section>
</template>
