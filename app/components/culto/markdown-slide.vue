<script setup lang="ts">
import type { RevealKind, TextAlign } from "~~/lib/culto";

import { hasSides, parseDeck, partsOf, setSlideMeta, slidePage } from "~/utils/culto/markdown";
import { REVEAL_LABELS } from "~~/lib/culto";

// How the chosen slide looks, set by hand instead of written: its alignment,
// where its title goes, how its clicks appear and whether it is projected.
// Its design is chosen under the view (markdown-designs.vue) and its
// background among its elements (markdown-element.vue). Each choice is
// written in the slide's frontmatter (align:, heading:, animate:, hide:), so
// the text stays the only source and still opens in Slidev.
const props = defineProps<{
  /** The slide's index (DeckSlide.index). */
  index: number;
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

// ------------------------------------------------------------ picture
const image = computed(() => typeof meta.value.image === "string"
  ? meta.value.image.trim()
  : "");
const galleryOpen = ref(false);

const layout = computed(() => typeof meta.value.layout === "string"
  ? meta.value.layout.toLowerCase()
  : "auto");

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
  { label: "Arriba", value: "top" },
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

// ------------------------------------------------------------ list
// How the list beside a picture or in a column is drawn (`parts:`); on the
// other slides that is their design.
const hasSideList = computed(() => hasSides(meta.value) && /^\s*(?:[-*+]|\d+\.)\s/m.test(slide.value?.content ?? ""));
const LISTS = [
  { label: "Puntos", value: "auto" },
  { label: "Pasos", value: "steps" },
  { label: "Tarjetas", value: "cards" },
  { label: "Línea de tiempo", value: "timeline" },
  { label: "Cifras", value: "stats" },
  { label: "Verificación", value: "checklist" },
  { label: "Acróstico", value: "acrostic" },
];
const listParts = computed({
  get: () => partsOf(meta.value) ?? "auto",
  set: (value: string) => setMeta([
    "parts",
    value === "auto"
      ? null
      : value,
  ]),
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
    data-markdown-slide
    :aria-label="`Diapositiva ${deck.slides.indexOf(slide) + 1} de ${deck.slides.length}`"
  >
    <UFormField v-if="layout.startsWith('image') && !image" label="Imagen" help="Las de la galería también llegan al televisor y a los teléfonos; tus fotos, solo al proyector.">
      <div class="flex items-center gap-3">
        <UPopover v-model:open="galleryOpen" :content="{ align: 'start' }">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-tabler-photo"
            label="Elegir imagen"
            data-slide-choose-image
          />
          <template #content>
            <CultoPicturePicker @pick="refs => { setMeta(['image', refs[0]!]); galleryOpen = false }" />
          </template>
        </UPopover>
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

    <UFormField v-if="hasSideList" label="La lista, como" help="Con «Título: texto» en cada punto, el título va aparte.">
      <USelect
        v-model="listParts"
        :items="LISTS"
        class="w-full"
        data-slide-parts
      />
    </UFormField>

    <UFormField v-if="hasClicks" label="Al hacer clic" help="Cómo aparece cada punto: solo se mueve el que llega.">
      <USelect
        v-model="reveal"
        :items="REVEALS"
        class="w-full"
        data-slide-reveal
      />
    </UFormField>

    <USwitch v-model="hidden" label="No proyectar" description="Se queda aquí, pero no sale en la pantalla." />
  </section>
</template>
