<script setup lang="ts">
import type { Screen } from "~/utils/culto/screens";
import type { CultoTemplate, TemplateColors, TemplateKind } from "~/utils/culto/templates";
import type { Culto, CultoItem } from "~~/lib/culto";

import { cultoWhen } from "~/stores/culto";
import { resolveLook } from "~/utils/culto/look";
import { itemLook } from "~/utils/culto/moment";
import { pendingOf } from "~/utils/culto/pending";
import { inheritedBackgrounds } from "~/utils/culto/sections";
import { BUILT_IN_TEMPLATES, TEMPLATE_KIND_LABELS } from "~/utils/culto/templates";

// «Nuevo culto»: de dónde se parte, como la galería de plantillas de Canva.
// Primero en blanco (como hasta ahora) y repetir el último; después las
// plantillas, de fábrica y las de esta iglesia. Elegir una la muestra
// entera antes de usarla: cada pantalla, lo que trae y lo que queda por
// completar, y si va con sus colores o con los de la iglesia.
const props = defineProps<{
  /** The latest service, to repeat it. */
  last: Culto | null;
}>();
const emit = defineEmits<{
  blank: [];
  repeat: [source: Culto];
  template: [template: CultoTemplate, colors: TemplateColors];
}>();
const open = defineModel<boolean>("open", { required: true });

const culto = useCultoStore();
const { show: toast } = useUndoToast();

const all = computed<CultoTemplate[]>(() => [
  ...culto.templates,
  ...BUILT_IN_TEMPLATES,
]);

type Filter = TemplateKind | "all";
const filter = ref<Filter>("all");
const filters = computed(() => [
  { value: "all" as Filter, label: "Todas" },
  ...(Object.keys(TEMPLATE_KIND_LABELS) as TemplateKind[])
    .filter(k => all.value.some(t => t.kind === k))
    .map(k => ({ value: k as Filter, label: TEMPLATE_KIND_LABELS[k] })),
]);
const shown = computed(() => all.value.filter(t => filter.value === "all" || t.kind === filter.value));

const chosen = ref<CultoTemplate | null>(null);
const at = ref(0);
const colors = ref<TemplateColors>("template");

watch(open, (value) => {
  if (value) {
    chosen.value = null;
    filter.value = "all";
  }
});

function choose(t: CultoTemplate) {
  chosen.value = t;
  at.value = 0;
  // Its own colours, unless it has none (a church's template made with the theme).
  colors.value = t.items.some(i => i.background)
    ? "template"
    : "church";
}

// ------------------------------------------------------------ previews
// Each element as its first screen would look: enough to choose, without
// reading the Bible or the hymnal.

function previewOf(t: CultoTemplate, item: CultoItem, withColors = colors.value): Screen {
  const own = (i: CultoItem) => withColors === "template"
    ? i
    : { ...i, background: undefined };
  // What it takes from its section, or from being a hymn, as it will be in the service.
  const given = inheritedBackgrounds(t.items.map(own), t.sections, culto.theme.background);
  const look = resolveLook(culto.theme, { background: own(item).background ?? given.get(item.id) });
  const page = {
    type: "page" as const,
    layout: "title" as const,
    eyebrow: "",
    title: "",
    reference: "",
    html: "",
    footer: "",
    counter: "",
    scale: 1,
    look,
  };
  if (item.kind === "screen") {
    return {
      ...page,
      layout: item.layout === "logo" || item.layout === "image"
        ? "title"
        : item.layout,
      eyebrow: item.eyebrow,
      title: item.title,
      reference: item.reference,
      ...(item.layout === "text"
        ? {
            html: item.body
              ? `<p>${item.body.split("\n").slice(0, 3).join("<br>")}</p>`
              : "",
          }
        : {}),
    };
  }
  if (item.kind === "hymn") {
    return {
      ...page,
      eyebrow: "Himno",
      title: item.songId
        ? `Himno ${item.songId}`
        : "Por elegir",
    };
  }
  if (item.kind === "reading") {
    return {
      ...page,
      eyebrow: "Lectura",
      title: item.reference.trim() || "Por elegir",
    };
  }
  return {
    ...page,
    eyebrow: "Presentación",
    title: item.title,
  };
}

const cover = (t: CultoTemplate) => previewOf(t, t.items[0]!, "template");
const holes = (t: CultoTemplate) => t.items.filter(i => pendingOf(i)).length;

function count(t: CultoTemplate) {
  const n = holes(t);
  return `${t.items.length} ${t.items.length === 1
    ? "elemento"
    : "elementos"}${n
    ? ` · ${n} por completar`
    : ""}`;
}

function label(item: CultoItem): string {
  const pending = pendingOf(item);
  if (item.kind === "hymn")
    return pending ?? `Himno ${item.songId}`;
  if (item.kind === "reading")
    return item.reference.trim() || pending || "Lectura";
  if (item.kind === "screen")
    return item.title.trim() || item.eyebrow.trim() || itemLook(item).label;
  return item.title || itemLook(item).label;
}

const colorItems = [
  { label: "Los de la plantilla", value: "template" },
  { label: "Los de mi iglesia", value: "church" },
];

function use() {
  if (!chosen.value)
    return;
  emit("template", chosen.value, colors.value);
  open.value = false;
}

function removeOwn(t: CultoTemplate) {
  const removed = culto.removeTemplate(t.id);
  chosen.value = null;
  if (removed) {
    toast(`Se borró la plantilla «${removed.name}».`, {
      label: "Deshacer",
      run: () => {
        culto.templates = [removed, ...culto.templates];
      },
    }, 8000);
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="chosen ? chosen.name : 'Nuevo culto'"
    :ui="{ content: 'sm:max-w-5xl', body: 'p-4 sm:p-6' }"
  >
    <template #body>
      <AppDialogAbout>
        {{ chosen ? chosen.description : 'Empieza en blanco, repite el último o parte de una plantilla con lo de siempre.' }}
      </AppDialogAbout>
      <!-- The gallery -->
      <div v-if="!chosen" class="flex flex-col gap-4" data-new-gallery>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Qué plantillas mostrar">
          <UButton
            v-for="f in filters"
            :key="f.value"
            :color="filter === f.value ? 'primary' : 'neutral'"
            :variant="filter === f.value ? 'solid' : 'soft'"
            size="sm"
            class="rounded-full"
            :label="f.label"
            :aria-pressed="filter === f.value"
            @click="filter = f.value"
          />
        </div>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">
          <li v-if="filter === 'all'">
            <button
              type="button"
              class="nd-card"
              data-new-blank
              @click="emit('blank'); open = false"
            >
              <span class="nd-blank">
                <UIcon name="i-tabler-plus" class="size-6" />
                Empezar en blanco
              </span>
              <span class="nd-name">En blanco</span>
              <span class="nd-meta">Solo la bienvenida, para armarlo a mano</span>
            </button>
          </li>
          <li v-if="filter === 'all' && props.last">
            <button
              type="button"
              class="nd-card"
              data-new-repeat
              @click="emit('repeat', props.last); open = false"
            >
              <span class="nd-blank nd-blank--repeat">
                <UIcon name="i-tabler-repeat" class="size-6" />
                Repetir el último culto
              </span>
              <span class="nd-name">«{{ props.last.title }}»</span>
              <span class="nd-meta">{{ cultoWhen(props.last) }}</span>
            </button>
          </li>
          <li v-for="t in shown" :key="t.id">
            <button
              type="button"
              class="nd-card"
              :data-new-template="t.id"
              @click="choose(t)"
            >
              <span class="nd-thumb"><CultoScreen :screen="cover(t)" /></span>
              <span class="nd-name">{{ t.name }}</span>
              <span class="nd-meta">{{ count(t) }}<template v-if="t.own"> · de esta iglesia</template></span>
            </button>
          </li>
        </ul>
      </div>

      <!-- One template, before using it -->
      <div v-else class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]" data-new-detail>
        <div class="flex min-w-0 flex-col gap-3">
          <div class="overflow-hidden rounded-item ring-1 ring-default">
            <CultoScreen :screen="previewOf(chosen, chosen.items[at]!)" />
          </div>
          <ol class="flex gap-2 overflow-x-auto pb-2 snap-x" aria-label="Sus diapositivas">
            <li v-for="(item, i) in chosen.items" :key="item.id" class="w-28 shrink-0 snap-start">
              <button
                type="button"
                class="nd-strip"
                :aria-pressed="i === at"
                :aria-label="`${i + 1}: ${label(item)}`"
                @click="at = i"
              >
                <CultoScreen :screen="previewOf(chosen, item)" />
              </button>
              <span class="mt-1 block truncate text-xs text-muted">{{ i + 1 }} · {{ itemLook(item).label }}</span>
            </li>
          </ol>
        </div>
        <div class="flex flex-col gap-4">
          <div>
            <h3 class="mb-1 text-sm font-semibold text-muted">
              Lo que trae
            </h3>
            <ul class="flex flex-col text-sm">
              <li
                v-for="(item, i) in chosen.items"
                :key="item.id"
                class="flex items-center gap-2 border-b border-default py-1.5"
              >
                <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-start" @click="at = i">
                  <CultoMomentTile :item="item" size="sm" />
                  <span class="truncate">{{ label(item) }}</span>
                </button>
                <span v-if="pendingOf(item)" class="shrink-0 text-xs font-semibold text-warning">por completar</span>
              </li>
            </ul>
          </div>
          <UFormField label="Colores">
            <UTabs
              v-model="colors"
              :items="colorItems"
              :content="false"
              size="sm"
              class="w-full"
            />
          </UFormField>
          <UButton
            size="lg"
            block
            icon="i-tabler-check"
            label="Usar esta plantilla"
            data-new-use
            @click="use"
          />
          <div class="flex flex-wrap justify-between gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-tabler-arrow-left"
              label="Otras plantillas"
              @click="chosen = null"
            />
            <UButton
              v-if="chosen.own"
              color="error"
              variant="ghost"
              icon="i-tabler-trash"
              label="Borrar"
              @click="removeOwn(chosen)"
            />
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.nd-card {
  display: flex;
  flex-direction: column;
  width: 100%;
  border-radius: var(--radius-item, 0.75rem);
  text-align: start;
}
.nd-card:focus-visible,
.nd-strip:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 3px;
}
.nd-thumb,
.nd-blank {
  display: block;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-item, 0.75rem);
  box-shadow: 0 0 0 1px var(--ui-border);
  transition: box-shadow 0.15s;
}
.nd-card:hover .nd-thumb,
.nd-card:hover .nd-blank {
  box-shadow: 0 0 0 3px var(--ui-primary);
}
.nd-blank {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  font-weight: 600;
  font-size: 0.9rem;
  box-shadow: none;
}
.nd-blank--repeat {
  background: color-mix(in oklab, var(--ui-primary) 12%, transparent);
  color: var(--ui-primary);
}
.nd-name {
  margin-top: 0.5rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.nd-meta {
  font-size: 0.8rem;
  color: var(--ui-text-muted);
}
.nd-strip {
  display: block;
  width: 100%;
  overflow: hidden;
  border-radius: var(--radius-tile, 0.5rem);
  box-shadow: 0 0 0 1px var(--ui-border);
}
.nd-strip[aria-pressed="true"] {
  box-shadow: 0 0 0 3px var(--ui-primary);
}
</style>
