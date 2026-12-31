<script setup lang="ts">
import type { LineStyle, StyleLine } from "~/utils/culto/line-style";
import type { DeckMeta } from "~/utils/culto/markdown";

import { isLightGallery } from "~/utils/culto/backgrounds";
import { formatLineStyle, LINE_COLORS, LINE_FONTS, LINE_SIZES, parseLineStyle, styleKey } from "~/utils/culto/line-style";
import { slideBackground } from "~/utils/culto/markdown";

// «Letras» of the slide editor: the font, colour and size of each line
// (eyebrow, title, text, reference). First for the whole presentation
// (consistency); «Solo esta diapositiva» is the exception. The line is
// chosen here or by touching it in the view. The same as SúperBiblia's
// audience editor (AudienceLetters.vue there).
const props = defineProps<{
  /** The presentation's header (deck-style-…). */
  head: DeckMeta;
  /** The chosen slide (style-…). */
  meta: DeckMeta;
  /** Is it the first one? Its header is the presentation's. */
  first: boolean;
  /** The lines this slide shows. */
  present: StyleLine[];
  /** The line of the element chosen in the view: no other to choose here. */
  fixed?: boolean;
  /** Only the whole presentation's («Presentación»). */
  deckOnly?: boolean;
}>();
const emit = defineEmits<{ set: [key: string, value: string | null, deck: boolean] }>();
const line = defineModel<StyleLine>("line", { required: true });

// Each line's name, and how it is said in a sentence (el/la, este/esta, lo/la).
const LINES: { id: StyleLine; label: string; name: string; the: string; this: string; it: string }[] = [
  {
    id: "eyebrow",
    label: "Antetítulo",
    name: "antetítulo",
    the: "el",
    this: "este",
    it: "lo",
  },
  {
    id: "title",
    label: "Título",
    name: "título",
    the: "el",
    this: "este",
    it: "lo",
  },
  {
    id: "body",
    label: "Texto",
    name: "texto",
    the: "el",
    this: "este",
    it: "lo",
  },
  {
    id: "reference",
    label: "Referencia",
    name: "referencia",
    the: "la",
    this: "esta",
    it: "la",
  },
];
const current = computed(() => LINES.find(l => l.id === line.value)!);

// A line this slide does not have: the change is not seen here. On
// reaching another slide without the chosen line, one it has is chosen
// (the title, if it is there).
const absent = computed(() => !props.present.includes(line.value));
watch(() => props.present.join(), () => {
  if (absent.value && props.present.length) {
    line.value = props.present.includes("title")
      ? "title"
      : props.present[0]!;
  }
}, { immediate: true });

const deckStyle = computed(() => parseLineStyle(props.head[styleKey(line.value, true)]));
const ownStyle = computed(() => parseLineStyle(props.meta[styleKey(line.value, false)]));
const hasOwn = computed(() => !!formatLineStyle(ownStyle.value));

// The whole presentation, unless this slide already has its own.
const scope = ref<"deck" | "slide">("deck");
watch([
  () => props.meta,
  line,
], () => {
  scope.value = hasOwn.value && !props.deckOnly
    ? "slide"
    : "deck";
}, { immediate: true });

/** What is shown chosen: its own, or the presentation's. */
const shown = computed<LineStyle>(() => scope.value === "slide"
  ? {
      ...deckStyle.value,
      ...ownStyle.value,
    }
  : deckStyle.value);

function change(patch: LineStyle) {
  const deck = scope.value === "deck";
  const next = {
    ...(deck
      ? deckStyle.value
      : ownStyle.value),
    ...patch,
  };
  emit("set", styleKey(line.value, deck), formatLineStyle(next) || null, deck);
}
function reset() {
  emit("set", styleKey(line.value, scope.value === "deck"), null, scope.value === "deck");
}
const canReset = computed(() => scope.value === "deck"
  ? !!formatLineStyle(deckStyle.value)
  : hasOwn.value);

const moreFonts = ref(false);
const fonts = computed(() => moreFonts.value || LINE_FONTS.slice(4).some(f => f.id === shown.value.font)
  ? LINE_FONTS
  : LINE_FONTS.slice(0, 4));

const custom = computed(() => shown.value.color?.startsWith("#")
  ? shown.value.color
  : "");
const colorLabel = computed(() => LINE_COLORS.find(c => c.id === shown.value.color)?.label
  ?? (custom.value
    ? `Otro (${custom.value})`
    : "Como el tema"));

// A colour that cannot be read on the slide's background: a warning.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928
      ? c / 12.92
      : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const backdrop = computed(() => {
  const bg = slideBackground(props.meta.background);
  if (bg?.kind === "color")
    return luminance(bg.color);
  if (bg?.kind === "gallery") {
    return isLightGallery(bg.id)
      ? 0.8
      : 0.03;
  }
  return 0.03;
});
const unreadable = computed(() => {
  const c = shown.value.color;
  const hex = c?.startsWith("#")
    ? c
    : LINE_COLORS.find(x => x.id === c)?.css;
  if (!hex?.startsWith("#"))
    return false;
  const [a, b] = [
    luminance(hex),
    backdrop.value,
  ].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05) < 3;
});
</script>

<template>
  <section
    class="ml"
    aria-labelledby="ml-h"
    data-markdown-letters
    :data-letters-of="line"
  >
    <h3 id="ml-h" class="ml-h">
      <UIcon name="i-tabler-typography" class="size-5" />
      {{ fixed ? "Su letra" : "Letras" }}
    </h3>

    <div
      v-if="!fixed"
      class="me-seg ml-lines"
      role="radiogroup"
      aria-label="Línea"
    >
      <button
        v-for="l in LINES"
        :key="l.id"
        type="button"
        role="radio"
        :aria-checked="line === l.id"
        :data-letters-line="l.id"
        :data-absent="present.includes(l.id) ? undefined : ''"
        :title="present.includes(l.id) ? undefined : `Esta diapositiva no tiene ${l.name}`"
        @click="line = l.id"
      >
        {{ l.label }}
      </button>
    </div>
    <p
      v-if="absent && !fixed"
      class="ml-warn"
      role="status"
      data-letters-absent
    >
      <UIcon name="i-tabler-info-circle" class="size-4 shrink-0" />
      <template v-if="scope === 'deck'">
        Esta diapositiva no tiene {{ current.name }}: el cambio se ve en las que {{ current.it }} tienen.
      </template>
      <template v-else>
        Esta diapositiva no tiene {{ current.name }}: aquí el cambio no se ve.
      </template>
    </p>

    <div class="ml-field">
      <span id="ml-font">Fuente</span>
      <div class="ml-fonts" role="radiogroup" aria-labelledby="ml-font">
        <button
          v-for="f in fonts"
          :key="f.id"
          type="button"
          role="radio"
          :aria-checked="shown.font === f.id"
          :data-letters-font="f.id"
          @click="change({ font: f.id })"
        >
          <span class="ml-aa" :style="{ fontFamily: f.css }" aria-hidden="true">Aa</span>
          <span>{{ f.label }}</span>
        </button>
        <button
          v-if="fonts.length === 4"
          type="button"
          class="ml-more"
          data-letters-more
          @click="moreFonts = true"
        >
          Más…
        </button>
      </div>
    </div>

    <div class="ml-field">
      <span id="ml-color">Color · <b>{{ colorLabel }}</b></span>
      <div class="ml-colors" role="radiogroup" aria-labelledby="ml-color">
        <button
          v-for="c in LINE_COLORS"
          :key="c.id"
          type="button"
          role="radio"
          class="ml-swatch"
          :aria-checked="shown.color === c.id"
          :aria-label="c.label"
          :title="c.label"
          :style="{ background: c.css }"
          :data-letters-color="c.id"
          @click="change({ color: c.id })"
        />
        <label class="ml-swatch ml-custom" :data-checked="custom ? '' : undefined" title="Otro color">
          <span class="sr-only">Otro color</span>
          <input
            type="color"
            :value="custom || '#ffffff'"
            data-letters-custom
            @change="change({ color: ($event.target as HTMLInputElement).value.toLowerCase() })"
          >
        </label>
      </div>
      <p
        v-if="unreadable"
        class="ml-warn"
        role="status"
        data-letters-warn
      >
        <UIcon name="i-tabler-alert-triangle" class="size-4 shrink-0" />
        Puede no leerse sobre el fondo de esta diapositiva.
      </p>
    </div>

    <div class="ml-field">
      <span id="ml-size">Tamaño</span>
      <div class="me-seg" role="radiogroup" aria-labelledby="ml-size">
        <button
          v-for="s in LINE_SIZES"
          :key="s.id"
          type="button"
          role="radio"
          :aria-checked="(shown.size ?? 'm') === s.id"
          :data-letters-size="s.id"
          @click="change({ size: s.id })"
        >
          {{ s.label }}
        </button>
      </div>
    </div>

    <div class="ml-foot">
      <div
        v-if="!deckOnly"
        class="me-seg"
        role="radiogroup"
        aria-label="Vale para"
      >
        <button
          type="button"
          role="radio"
          :aria-checked="scope === 'deck'"
          data-letters-scope="deck"
          @click="scope = 'deck'"
        >
          Toda la presentación
        </button>
        <button
          type="button"
          role="radio"
          :aria-checked="scope === 'slide'"
          data-letters-scope="slide"
          @click="scope = 'slide'"
        >
          Solo esta diapositiva
        </button>
      </div>
      <button
        type="button"
        class="ml-reset"
        :disabled="!canReset"
        data-letters-reset
        @click="reset"
      >
        {{ scope === 'deck' ? 'Como el tema' : 'Como las demás' }}
      </button>
    </div>
    <p class="ml-note">
      <template v-if="scope === 'deck'">
        Cambia {{ current.the }} {{ current.name }} en todas las diapositivas{{ first ? " (se guarda arriba, en la primera)" : "" }}.
      </template>
      <template v-else>
        Solo esta diapositiva lleva {{ current.this }} {{ current.name }}; en la tira se marca con «Aa».
      </template>
    </p>
  </section>
</template>

<style>
.ml {
  display: grid;
  gap: 12px;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid var(--ui-border);
}
.ml-h {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--ui-text-highlighted);
}
.ml-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: var(--ui-text-muted);
}
.ml-field b {
  color: var(--ui-text-highlighted);
  font-weight: 600;
}
.ml-lines [data-absent]:not([aria-checked="true"]) {
  opacity: 0.5;
}
.ml-fonts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 6px;
}
.ml-fonts button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  min-height: 60px;
  padding: 6px;
  display: grid;
  place-items: center;
  gap: 2px;
  border-radius: 10px;
  border: 1.5px solid var(--ui-border);
  font-size: 12px;
  color: var(--ui-text-muted);
  text-align: center;
}
.ml-fonts button[aria-checked="true"] {
  border-color: var(--ui-primary);
  color: var(--ui-text-highlighted);
  background: color-mix(in srgb, var(--ui-primary) 12%, transparent);
}
.ml-aa {
  font-size: 22px;
  font-weight: 700;
  color: var(--ui-text-highlighted);
}
.ml-more {
  font-size: 14px !important;
}
.ml-colors {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.ml-swatch {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 999px;
  box-shadow: 0 0 0 1px var(--ui-border-accented);
}
.ml-swatch[aria-checked="true"],
.ml-custom[data-checked] {
  box-shadow:
    0 0 0 3px var(--ui-bg),
    0 0 0 5px var(--ui-text-highlighted);
}
.ml-custom {
  overflow: hidden;
  background: conic-gradient(#f87171, #fbbf24, #4ade80, #38bdf8, #a78bfa, #f87171);
}
.ml-custom input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.ml-fonts button:focus-visible,
.ml-swatch:focus-visible,
.ml-custom:focus-within,
.ml-reset:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: 2px;
}
.ml-warn {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--ui-warning);
}
.ml-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ml-foot .me-seg {
  flex: 1 1 280px;
}
.ml-reset {
  all: unset;
  cursor: pointer;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-primary);
}
.ml-reset:disabled {
  cursor: default;
  color: var(--ui-text-muted);
  opacity: 0.6;
}
.ml-note {
  margin: 0;
  font-size: 13px;
  color: var(--ui-text-muted);
}
</style>
