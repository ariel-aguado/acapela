<script lang="ts" setup>
import type { SlideFill, SlideTemplate, SlideTemplateKind } from "~/utils/culto/slide-templates";
import type { Background, CultoItem } from "~~/lib/culto";

import { galleryByName, galleryThumb } from "~/utils/culto/backgrounds";
import { buildDeck, placeholderCount, previewSlide, SLIDE_TEMPLATE_KIND_LABELS, templateSlides } from "~/utils/culto/slide-templates";

// «Presentación»: the wizard of templates (Canva's templates for a
// presentation). First the gallery, each template with its cover drawn as
// in the projector; then one of them, as Canva shows it: big, with its
// slides in a strip (each one can be left out) and its looks; and a short
// form (title, passage, who preaches, the points) that fills it. What is
// left empty stays as a text to change, counted in «Por completar».
const props = defineProps<{
  /** «En blanco» too (adding a new element; not when replacing a text). */
  blank?: boolean;
  /** Opens in this template (chosen in a grid) instead of the gallery. */
  start?: string;
}>();
const emit = defineEmits<{
  use: [result: { markdown: string; background?: Background; title: string }];
}>();
const open = defineModel<boolean>("open", { required: true });

const { all, own, removeTemplate } = useSlideTemplates();

type Filter = "all" | "own" | SlideTemplateKind;
const filter = ref<Filter>("all");
const filters = computed(() => [
  { value: "all" as Filter, label: "Todas" },
  ...(Object.keys(SLIDE_TEMPLATE_KIND_LABELS) as SlideTemplateKind[])
    .filter(k => all.value.some(t => !t.own && t.kind === k))
    .map(k => ({ value: k as Filter, label: SLIDE_TEMPLATE_KIND_LABELS[k] })),
  ...(own.value.length
    ? [
        { value: "own" as Filter, label: "Mías" },
      ]
    : []),
]);
const shown = computed(() => all.value.filter(t => filter.value === "all"
  || (filter.value === "own"
    ? t.own
    : !t.own && t.kind === filter.value)));

const chosen = ref<SlideTemplate | null>(null);
const lookId = ref("");
/** The models left in (all, at first). */
const picked = ref<string[]>([]);
/** The model shown big. */
const at = ref("");
const fill = reactive<Required<Omit<SlideFill, "reading">>>({
  title: "",
  passage: "",
  preacher: "",
  points: ["", ""],
});
/** Whether its slides use a field: only those are asked for. */
const uses = (...fields: string[]) => !!chosen.value?.models.some(x => fields.some(f => x.markdown.includes(`{${f}}`)));
const hasPoints = computed(() => !!chosen.value?.models.some(x => x.each === "point"));

// The passage, typed or picked as everywhere else (CultoPassagePicker): its
// text is read from the Bible in use and goes in the «Lectura» slide.
const bible = useBibleStore();
const reading = shallowRef<SlideFill["reading"] | null>(null);
const readingState = ref<"idle" | "loading" | "found" | "none">("idle");
const passageTyped = refDebounced(toRef(fill, "passage"), 300);
let asked = 0;
watch(passageTyped, async (value) => {
  const mine = ++asked;
  if (!value.trim()) {
    reading.value = null;
    readingState.value = "idle";
    return;
  }
  readingState.value = "loading";
  try {
    const passage = await bible.passage(value);
    if (mine !== asked)
      return;
    const verses = passage?.verses.filter(v => v.text !== "").map(v => ({ n: v.verse, text: v.text })) ?? [];
    reading.value = passage && verses.length
      ? { label: passage.label, verses }
      : null;
    readingState.value = reading.value
      ? "found"
      : "none";
  }
  catch {
    if (mine === asked) {
      reading.value = null;
      readingState.value = "none";
    }
  }
});
const hasReading = computed(() => !!chosen.value?.models.some(x => x.markdown.includes("{lectura}") && picked.value.includes(x.id)));

function choose(t: SlideTemplate) {
  chosen.value = t;
  lookId.value = t.looks[0]?.id ?? "";
  picked.value = t.models.filter(x => !x.optional).map(x => x.id);
  at.value = t.models[0]?.id ?? "";
  Object.assign(fill, {
    title: "",
    passage: "",
    preacher: "",
    points: ["", ""],
  });
  reading.value = null;
  readingState.value = "idle";
}

watch(open, (value) => {
  if (!value)
    return;
  filter.value = "all";
  const start = props.start
    ? all.value.find(t => t.id === props.start)
    : undefined;
  if (start)
    choose(start);
  else
    chosen.value = null;
});

function backgroundOf(name: string | undefined): Background | undefined {
  const g = name
    ? galleryByName(name)
    : undefined;
  return g
    ? { kind: "gallery", id: g.id }
    : undefined;
}
const lookOf = (t: SlideTemplate, id = t.looks[0]?.id) => t.looks.find(l => l.id === id) ?? t.looks[0];

// ------------------------------------------------------------ previews
// Drawn by the same code as the projector, with this church's look under
// the template's background and letters.
const fillNow = computed<SlideFill>(() => ({
  ...fill,
  // The passage as the Bible writes it («Efesios 2:1-10»), once read.
  passage: reading.value?.label ?? fill.passage,
  points: fill.points.map(p => p.trim()),
  ...(reading.value
    ? { reading: reading.value }
    : {}),
}));
const previewItems = computed<CultoItem[]>(() => {
  const t = chosen.value;
  if (!t) {
    return shown.value.map(x => ({
      id: `wz-cover-${x.id}`,
      kind: "markdown" as const,
      title: "",
      markdown: previewSlide(templateSlides(x, x.models[0]
        ? [x.models[0].id]
        : [], {})[0] ?? "", lookOf(x)?.head),
      background: backgroundOf(lookOf(x)?.background),
    }));
  }
  const look = lookOf(t, lookId.value);
  return t.models.map(x => ({
    id: `wz-m-${x.id}`,
    kind: "markdown" as const,
    title: "",
    markdown: previewSlide(templateSlides(t, [x.id], fillNow.value)[0] ?? "", look?.head),
    background: backgroundOf(look?.background),
  }));
});
const { entries } = useCultoScreens(previewItems);
const screenOf = (id: string) => wholeFirstPage(entries.value.find(e => e.item.id === id));

/** How many slides it will have, with the points. */
const slideCount = computed(() => chosen.value
  ? templateSlides(chosen.value, picked.value, fillNow.value).length
  : 0);
const toChange = computed(() => chosen.value
  ? placeholderCount(templateSlides(chosen.value, picked.value, fillNow.value).join("\n"))
  : 0);

const extras = computed(() => chosen.value?.models.filter(x => x.optional).length ?? 0);
const allPicked = computed(() => picked.value.length === chosen.value?.models.length);
/** All of them, or back to the ones it comes with. */
function pickAll() {
  picked.value = chosen.value!.models.filter(x => !allPicked.value || !x.optional).map(x => x.id);
}

function toggle(id: string) {
  picked.value = picked.value.includes(id)
    ? picked.value.filter(x => x !== id)
    : chosen.value!.models.map(x => x.id).filter(x => x === id || picked.value.includes(x));
}

function addPoint() {
  fill.points.push("");
  nextTick(() => document.querySelector<HTMLInputElement>(`[data-wizard-point="${fill.points.length - 1}"]`)?.focus());
}

function use() {
  const t = chosen.value;
  if (!t || !picked.value.length)
    return;
  const look = lookOf(t, lookId.value);
  emit("use", {
    markdown: buildDeck(t, lookId.value, picked.value, fillNow.value),
    background: backgroundOf(look?.background),
    title: fill.title.trim() || t.label,
  });
  open.value = false;
}

function useBlank() {
  emit("use", { markdown: "", title: "" });
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="chosen ? chosen.label : 'Presentación desde una plantilla'"
    :ui="{ content: 'sm:max-w-6xl' }"
  >
    <template #body>
      <AppDialogAbout>
        {{ chosen ? chosen.description : 'Presentaciones ya pensadas y ajustadas: elige una, quita las diapositivas que no necesitas y rellénala.' }}
      </AppDialogAbout>
      <!-- The gallery -->
      <div v-if="!chosen" class="flex flex-col gap-4" data-wizard-gallery>
        <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de plantilla">
          <button
            v-for="f in filters"
            :key="f.value"
            type="button"
            role="radio"
            :aria-checked="filter === f.value"
            class="rounded-full px-3 py-1 text-sm font-medium ring-1 ring-default"
            :class="filter === f.value ? 'bg-inverted text-inverted' : 'text-muted hover:text-highlighted'"
            @click="filter = f.value"
          >
            {{ f.label }}
          </button>
        </div>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          <li v-if="blank && filter === 'all'">
            <button
              type="button"
              class="wz-card"
              data-wizard-blank
              @click="useBlank"
            >
              <span class="grid aspect-video w-full place-items-center rounded-item border-2 border-dashed border-accented text-muted">
                <UIcon name="i-tabler-file-plus" class="size-8" />
              </span>
              <span class="wz-name">En blanco</span>
              <span class="wz-meta">Escribirlas desde cero</span>
            </button>
          </li>
          <li v-for="t in shown" :key="t.id" class="relative">
            <button
              type="button"
              class="wz-card"
              :data-wizard-template="t.id"
              @click="choose(t)"
            >
              <span class="block overflow-hidden rounded-item bg-[#17151d]">
                <CultoScreen v-if="screenOf(`wz-cover-${t.id}`)" :screen="screenOf(`wz-cover-${t.id}`)!" />
                <span v-else class="block aspect-video" />
              </span>
              <span class="wz-name">
                <UIcon :name="t.icon" class="size-4 shrink-0 text-muted" />
                {{ t.label }}
              </span>
              <span class="wz-meta">
                {{ t.models.length }} modelos · {{ t.looks.length }} {{ t.looks.length === 1 ? "estilo" : "estilos" }}<template v-if="t.own"> · de esta iglesia</template>
              </span>
            </button>
            <UButton
              v-if="t.own"
              color="neutral"
              variant="soft"
              size="xs"
              square
              icon="i-tabler-trash"
              class="absolute end-2 top-2"
              :aria-label="`Borrar la plantilla «${t.label}»`"
              @click="removeTemplate(t.id)"
            />
          </li>
        </ul>
      </div>

      <!-- One template, as Canva shows it -->
      <div v-else class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" data-wizard-detail>
        <div class="flex min-w-0 flex-col gap-3">
          <div class="overflow-hidden rounded-item bg-[#17151d] ring-1 ring-default">
            <CultoScreen v-if="screenOf(`wz-m-${at}`)" :screen="screenOf(`wz-m-${at}`)!" />
            <span v-else class="block aspect-video" />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm text-muted">
              Toca una diapositiva para verla; la casilla la deja dentro o fuera.<template v-if="extras">
                Las que llegan sin marcar son opcionales.
              </template>
            </p>
            <UButton
              v-if="extras"
              color="neutral"
              variant="outline"
              size="sm"
              :icon="allPicked ? 'i-tabler-restore' : 'i-tabler-checks'"
              :label="allPicked ? 'Solo las básicas' : 'Marcar todas'"
              data-wizard-pick-all
              @click="pickAll"
            />
          </div>
          <ol class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3" aria-label="Sus diapositivas" data-wizard-models>
            <li v-for="x in chosen.models" :key="x.id" class="flex flex-col gap-1">
              <div class="relative">
                <button
                  type="button"
                  class="wz-thumb block w-full overflow-hidden rounded-tile bg-[#17151d]"
                  :class="{ 'wz-thumb--on': at === x.id, 'opacity-55': !picked.includes(x.id) && at !== x.id }"
                  :aria-pressed="at === x.id"
                  :aria-label="`Ver «${x.label}»`"
                  @click="at = x.id"
                >
                  <span class="pointer-events-none block">
                    <CultoScreen v-if="screenOf(`wz-m-${x.id}`)" :screen="screenOf(`wz-m-${x.id}`)!" />
                    <span v-else class="block aspect-video" />
                  </span>
                </button>
                <UCheckbox
                  :model-value="picked.includes(x.id)"
                  class="absolute end-1.5 top-1.5 rounded bg-default/90 p-0.5"
                  :aria-label="`Incluir «${x.label}»`"
                  :data-wizard-pick="x.id"
                  @update:model-value="toggle(x.id)"
                />
              </div>
              <span class="flex items-center gap-1 truncate text-xs text-muted">
                <UIcon :name="x.icon" class="size-3.5 shrink-0" />
                <span class="truncate">{{ x.label }}</span>
                <span v-if="x.each === 'point'" class="shrink-0 font-semibold text-primary">× {{ fill.points.length }}</span>
              </span>
            </li>
          </ol>
        </div>

        <div class="flex flex-col gap-4">
          <UFormField v-if="chosen.looks.length > 1" label="Estilo">
            <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Estilo">
              <button
                v-for="l in chosen.looks"
                :key="l.id"
                type="button"
                role="radio"
                :aria-checked="lookId === l.id"
                class="flex w-[5.5rem] flex-col gap-1 text-start text-xs"
                :data-wizard-look="l.id"
                @click="lookId = l.id"
              >
                <img
                  :src="galleryThumb(galleryByName(l.background)?.id ?? '')"
                  alt=""
                  class="aspect-video w-full rounded-tile object-cover"
                  :class="lookId === l.id ? 'ring-2 ring-primary ring-offset-2 ring-offset-(--ui-bg)' : 'ring-1 ring-default'"
                >
                <span class="truncate" :class="lookId === l.id ? 'font-semibold text-highlighted' : 'text-muted'">{{ l.label }}</span>
              </button>
            </div>
          </UFormField>

          <form class="flex flex-col gap-3" data-wizard-fill @submit.prevent="use">
            <p v-if="uses('título', 'pasaje', 'lectura', 'predicador') || hasPoints" class="text-sm text-muted">
              Rellena lo que ya sabes. Lo que dejes vacío queda como texto de ejemplo, marcado para cambiarlo después.
            </p>
            <UFormField v-if="uses('título')" label="Título">
              <UInput
                v-model="fill.title"
                class="w-full"
                :placeholder="chosen.titleHint ?? 'La gracia que nos alcanza'"
                data-wizard-title
              />
            </UFormField>
            <UFormField v-if="uses('pasaje', 'lectura')" label="Pasaje" help="Escríbelo o elige libro, capítulo y versículos.">
              <div data-wizard-passage>
                <CultoPassagePicker v-model="fill.passage" placeholder="Efesios 2:1-10" />
              </div>
              <p
                v-if="hasReading && readingState !== 'idle'"
                class="mt-1.5 flex items-center gap-1.5 text-xs"
                :class="readingState === 'found' ? 'text-success' : 'text-muted'"
                data-wizard-reading
              >
                <UIcon :name="readingState === 'loading' ? 'i-tabler-loader-2' : readingState === 'found' ? 'i-tabler-book' : 'i-tabler-book-off'" class="size-3.5 shrink-0" :class="{ 'animate-spin': readingState === 'loading' }" />
                <template v-if="readingState === 'loading'">
                  Buscando el pasaje…
                </template>
                <template v-else-if="readingState === 'found'">
                  «Lectura» lleva el texto de {{ reading!.label }} ({{ reading!.verses.length }} {{ reading!.verses.length === 1 ? 'versículo' : 'versículos' }}).
                </template>
                <template v-else>
                  Todavía no es un pasaje: «Lectura» queda para rellenar.
                </template>
              </p>
            </UFormField>
            <UFormField v-if="uses('predicador')" label="Quién predica">
              <UInput v-model="fill.preacher" class="w-full" placeholder="Pastor Juan Pérez" />
            </UFormField>
            <UFormField v-if="hasPoints" label="Puntos" :help="`Cada punto trae sus diapositivas. ${fill.points.length} ${fill.points.length === 1 ? 'punto' : 'puntos'}.`">
              <ol class="flex flex-col gap-2">
                <li v-for="(_, i) in fill.points" :key="i" class="flex items-center gap-2">
                  <span class="w-4 text-sm tabular-nums text-muted">{{ i + 1 }}</span>
                  <UInput
                    v-model="fill.points[i]"
                    class="flex-1"
                    :placeholder="`Punto ${i + 1}`"
                    :data-wizard-point="i"
                  />
                  <UButton
                    v-if="fill.points.length > 1"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    square
                    icon="i-tabler-x"
                    :aria-label="`Quitar el punto ${i + 1}`"
                    @click="fill.points.splice(i, 1)"
                  />
                </li>
              </ol>
              <UButton
                color="neutral"
                variant="link"
                size="sm"
                icon="i-tabler-plus"
                label="Otro punto"
                class="mt-1 px-0"
                data-wizard-add-point
                @click="addPoint"
              />
            </UFormField>
            <div class="mt-1 flex flex-col gap-2">
              <UButton
                type="submit"
                size="lg"
                block
                icon="i-tabler-check"
                :label="`Usar esta plantilla (${slideCount})`"
                :disabled="!picked.length"
                data-wizard-use
              />
              <p class="text-center text-xs text-muted" data-wizard-count>
                {{ toChange ? `${toChange} ${toChange === 1 ? "texto queda" : "textos quedan"} por cambiar` : "Todo relleno" }}
              </p>
              <UButton
                color="neutral"
                variant="ghost"
                block
                icon="i-tabler-arrow-left"
                label="Ver otras plantillas"
                @click="chosen = null"
              />
            </div>
          </form>
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.wz-card {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 0.375rem;
  border-radius: var(--radius-item, 0.75rem);
  padding: 0.5rem;
  text-align: start;
  transition:
    background 120ms ease,
    transform 120ms ease;
}
.wz-card:hover {
  background: var(--ui-bg-elevated);
  transform: translateY(-2px);
}
.wz-card:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.wz-name {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--ui-text-highlighted);
}
.wz-meta {
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.wz-thumb {
  box-shadow: 0 0 0 1px var(--ui-border);
  transition: opacity 120ms ease;
}
.wz-thumb--on {
  box-shadow:
    0 0 0 2px var(--ui-bg),
    0 0 0 4px var(--ui-primary);
}
</style>
