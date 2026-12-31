<script lang="ts" setup>
import type { SlideModel, SlideModelGroup } from "~/utils/culto/slide-templates";
import type { Background, CultoItem } from "~~/lib/culto";

import { parseDeck } from "~/utils/culto/markdown";
import { looseOf } from "~/utils/culto/slide-elements";
import { COMMON_MODELS, SLIDE_MODEL_GROUP_LABELS } from "~/utils/culto/slide-models";
import { modelText, previewSlide, templateOf } from "~/utils/culto/slide-templates";

// «Nueva diapositiva»: the models to start one from, drawn as they will look
// in this presentation (its background and its letters): those of its own
// template first, the common ones, those of any other template and the ones
// this church saved. Each one comes with its design and texts to change.
// The common ones, by what they are for; and a search among all of them.
const props = defineProps<{
  /** The presentation's text, for its template and its look. */
  markdown: string;
  /** The element's background. */
  background?: Background;
}>();
const emit = defineEmits<{ pick: [markdown: string, label: string]; blank: [] }>();
const open = defineModel<boolean>("open", { required: true });

const { all, models: mine, removeModel } = useSlideTemplates();

const current = computed(() => templateOf(props.markdown, all.value));
type Tab = "this" | "common" | "other" | "mine";
const tab = ref<Tab>("common");
const otherId = ref("");
const tabs = computed(() => [
  ...(current.value
    ? [
        { value: "this" as Tab, label: `De «${current.value.label}»` },
      ]
    : []),
  { value: "common" as Tab, label: "Comunes" },
  { value: "other" as Tab, label: "De otra plantilla" },
  ...(mine.value.length
    ? [
        { value: "mine" as Tab, label: "Mis modelos" },
      ]
    : []),
]);
const others = computed(() => all.value.filter(t => t.id !== current.value?.id));

const group = ref<"all" | SlideModelGroup>("all");
const groups = [
  { value: "all" as const, label: "Todos" },
  ...(Object.entries(SLIDE_MODEL_GROUP_LABELS) as [SlideModelGroup, string][]).map(([value, label]) => ({ value, label })),
];
const search = ref("");

watch(open, (value) => {
  if (!value)
    return;
  tab.value = current.value
    ? "this"
    : "common";
  otherId.value ||= others.value[0]?.id ?? "";
  group.value = "all";
  search.value = "";
});

// What is typed is looked for in every model, wherever it is: its name, its
// template's and what it says. The same slide in several templates, once.
const searched = refDebounced(search, 200);
const MOST = 24;
const matches = computed<SlideModel[] | null>(() => {
  const words = searched.value.split(/\s+/).map(looseOf).filter(Boolean);
  if (!words.length)
    return null;
  const seen = new Set<string>();
  return [
    ...mine.value.map(x => ({ x, from: "" })),
    ...COMMON_MODELS.map(x => ({
      x,
      from: x.group
        ? SLIDE_MODEL_GROUP_LABELS[x.group]
        : "",
    })),
    ...all.value.flatMap(t => t.models.map(x => ({
      x: { ...x, id: `${t.id}/${x.id}` },
      from: t.label,
    }))),
  ].filter(({ x, from }) => {
    const text = looseOf(`${x.label} ${from} ${x.markdown}`);
    if (seen.has(x.markdown) || !words.every(w => text.includes(w)))
      return false;
    seen.add(x.markdown);
    return true;
  }).map(({ x }) => x).sort((a, b) => Number(words.every(w => looseOf(b.label).includes(w))) - Number(words.every(w => looseOf(a.label).includes(w)))).slice(0, MOST);
});

const shown = computed<SlideModel[]>(() => {
  if (matches.value)
    return matches.value;
  switch (tab.value) {
    case "this": return current.value?.models ?? [];
    case "other": return others.value.find(t => t.id === otherId.value)?.models ?? [];
    case "mine": return mine.value;
    default: return COMMON_MODELS.filter(x => group.value === "all" || x.group === group.value);
  }
});

/** The presentation's letters and clicks, for every model. */
const head = computed(() => Object.fromEntries(Object.entries(parseDeck(props.markdown).head)
  .filter(([k]) => k.startsWith("deck-"))
  .map(([k, v]) => [
    k,
    String(v),
  ])));
const items = computed<CultoItem[]>(() => open.value
  ? shown.value.map(x => ({
      id: `mp-${x.id}`,
      kind: "markdown" as const,
      title: "",
      markdown: previewSlide(modelText(x), head.value),
      ...(props.background
        ? { background: props.background }
        : {}),
    }))
  : []);
const { entries } = useCultoScreens(items);
const screenOf = (id: string) => wholeFirstPage(entries.value.find(e => e.item.id === `mp-${id}`));

function pick(x: SlideModel) {
  emit("pick", modelText(x), x.label);
  open.value = false;
}
function blank() {
  emit("blank");
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Nueva diapositiva"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <AppDialogAbout>
        Elige un modelo: llega con su diseño y textos de ejemplo, con las letras y el fondo de esta presentación.
      </AppDialogAbout>
      <div class="flex flex-col gap-4" data-model-picker>
        <UInput
          v-model="search"
          type="search"
          icon="i-tabler-search"
          placeholder="Buscar: pasos, evento, oración…"
          aria-label="Buscar un modelo"
          class="w-full"
          data-model-search
        />
        <div
          v-if="!matches"
          class="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Modelos"
        >
          <button
            v-for="t in tabs"
            :key="t.value"
            type="button"
            role="tab"
            :aria-selected="tab === t.value"
            class="rounded-full px-3 py-1 text-sm font-medium ring-1 ring-default"
            :class="tab === t.value ? 'bg-inverted text-inverted' : 'text-muted hover:text-highlighted'"
            :data-model-tab="t.value"
            @click="tab = t.value"
          >
            {{ t.label }}
          </button>
          <USelect
            v-if="tab === 'other'"
            v-model="otherId"
            :items="others.map(t => ({ label: t.label, value: t.id }))"
            size="sm"
            class="ms-auto w-56"
            aria-label="Plantilla"
            data-model-other
          />
        </div>
        <div
          v-if="!matches && tab === 'common'"
          class="flex flex-wrap gap-x-4 gap-y-1"
          role="radiogroup"
          aria-label="Para qué es"
        >
          <button
            v-for="g in groups"
            :key="g.value"
            type="button"
            role="radio"
            class="min-h-8 border-b-2 text-sm font-medium"
            :class="group === g.value ? 'border-primary text-highlighted' : 'border-transparent text-muted hover:text-highlighted'"
            :aria-checked="group === g.value"
            :data-model-group="g.value"
            @click="group = g.value"
          >
            {{ g.label }}
          </button>
        </div>
        <p v-if="matches && !matches.length" class="py-6 text-center text-sm text-muted" data-model-none>
          Ningún modelo coincide con «{{ searched }}». Prueba con otra palabra, o empieza en blanco desde «Comunes».
        </p>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
          <li v-if="!matches && tab === 'common' && group === 'all'">
            <button
              type="button"
              class="mp-card"
              data-model-blank
              @click="blank"
            >
              <span class="grid aspect-video w-full place-items-center rounded-tile border-2 border-dashed border-accented text-muted">
                <UIcon name="i-tabler-plus" class="size-7" />
              </span>
              <span class="mp-name">En blanco</span>
            </button>
          </li>
          <li v-for="x in shown" :key="x.id" class="relative">
            <button
              type="button"
              class="mp-card"
              :data-model="x.id"
              @click="pick(x)"
            >
              <span class="block overflow-hidden rounded-tile bg-[#17151d]">
                <span class="pointer-events-none block">
                  <CultoScreen v-if="screenOf(x.id)" :screen="screenOf(x.id)!" />
                  <span v-else class="block aspect-video" />
                </span>
              </span>
              <span class="mp-name">
                <UIcon :name="x.icon" class="size-4 shrink-0 text-muted" />
                <span class="truncate">{{ x.label }}</span>
              </span>
            </button>
            <UButton
              v-if="!matches && tab === 'mine'"
              color="neutral"
              variant="soft"
              size="xs"
              square
              icon="i-tabler-trash"
              class="absolute end-2 top-2"
              :aria-label="`Borrar el modelo «${x.label}»`"
              @click="removeModel(x.id)"
            />
          </li>
        </ul>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.mp-card {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 0.375rem;
  border-radius: var(--radius-item, 0.75rem);
  padding: 0.375rem;
  text-align: start;
  transition:
    background 120ms ease,
    transform 120ms ease;
}
.mp-card:hover {
  background: var(--ui-bg-elevated);
  transform: translateY(-2px);
}
.mp-card:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.mp-name {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
</style>
