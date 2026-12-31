<script lang="ts" setup>
import type { StyleLine } from "~/utils/culto/line-style";
import type { Deck } from "~/utils/culto/markdown";
import type { Background, ScreenTransition } from "~~/lib/culto";

import { slideBackground } from "~/utils/culto/markdown";
import { familyOf, hasPlates } from "~/utils/culto/plates";
import { DEFAULT_TRANSITIONS } from "~~/lib/culto";

// «Presentación», in the slides' editor: what is the same in all of them
// (their letters, their background, how one gives way to the next and
// their size), away from what is only the chosen slide's.
const props = defineProps<{
  deck: Deck;
  /** The lines the chosen slide shows. */
  present: StyleLine[];
  /** Its section's background, when the presentation has none; and how it is said. */
  inherited?: Background;
  inheritedNote?: string;
}>();
const emit = defineEmits<{
  letters: [key: string, value: string | null];
  /** The slides' own backgrounds, out: this one in all. */
  backgroundForAll: [];
}>();
const line = defineModel<StyleLine>("line", { required: true });
const background = defineModel<Background | undefined>("background");
const transition = defineModel<ScreenTransition | undefined>("transition");
/** The letters' size, in percent. */
const scale = defineModel<number>("scale", { default: 100 });

const culto = useCultoStore();
const themeTransition = computed(() => (culto.theme.transitions ?? DEFAULT_TRANSITIONS).element);
/** Each slide with the plate of what it is, or the background in all (plates.ts). */
const plates = computed({
  get: () => hasPlates(props.deck.head),
  set: value => emit("letters", "deck-plates", value
    ? null
    : "none"),
});
const canDress = computed(() => !!familyOf(background.value ?? props.inherited));
const own = computed(() => props.deck.slides.filter(s => slideBackground(s.meta.background)).length);
</script>

<template>
  <div class="flex flex-col gap-6" data-markdown-deck>
    <CultoMarkdownLetters
      v-model:line="line"
      :head="deck.head"
      :meta="{}"
      :first="false"
      :present="present"
      deck-only
      @set="(key, value) => emit('letters', key, value)"
    />
    <UFormField label="Fondo de la presentación">
      <CultoBackgroundPicker
        v-model="background"
        inherit
        :inherited="inherited"
        :inherited-note="inheritedNote"
      />
      <USwitch
        v-if="canDress"
        v-model="plates"
        class="mt-3"
        label="Cada diapositiva con su lámina"
        description="Este fondo queda para la portada y el cierre; las demás llevan uno del mismo color, hecho para lo que son: un título, una lista, una imagen…"
        data-deck-plates
      />
      <div v-if="own" class="mt-3 flex flex-col items-start gap-2 rounded-item bg-warning/10 px-3 py-2.5 text-sm text-default" data-deck-own-backgrounds>
        <p class="text-pretty">
          {{ own === deck.slides.length
            ? "Todas las diapositivas tienen su propio fondo: este no se ve en ninguna."
            : `${own} de ${deck.slides.length} diapositivas ${own === 1 ? "tiene" : "tienen"} su propio fondo: este se ve en las otras.` }}
        </p>
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-tabler-photo-check"
          label="Usar este fondo en todas"
          data-deck-background-all
          @click="emit('backgroundForAll')"
        />
      </div>
    </UFormField>
    <UFormField :label="`Tamaño de letra · ${scale} %`">
      <USlider
        v-model="scale"
        :min="60"
        :max="150"
        :step="5"
        aria-label="Tamaño de letra"
      />
    </UFormField>
    <UFormField label="Transición" help="Al entrar a la presentación y entre sus diapositivas.">
      <CultoTransitionPicker
        v-model="transition"
        inherit
        :inherited="themeTransition"
        label="Transición de la presentación"
      />
    </UFormField>
  </div>
</template>
