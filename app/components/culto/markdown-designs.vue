<script lang="ts" setup>
import type { Background, CultoItem } from "~~/lib/culto";

import { designExtras, slideWithDesign } from "~/utils/culto/deck-order";
import { appendToSlide, parseDeck, setSlideMeta, slidePage } from "~/utils/culto/markdown";

// The designs a slide can have, each one drawn with the slide's own words
// (NN/g: recognition rather than recall): what is seen is what it will be.
// Under the view on a computer, in a sheet on a phone.
const props = defineProps<{
  /** The slide's index (DeckSlide.index). */
  index: number;
  background?: Background;
  /** In rows (a phone's sheet), instead of one line that goes sideways. */
  rows?: boolean;
}>();
const markdown = defineModel<string>({ required: true });

const DESIGNS = [
  { id: "cover", label: "Portada" },
  { id: "section", label: "Sección" },
  { id: "default", label: "Texto" },
  { id: "quote", label: "Cita" },
  { id: "statement", label: "Frase grande" },
  { id: "image-right", label: "Imagen a la derecha" },
  { id: "image-left", label: "Imagen a la izquierda" },
  { id: "image", label: "Solo imagen" },
  { id: "two-cols", label: "Dos columnas" },
  { id: "fact", label: "Un dato" },
  { id: "compare", label: "Comparación" },
  { id: "cards", label: "Tarjetas" },
  { id: "steps", label: "Pasos" },
  { id: "timeline", label: "Línea de tiempo" },
  { id: "stats", label: "Cifras" },
  { id: "checklist", label: "Verificación" },
  { id: "acrostic", label: "Acróstico" },
  { id: "agenda", label: "Agenda" },
];

const slide = computed(() => parseDeck(markdown.value).slides.find(s => s.index === props.index));
const written = computed(() => typeof slide.value?.meta.layout === "string"
  ? slide.value.meta.layout.toLowerCase()
  : "");
/** The one it has: written, or the one its place and its text give it. */
const chosen = computed(() => {
  if (written.value || !slide.value)
    return written.value;
  if (slide.value.index === 0)
    return "cover";
  return slidePage(slide.value, "d:").layout === "quote"
    ? "quote"
    : "default";
});

// Drawn a moment after the last key, not at each one.
const source = refDebounced(computed(() => ({ text: markdown.value, index: props.index })), 300);
const items = computed<CultoItem[]>(() => DESIGNS.map(d => ({
  id: `design-${d.id}`,
  kind: "markdown" as const,
  title: "",
  markdown: slideWithDesign(source.value.text, source.value.index, d.id),
  ...(props.background
    ? { background: props.background }
    : {}),
})));
const { entries } = useCultoScreens(items);
const screenOf = (id: string) => wholeFirstPage(entries.value.find(e => e.item.id === `design-${id}`));

// The one it has, in sight in the line (which goes sideways): only the line moves.
const list = useTemplateRef<HTMLElement>("list");
watch([
  chosen,
  () => props.index,
  list,
], () => {
  const line = list.value;
  const one = line?.querySelector<HTMLElement>("[aria-checked=true]");
  if (!line || !one || props.rows)
    return;
  const l = line.getBoundingClientRect();
  const o = one.getBoundingClientRect();
  if (o.left < l.left || o.right > l.right)
    line.scrollBy({ left: o.left - l.left - (l.width - o.width) / 2 });
}, { flush: "post" });

function choose(id: string | null) {
  const s = slide.value;
  if (!s)
    return;
  const extras = id
    ? designExtras(id, s.meta, s.content)
    : {};
  let text = setSlideMeta(markdown.value, s.index, "layout", id);
  if (extras.image)
    text = setSlideMeta(text, s.index, "image", extras.image);
  if (extras.append)
    text = appendToSlide(text, s.index, extras.append);
  markdown.value = text;
}
</script>

<template>
  <section
    class="md-designs"
    :class="{ 'md-designs--rows': rows }"
    aria-label="Diseño de la diapositiva"
    data-markdown-designs
  >
    <div
      ref="list"
      v-scroll-fade
      class="md-designs__list"
      role="radiogroup"
      aria-label="Diseño"
    >
      <button
        v-for="d in DESIGNS"
        :key="d.id"
        type="button"
        role="radio"
        class="md-design"
        :aria-checked="chosen === d.id"
        :data-design="d.id"
        @click="choose(d.id)"
      >
        <span class="md-design__screen">
          <CultoScreen v-if="screenOf(d.id)" :screen="screenOf(d.id)" />
        </span>
        <span class="md-design__name">{{ d.label }}</span>
      </button>
    </div>
    <button
      v-if="written"
      type="button"
      class="md-designs__auto"
      title="Portada si es la primera; cita si solo tiene una; texto en las demás"
      data-design-auto
      @click="choose(null)"
    >
      <UIcon name="i-tabler-wand" class="size-4" />
      Dejar que Acapela elija el diseño
    </button>
  </section>
</template>

<style scoped>
.md-designs {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.md-designs__list {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 4px;
}
.md-design {
  flex: 0 0 7.5rem;
  min-width: 0;
  border-radius: 10px;
  color: var(--ui-text-muted);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  text-align: start;
}
.md-design__screen {
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 8px;
  background: var(--ui-bg-elevated);
  box-shadow: 0 0 0 1px var(--ui-border);
  pointer-events: none;
}
.md-design__name {
  display: block;
  overflow: hidden;
  padding: 4px 2px 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.md-design:hover .md-design__screen {
  box-shadow: 0 0 0 2px var(--ui-border-accented);
}
.md-design[aria-checked="true"] {
  color: var(--ui-primary);
}
.md-design[aria-checked="true"] .md-design__screen {
  box-shadow: 0 0 0 3px var(--ui-primary);
}
.md-design:focus-visible,
.md-designs__auto:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.md-designs__auto {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: start;
  padding: 4px;
  border-radius: 8px;
  color: var(--ui-text-muted);
  cursor: pointer;
  font-size: 13px;
}
.md-designs__auto:hover {
  color: var(--ui-text-highlighted);
}
.md-designs--rows .md-designs__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
  overflow: visible;
}
.md-designs--rows .md-designs__auto {
  min-height: 44px;
}
</style>
