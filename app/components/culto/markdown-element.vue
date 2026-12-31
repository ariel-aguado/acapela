<script setup lang="ts">
import type { DeckSlide } from "~/utils/culto/markdown";
import type { SlideElement } from "~/utils/culto/slide-elements";
import type { Background } from "~~/lib/culto";

import { galleryByName, galleryThumb } from "~/utils/culto/backgrounds";
import { backgroundValue, parseDeck, partsOf, slideBackground, slidePage } from "~/utils/culto/markdown";
import { dressSlide } from "~/utils/culto/plates";
import { addItemAfter, joinPart, onlyPlaceholder, plainOf, removeElement, setElement, slideElements, splitPart } from "~/utils/culto/slide-elements";

// «Diapositiva»: the elements of the chosen slide (as Canva's layers), in a
// list; one chosen there, or by touching it in the view, takes the panel
// with its field: its words (a title, a paragraph, a point, a quote, its
// reference, the tag over the title), or its picture (another of the
// gallery, a photo of one's own, or none), a diagram's code, or the slide's
// background (under everything, as Canva's last layer). What it says is
// changed without reading Markdown.
const props = defineProps<{
  slide: DeckSlide;
  /** The element's background, which a slide without its own has. */
  inherited?: Background;
}>();
const text = defineModel<string>({ required: true });
const selected = defineModel<string | null>("selected", { required: true });

const elements = computed(() => slideElements(text.value, props.slide));
const current = computed(() => elements.value.find(e => e.id === selected.value) ?? null);

const ICONS: Record<SlideElement["kind"], string> = {
  "eyebrow": "i-tabler-tag",
  "heading": "i-tabler-heading",
  "text": "i-tabler-align-left",
  "item": "i-tabler-point",
  "quote": "i-tabler-quote",
  "reference": "i-tabler-book",
  "image": "i-tabler-photo",
  "cover-image": "i-tabler-photo",
  "diagram": "i-tabler-chart-dots-3",
  "background": "i-tabler-background",
};
/** Whether it goes on the plate of what it is, not on the presentation's scene. */
const onPlate = computed(() => {
  const deck = parseDeck(text.value);
  return !!props.inherited && !!dressSlide(slidePage(props.slide, "e:"), props.slide.meta, deck.head, props.slide.index === deck.slides[0]?.index, props.inherited).background;
});
const isPicture = (e: SlideElement) => e.kind === "image" || e.kind === "cover-image";
const multiline = (e: SlideElement) => e.kind === "text" || e.kind === "quote" || e.kind === "diagram";
/** What a chip shows of it: its first words. */
function glimpse(e: SlideElement): string {
  if (e.kind === "background") {
    if (!e.ref) {
      return onPlate.value
        ? "Lámina, a juego con la portada"
        : "El de la presentación";
    }
    if (e.ref.startsWith("#"))
      return e.ref;
    if (e.ref === "acapela")
      return "Acapela";
  }
  if (e.kind === "diagram")
    return e.value.trim().split("\n")[0]!.trim().slice(0, 28);
  if (isPicture(e) || e.kind === "background") {
    return galleryByName(e.ref ?? "")?.label ?? (e.ref?.startsWith("media:")
      ? "Foto propia"
      : e.ref ?? "");
  }
  return plainOf(e.value).split("\n")[0]!.slice(0, 28);
}
const toChange = (e: SlideElement) => e.value.includes("[[");

/** The field: a text that is only a text to change shows empty, with it as the hint. */
const hint = computed(() => current.value && current.value.kind !== "diagram"
  ? onlyPlaceholder(current.value.value)
  : null);
const field = computed({
  get: () => current.value && (!hint.value || current.value.kind === "diagram")
    ? current.value.value
    : "",
  set: (value: string) => {
    const el = current.value;
    if (el?.kind === "diagram")
      text.value = setElement(text.value, props.slide, el, value);
    else if (el)
      text.value = setElement(text.value, props.slide, el, value, hint.value ?? el.label);
  },
});

// A part of a steps, cards… slide: its title and its text, each in its
// field, without having to know about the colon between them.
const part = computed(() => current.value?.kind === "item" && partsOf(props.slide.meta)
  ? splitPart(current.value.value)
  : null);
// What is being written, as it is (a space at the end too), and the hint each
// field came with, for when it is emptied again.
const draft = reactive({ title: "", text: "" });
const partHints = reactive({ title: "Título", text: "Texto" });
function written(which: "title" | "text") {
  return draft[which].trim().replace(/:(?=\s|$)/g, which === "title"
    ? ""
    : ":") || `[[${partHints[which]}]]`;
}
watch([
  () => current.value?.id,
  part,
], ([id], [before]) => {
  for (const which of ["title", "text"] as const) {
    const value = part.value?.[which] ?? "";
    const hinted = onlyPlaceholder(value);
    if (hinted !== null) {
      partHints[which] = hinted;
    }
    else if (id !== before) {
      partHints[which] = which === "title"
        ? "Título"
        : "Texto";
    }
    // Changed from outside (another one chosen, «Deshacer», the text).
    if (id !== before || written(which) !== value) {
      draft[which] = hinted === null
        ? value
        : "";
    }
  }
}, { immediate: true });
function writePart() {
  const el = current.value;
  if (el && part.value)
    text.value = setElement(text.value, props.slide, el, joinPart(written("title"), written("text")));
}

function remove() {
  const el = current.value;
  if (!el)
    return;
  text.value = removeElement(text.value, props.slide, el);
  selected.value = null;
}
/** Back to the list, with the focus on the one that was chosen. */
function back() {
  const id = selected.value;
  selected.value = null;
  nextTick(() => document.querySelector<HTMLElement>(`[data-element="${id}"]`)?.focus());
}
function addPoint() {
  const el = current.value;
  if (!el)
    return;
  const n = elements.value.filter(e => e.kind === "item").indexOf(el) + 2;
  text.value = addItemAfter(text.value, el).text;
  selected.value = `item-${n}`;
  nextTick(() => document.querySelector<HTMLInputElement>("[data-element-field]")?.focus());
}

// A picture: another one, from the gallery or one's own photos.
const pictureOpen = ref(false);
function onPicture(refs: string[]) {
  pictureOpen.value = false;
  const el = current.value;
  if (el && refs[0])
    text.value = setElement(text.value, props.slide, el, refs[0]);
}
const thumb = computed(() => {
  const g = current.value?.ref
    ? galleryByName(current.value.ref)
    : undefined;
  return g
    ? galleryThumb(g.id)
    : null;
});

// The background: as in «Fondo», its own or the presentation's.
const background = computed({
  get: () => slideBackground(props.slide.meta.background),
  set: (value: Background | undefined) => {
    const el = elements.value.find(e => e.kind === "background");
    if (!el)
      return;
    const written = value
      ? backgroundValue(value)
      : "";
    // «#» starts a comment in YAML: the colour goes in quotes.
    text.value = setElement(text.value, props.slide, el, written.startsWith("#")
      ? `"${written}"`
      : written);
  },
});
</script>

<template>
  <section class="mel" aria-labelledby="mel-h" data-markdown-elements>
    <template v-if="!current">
      <h3 id="mel-h" class="mel-h">
        En esta diapositiva
      </h3>
      <p v-if="!elements.length" class="mel-note">
        Todavía no tiene nada.
      </p>
      <div v-else class="mel-list">
        <button
          v-for="e in elements"
          :key="e.id"
          type="button"
          class="mel-row"
          :data-element="e.id"
          @click="selected = e.id"
        >
          <UIcon :name="ICONS[e.kind]" class="size-4.5 shrink-0 text-muted" />
          <b>{{ e.label }}</b>
          <span class="mel-glimpse">{{ glimpse(e) }}</span>
          <span v-if="toChange(e)" class="mel-badge">Por cambiar</span>
          <UIcon name="i-tabler-chevron-right" class="size-4 shrink-0 text-dimmed" />
        </button>
      </div>
    </template>

    <div v-else class="mel-edit" :data-element-edit="current.id">
      <div class="mel-edit-head">
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-tabler-arrow-left"
          square
          aria-label="Volver a toda la diapositiva"
          title="Volver a toda la diapositiva"
          data-element-back
          @click="back"
        />
        <b id="mel-h">{{ current.label }}</b>
        <span v-if="toChange(current)" class="mel-badge">Por cambiar</span>
        <UButton
          v-if="current.kind !== 'background'"
          color="neutral"
          variant="ghost"
          icon="i-tabler-trash"
          label="Quitar"
          class="ms-auto"
          :aria-label="`Quitar ${current.label.toLowerCase()}`"
          :title="`Quitar ${current.label.toLowerCase()}`"
          data-element-remove
          @click="remove"
        />
      </div>

      <template v-if="current.kind === 'background'">
        <CultoBackgroundPicker
          v-model="background"
          inherit
          :inherited="inherited"
          inherited-note="El de toda la presentación. Se cambia en la pestaña «Presentación»."
          data-element-background
        />
      </template>
      <template v-else-if="isPicture(current)">
        <div class="mel-picture">
          <img
            v-if="thumb"
            :src="thumb"
            alt=""
            class="mel-thumb"
          >
          <span v-else class="mel-thumb mel-thumb--none"><UIcon name="i-tabler-photo" class="size-6" /></span>
          <span class="mel-picture-name">{{ glimpse(current) || 'Sin imagen' }}</span>
        </div>
        <UButton
          icon="i-tabler-photo-edit"
          label="Cambiar imagen"
          block
          data-element-picture
          @click="pictureOpen = true"
        />
        <p class="mel-note">
          De la galería de Acapela, o una foto tuya: de la computadora o del teléfono.
        </p>
      </template>
      <template v-else>
        <template v-if="part">
          <UFormField label="Título">
            <UInput
              v-model="draft.title"
              class="w-full"
              :placeholder="partHints.title"
              data-element-field
              data-element-part="title"
              @update:model-value="writePart"
            />
          </UFormField>
          <UFormField label="Texto">
            <UInput
              v-model="draft.text"
              class="w-full"
              :placeholder="partHints.text"
              data-element-part="text"
              @update:model-value="writePart"
            />
          </UFormField>
        </template>
        <UTextarea
          v-else-if="multiline(current)"
          v-model="field"
          :rows="current.kind === 'diagram' ? 6 : 3"
          autoresize
          :class="{ 'mel-code': current.kind === 'diagram' }"
          :maxrows="10"
          class="w-full"
          :placeholder="hint ?? ''"
          :aria-label="current.label"
          data-element-field
        />
        <CultoReferenceInput
          v-else-if="current.kind === 'reference'"
          v-model="field"
          :placeholder="hint ?? '1 Juan 1:3'"
          :aria-label="current.label"
          clear-label="Borrar la referencia"
          data-element-field
        />
        <UInput
          v-else
          v-model="field"
          class="w-full"
          :placeholder="hint ?? ''"
          :aria-label="current.label"
          data-element-field
        />
        <p class="mel-note">
          <template v-if="current.kind === 'diagram'">
            Su código en Mermaid (<code>flowchart LR</code>, <code>A --> B</code>…): se dibuja al momento con los colores de la iglesia.
          </template>
          <template v-else-if="part">
            En el texto se escriben juntos, con dos puntos: <code>Título: texto</code>.
          </template>
          <template v-else-if="hint">
            Escribe encima: «{{ hint }}» es un texto de ejemplo.
          </template>
          <template v-else>
            <code>**negrita**</code>, <code>==resaltado==</code> y <code>[palabra]{.dorado}</code> sirven aquí.
          </template>
        </p>
        <UButton
          v-if="current.kind === 'item'"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-tabler-plus"
          label="Otro punto después"
          data-element-add-point
          @click="addPoint"
        />
      </template>
    </div>

    <UModal v-model:open="pictureOpen" title="Cambiar la imagen">
      <template #body>
        <AppDialogAbout>
          Elige otra de la galería o sube una foto tuya.
        </AppDialogAbout>
        <CultoPicturePicker @pick="onPicture" />
      </template>
    </UModal>
  </section>
</template>

<style scoped>
.mel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mel-h {
  font-size: 14px;
  font-weight: 650;
  color: var(--ui-text-highlighted);
}
.mel-note {
  font-size: 13px;
  color: var(--ui-text-muted);
}
.mel-list {
  overflow: hidden;
  border-radius: var(--radius-item, 12px);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}
.mel-row {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  cursor: pointer;
  font-size: 14px;
  text-align: start;
}
.mel-row + .mel-row {
  border-top: 1px solid var(--ui-border);
}
.mel-row b {
  flex: none;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.mel-row:hover {
  background: var(--ui-bg-elevated);
}
.mel-row:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}
.mel-glimpse {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--ui-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mel-edit {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.mel-edit-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-inline: -6px;
  font-size: 16px;
  color: var(--ui-text-highlighted);
}
.mel-badge {
  flex: none;
  padding: 1px 8px;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ui-warning) 20%, transparent);
  color: var(--ui-text-highlighted);
  font-size: 11px;
  font-weight: 700;
}
.mel-picture {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mel-thumb {
  width: 96px;
  aspect-ratio: 16 / 9;
  border-radius: 8px;
  object-fit: cover;
  box-shadow: 0 0 0 1px var(--ui-border);
}
.mel-thumb--none {
  display: grid;
  place-items: center;
  color: var(--ui-text-muted);
  background: var(--ui-bg);
}
.mel-picture-name {
  font-size: 13px;
  font-weight: 600;
}
.mel-code :deep(textarea) {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
}
.mel-note code {
  font-size: 11px;
}
</style>
