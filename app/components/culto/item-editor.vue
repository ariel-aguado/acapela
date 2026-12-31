<script setup lang="ts">
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { ImportProgress } from "~/utils/culto/import-slides";
import type { Background, CultoItem, FieldStyle, ReadingMode, ScreenLayout, ScreenMoment, ScreenTransition, TextAlign, TextField, TitleCorner } from "~~/lib/culto";

import { HYMNS_SCENE } from "~/utils/culto/backgrounds";
import { importSlides } from "~/utils/culto/import-slides";
import { parseDeck, setSlideMeta, slideBackground } from "~/utils/culto/markdown";
import { importImage, mediaUrl } from "~/utils/culto/media";
import { itemLook, screenMoment } from "~/utils/culto/moment";
import { sameStyle } from "~/utils/culto/style-copy";
import { DEFAULT_TRANSITIONS, NOTICE_KIND_LABELS, SCREEN_LAYOUT_LABELS, SCREEN_MOMENT_LABELS, TITLE_CORNER_LABELS } from "~~/lib/culto";

// The fields of one element of the service, by kind. Every change is saved
// at once (the store writes to this device) and the screens re-flow.
// `live`: editing while the service is projected. The changes are only
// proposed ("change") over a copy, applied when the operator says so; what
// changes the order itself (removing it, its section) is left to the editor.
const props = defineProps<{
  entry: ItemScreens;
  live?: boolean;
  /** Straight to the slides of a presentation (a phone's «Editar»); closing them says so. */
  slides?: boolean;
}>();

const emit = defineEmits<{
  (e: "remove"): void;
  (e: "change", changes: Partial<CultoItem>): void;
  /** Enter on a complete passage in its field. */
  (e: "referenceDone"): void;
  /** Its slides closed; `details`: to go on to the rest of its settings. */
  (e: "slidesClosed", details: boolean): void;
}>();

const culto = useCultoStore();
const bible = useBibleStore();
const songbook = useSongbookStore();
const { versions } = storeToRefs(bible);
const { manifest } = storeToRefs(songbook);

const item = computed(() => props.entry.item);

function set(changes: Partial<CultoItem>) {
  if (props.live)
    emit("change", changes);
  else
    culto.updateItem(item.value.id, changes);
}

function field<K extends string>(key: K) {
  return computed({
    get: () => (item.value as Record<string, unknown>)[key] as string ?? "",
    set: (value: string) => set({ [key]: value } as Partial<CultoItem>),
  });
}

const eyebrow = field("eyebrow");
const title = field("title");
const reference = field("reference");
const body = field("body");
const notes = field("notes");
const markdown = field("markdown");
/** The texts' models, by field (refs inside an object stay refs in the template). */
const fieldModels = { eyebrow, title, reference, body };

const { sections } = storeToRefs(culto);
const sectionItems = computed(() => [
  { label: "Ninguna (suelto)", value: "none" },
  ...sections.value.map(s => ({ label: s.title, value: s.id })),
]);
/** A screen on its own can start a section, to add more to its moment. */
const canGroup = computed(() => item.value.kind === "screen" && !item.value.sectionId);

const songbookItems = computed(() => manifest.value.map(sb => ({ label: sb.name, value: sb.id })));

// Where its number and title go: the church's theme says, unless chosen here.
const themeCorner = computed(() => culto.theme.titleCorner ?? "bottom-start");
const hymnCorner = computed({
  get: () => (item.value.kind === "hymn" && item.value.titleCorner) || themeCorner.value,
  set: (value: TitleCorner) => set({
    titleCorner: value === themeCorner.value
      ? undefined
      : value,
  } as Partial<CultoItem>),
});
const hymnCornerHelp = computed(() => (item.value.kind === "hymn" && item.value.titleCorner
  ? `Solo en este himno: ${TITLE_CORNER_LABELS[item.value.titleCorner].toLowerCase()}.`
  : `Como en el tema de la iglesia: ${TITLE_CORNER_LABELS[themeCorner.value].toLowerCase()}.`));

const songId = computed({
  get: () => item.value.kind === "hymn"
    ? item.value.songId
    : 0,
  set: (value: number) => {
    if (value >= 1) {
      set({
        songId: Math.round(value),
      });
    }
  },
});

// How the text of a screen lines up; a title is centred unless chosen.
/** The texts of a screen, in the order they are shown. */
const textFields: { field: TextField; label: string; name: string; help?: string }[] = [
  {
    field: "eyebrow",
    label: "Etiqueta",
    name: "la etiqueta",
    help: "Arriba, en letra pequeña: «Santa Cena», «Anuncios»…",
  },
  { field: "title", label: "Título", name: "el título" },
  {
    field: "reference",
    label: "Referencia o subtítulo",
    name: "la referencia",
    help: "Una cita se completa sola: «1jn 1.3» y Enter → «1 Juan 1:3».",
  },
  {
    field: "body",
    label: "Texto",
    name: "el texto",
    help: "Si no cabe, sigue en otras diapositivas. Una línea en blanco separa párrafos.",
  },
];

const alignItems: { label: string; value: TextAlign; icon: string }[] = [
  { label: "Izquierda", value: "start", icon: "i-tabler-align-left" },
  { label: "Centro", value: "center", icon: "i-tabler-align-center" },
  { label: "Derecha", value: "end", icon: "i-tabler-align-right" },
];
const screenAlign = computed<TextAlign>(() => {
  const it = item.value;
  if (it.kind !== "screen")
    return "start";
  return it.align ?? (it.layout === "title"
    ? "center"
    : "start");
});

// The moment whose backgrounds the picker offers first: the section's, or
// the screen's own; readings have theirs.
const backgroundMoment = computed(() => {
  const it = item.value;
  const section = sections.value.find(s => s.id === it.sectionId);
  if (section)
    return { moment: section.moment, label: section.title };
  if (it.kind === "screen") {
    return {
      moment: screenMoment(it),
      label: itemLook(it).label,
    };
  }
  if (it.kind === "hymn")
    return { moment: "hymns" as const, label: "himnos" };
  if (it.kind === "reading")
    return { moment: "reading" as const, label: "lecturas" };
  return null;
});

// Which moment a screen is: its icon and colour in the order.
const momentItems = (Object.keys(SCREEN_MOMENT_LABELS) as ScreenMoment[]).map(value => ({ label: SCREEN_MOMENT_LABELS[value], value }));
const moment = computed({
  get: () => item.value.kind === "screen"
    ? screenMoment(item.value)
    : "other",
  set: (value: ScreenMoment) => set({ moment: value }),
});

const layoutItems = (Object.keys(SCREEN_LAYOUT_LABELS) as ScreenLayout[]).map(value => ({ label: SCREEN_LAYOUT_LABELS[value], value }));
const modeItems: { label: string; value: ReadingMode }[] = [
  { label: "Ajustar a la pantalla", value: "fit" },
  { label: "Un versículo por diapositiva", value: "verse" },
];
const versionItems = computed(() => versions.value.map(v => ({ label: v.label, value: v.id })));

/** What it shows without a background of its own: its section's, if it gives one. */
const inheritedBackground = computed(() => props.entry.inherited);
const inheritedNote = computed(() => {
  if (!inheritedBackground.value)
    return undefined;
  const section = sections.value.find(s => s.id === item.value.sectionId);
  return !section || JSON.stringify(inheritedBackground.value) === JSON.stringify(HYMNS_SCENE)
    ? "El de los himnos."
    : `El de su sección, «${section.title}». Se cambia en la diapositiva que la abre.`;
});
const background = computed({
  get: () => item.value.background,
  set: (value: Background | undefined) => set({ background: value }),
});

// Slides in Markdown: the element's background is for the slides without
// one of their own (`background:` in the text). Said under it, with how
// many have their own, so changing it never seems to do nothing (NN/g:
// visibility of system status); and one button to use it in all of them,
// which takes their own out of the text (with «Deshacer»).
const ownBackgrounds = computed(() => {
  const it = item.value;
  if (it.kind !== "markdown")
    return null;
  const slides = parseDeck(it.markdown).slides.filter(s => s.meta.hide !== true && s.meta.disabled !== true);
  return {
    own: slides.filter(s => slideBackground(s.meta.background)).length,
    total: slides.length,
  };
});
const { show: toast } = useUndoToast();
function backgroundForAll() {
  const it = item.value;
  if (it.kind !== "markdown")
    return;
  const before = it.markdown;
  let text = before;
  let n = 0;
  for (const s of parseDeck(before).slides.reverse()) {
    if (s.meta.background === undefined)
      continue;
    text = setSlideMeta(text, s.index, "background", null);
    n++;
  }
  if (!n)
    return;
  set({ markdown: text } as Partial<CultoItem>);
  toast(`${n === 1
    ? "Una diapositiva dejó"
    : `${n} diapositivas dejaron`} su propio fondo: ahora todas usan este.`, {
    label: "Deshacer",
    run: () => set({ markdown: before } as Partial<CultoItem>),
  }, 10000);
}

// Image layout: the picture.
const imageInput = useTemplateRef<HTMLInputElement>("image");
const imageUrl = ref<string | null>(null);
watchEffect(async () => {
  const it = item.value;
  imageUrl.value = it.kind === "screen" && it.mediaId
    ? await mediaUrl(it.mediaId)
    : null;
});
async function onImage(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (file)
    set({ mediaId: await importImage(file, file.name) });
}

// Slides: more pages from a PDF or images, after the ones it has.
// ------------------------------------------------------------ markdown
// The talk is one text, as in Slidev: «---» starts a new slide. It is
// written in its own screen (CultoMarkdownEditor): the slides, the view of
// the chosen one and the text, side by side.
const markdownOpen = ref(!!props.slides);
let toRest = false;
function toDetails() {
  toRest = true;
  markdownOpen.value = false;
}
watch(markdownOpen, (open) => {
  if (!open)
    emit("slidesClosed", toRest);
  toRest = false;
});
const markdownCount = computed(() => item.value.kind === "markdown"
  ? parseDeck(item.value.markdown).slides.length
  : 0);

// The slide where the cursor is: shown in the preview (its first screen)
// when the cursor goes to another one.
const markdownSlide = ref(0);
const screenFocus = useScreenFocus();
watch(markdownSlide, (n) => {
  const screen = props.entry.all.find(s => s.key === `s${n}` || s.key.includes(`:s${n}:`));
  if (screen)
    screenFocus.value = { itemId: item.value.id, key: screen.key };
});

// The guide to writing them, beside the text (the editor stays as it is).
const guideOpen = ref(false);

const pagesInput = useTemplateRef<HTMLInputElement>("pages");
const importing = ref<ImportProgress | null>(null);
const importError = ref("");
async function onPages(e: Event) {
  const files = [
    ...(e.target as HTMLInputElement).files ?? [],
  ];
  (e.target as HTMLInputElement).value = "";
  const it = item.value;
  if (!files.length || it.kind !== "slides")
    return;
  importError.value = "";
  importing.value = { done: 0, total: files.length, name: files[0]!.name };
  try {
    const ids = await importSlides(files, (p) => {
      importing.value = p;
    });
    set({
      pages: [
        ...it.pages,
        ...ids,
      ],
    });
  }
  catch (err) {
    importError.value = `No se pudo leer el archivo: ${err instanceof Error
      ? err.message
      : String(err)}`;
  }
  finally {
    importing.value = null;
  }
}

const scalePercent = computed({
  get: () => Math.round((item.value.scale ?? 1) * 100),
  set: (value: number) => set({ scale: Math.round(value) / 100 }),
});

// ------------------------------------------------------------ styles
// Content first, then what changes how it looks (NN/g: proximity, forms in
// the order of the task, progressive disclosure): each text has its own
// style right under it, behind «Aa»; the whole screen's, the size and the
// background are in «Aspecto».

/** «de el título» → «del título». */
function ofName(name: string) {
  return name.startsWith("el ")
    ? `del ${name.slice(3)}`
    : `de ${name}`;
}

const openStyles = ref(new Set<TextField>());
function toggleStyle(field: TextField) {
  const next = new Set(openStyles.value);
  if (next.has(field))
    next.delete(field);
  else
    next.add(field);
  openStyles.value = next;
}
function styleOf(field: TextField): FieldStyle | undefined {
  return item.value.kind === "screen"
    ? item.value.styles?.[field]
    : undefined;
}
function setStyle(field: TextField, value: FieldStyle | undefined) {
  if (item.value.kind !== "screen")
    return;
  const styles = { ...item.value.styles };
  if (value)
    styles[field] = value;
  else
    delete styles[field];
  set({
    styles: Object.keys(styles).length
      ? styles
      : undefined,
  } as Partial<CultoItem>);
}

type EditorTab = "content" | "look" | "notes";
const tabs: { value: EditorTab; label: string }[] = [
  { value: "content", label: "Contenido" },
  { value: "look", label: "Aspecto" },
  { value: "notes", label: "Notas" },
];
const tabsId = useId();
const tab = ref<EditorTab>("content");
/** ← → between the tabs, as any tablist. */
function onTabKey(event: KeyboardEvent) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
    return;
  event.preventDefault();
  const at = tabs.findIndex(t => t.value === tab.value);
  tab.value = tabs[(at + (event.key === "ArrowRight"
    ? 1
    : -1) + tabs.length) % tabs.length]!.value;
  document.getElementById(`${tabsId}-${tab.value}`)?.focus();
}

// A text of the screen's preview touched twice, or «Escribir» on its
// floating bar (screen-manager.vue): its field, in sight and ready to write.
const editOnScreen = useState<{ field: TextField; at: number } | null>("culto-edit-on-screen", () => null);
const editorRoot = useTemplateRef<HTMLElement>("editorRoot");
watch(editOnScreen, async (asked) => {
  if (!asked || item.value.kind !== "screen")
    return;
  const { field } = asked;
  editOnScreen.value = null;
  tab.value = "content";
  await nextTick();
  const box = editorRoot.value?.querySelector<HTMLElement>(`[data-text-field="${field}"]`);
  const input = box?.querySelector<HTMLInputElement | HTMLTextAreaElement>("textarea, input");
  box?.scrollIntoView({ block: "center", behavior: "smooth" });
  input?.focus({ preventScroll: true });
  box?.classList.remove("field-flash");
  void box?.offsetWidth;
  box?.classList.add("field-flash");
});

// ------------------------------------------------------------ copy the style
// «Usar este estilo en…»: this element's background, transition, size and
// alignment given to the others of its kind, of its section or of the
// whole service (style-copy.ts); each count says how many would change.
const KIND_ALL: Record<CultoItem["kind"], string> = {
  hymn: "Todos los himnos",
  screen: "Todas las diapositivas sueltas",
  reading: "Todas las lecturas",
  markdown: "Todas las presentaciones escritas",
  slides: "Todas las presentaciones importadas",
};
function styleTargets(filter: (i: CultoItem) => boolean): string[] {
  return (culto.current?.items ?? [])
    .filter(i => i.id !== item.value.id && filter(i) && !sameStyle(item.value, i))
    .map(i => i.id);
}
function giveStyle(ids: string[]) {
  const before = culto.applyStyle(item.value.id, ids);
  if (before.length) {
    toast(`Estilo usado en ${before.length} ${before.length === 1
      ? "elemento"
      : "elementos"}`, {
      label: "Deshacer",
      run: () => culto.restoreItems(before),
    });
  }
}
const styleMenu = computed(() => {
  const own = item.value;
  const section = own.sectionId
    ? sections.value.find(s => s.id === own.sectionId)
    : undefined;
  const options = [
    {
      label: KIND_ALL[own.kind],
      icon: "i-tabler-copy",
      ids: styleTargets(i => i.kind === own.kind),
    },
    ...(section
      ? [
          {
            label: `Toda la sección «${section.title}»`,
            icon: "i-tabler-stack-2",
            ids: styleTargets(i => i.sectionId === section.id),
          },
        ]
      : []),
    {
      label: "Todo el culto",
      icon: "i-tabler-list-details",
      ids: styleTargets(() => true),
    },
  ];
  return [
    options.map(o => ({
      label: `${o.label} (${o.ids.length})`,
      icon: o.icon,
      disabled: !o.ids.length,
      onSelect: () => giveStyle(o.ids),
    })),
  ];
});
// Its own transition, entering it and between its screens; none: the theme's.
const themeTransitions = computed(() => useCultoStore().theme.transitions ?? DEFAULT_TRANSITIONS);
const transition = computed({
  get: () => item.value.transition,
  set: (value: ScreenTransition | undefined) => set({ transition: value } as Partial<CultoItem>),
});
onMounted(() => {
  if (!bible.loaded)
    bible.refresh();
});
</script>

<template>
  <div ref="editorRoot" class="flex min-h-full flex-col gap-5">
    <!-- One thing at a time (NN/g, «Tabs, Used Right»): what it says, how it
      looks, and the notes, which are not projected. -->
    <div
      role="tablist"
      aria-label="Editar el elemento"
      class="editor-tabs flex border-b border-default"
      @keydown="onTabKey"
    >
      <button
        v-for="t in tabs"
        :id="`${tabsId}-${t.value}`"
        :key="t.value"
        type="button"
        role="tab"
        :aria-selected="tab === t.value"
        :aria-controls="`${tabsId}-panel`"
        :tabindex="tab === t.value ? 0 : -1"
        class="flex min-h-11 flex-1 items-center justify-center gap-1.5 text-[0.9375rem] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        :class="tab === t.value ? 'text-primary shadow-[inset_0_-3px_0_var(--ui-primary)]' : 'text-muted hover:text-highlighted'"
        :data-editor-tab="t.value"
        @click="tab = t.value"
      >
        {{ t.label }}
        <template v-if="t.value === 'notes' && notes">
          <span class="size-1.5 rounded-full bg-primary" aria-hidden="true" />
          <span class="sr-only">(tiene)</span>
        </template>
      </button>
    </div>

    <!-- Kept while in another tab: what is being typed, and the field the
      preview goes to, stay. -->
    <div
      v-show="tab === 'content'"
      :id="tab === 'content' ? `${tabsId}-panel` : undefined"
      role="tabpanel"
      :aria-labelledby="`${tabsId}-content`"
      class="flex flex-col gap-5"
    >
      <!-- Hymn -->
      <CultoEditorBlock v-if="item.kind === 'hymn'" title="Himno">
        <!-- Found as in the hymnal's search: number, title or lyric. -->
        <UFormField label="Himno" help="Escribe el número, una palabra del título o una frase de la letra.">
          <CultoHymnSearch
            v-model="songId"
            :songbook-id="item.songbookId"
            @done="emit('referenceDone')"
          />
        </UFormField>
        <UFormField label="Himnario" help="Puede ser otro que el elegido en Ajustes.">
          <USelect
            :model-value="item.songbookId"
            :items="songbookItems"
            size="lg"
            class="w-full sm:w-56"
            @update:model-value="v => set({ songbookId: String(v) })"
          />
        </UFormField>
      </CultoEditorBlock>

      <!-- Reading -->
      <CultoEditorBlock v-else-if="item.kind === 'reading'" title="Lectura">
        <div class="flex flex-wrap gap-3">
          <UFormField label="Cita" class="flex-[999] min-w-64" help="Escríbela o elige libro, capítulo y versículos.">
            <CultoPassagePicker v-model="reference" :version-id="item.versionId" @done="emit('referenceDone')" />
          </UFormField>
          <!-- On its own line, all of it; beside the passage, just what it needs. -->
          <UFormField label="Versión" class="grow basis-56">
            <USelect
              :model-value="item.versionId || bible.currentId"
              :items="versionItems"
              size="lg"
              class="w-full"
              @update:model-value="v => set({ versionId: String(v) })"
            />
          </UFormField>
        </div>
        <UFormField label="Cómo repartir">
          <URadioGroup
            :model-value="item.mode"
            :items="modeItems"
            orientation="horizontal"
            @update:model-value="v => set({ mode: v as ReadingMode })"
          />
        </UFormField>
      </CultoEditorBlock>

      <!-- Slides -->
      <CultoEditorBlock v-else-if="item.kind === 'slides'" title="Presentación">
        <UFormField label="Nombre" help="Para reconocerla en el orden; no se proyecta.">
          <UInput v-model="title" size="lg" class="w-full">
            <template v-if="title" #trailing>
              <AppClearButton @clear="title = ''" />
            </template>
          </UInput>
        </UFormField>
        <div class="flex flex-col gap-2">
          <span class="text-sm">{{ item.pages.length }} {{ item.pages.length === 1 ? 'diapositiva' : 'diapositivas' }}</span>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-tabler-file-plus"
            label="Agregar PDF o imágenes"
            class="self-start"
            :loading="!!importing"
            @click="pagesInput?.click()"
          />
          <p v-if="importing" class="text-xs opacity-70">
            Preparando {{ importing.name }}: {{ importing.done }} de {{ importing.total }}…
          </p>
          <p v-if="importError" class="text-xs text-error">
            {{ importError }}
          </p>
          <p class="text-xs opacity-70">
            De PowerPoint, Keynote o Google Slides: expórtalas como PDF. Para quitar una, ocúltala en la fila de diapositivas.
          </p>
          <input
            ref="pages"
            type="file"
            accept="application/pdf,image/*"
            multiple
            class="hidden"
            @change="onPages"
          >
        </div>
      </CultoEditorBlock>

      <!-- Slides in Markdown -->
      <CultoEditorBlock v-else-if="item.kind === 'markdown'" title="Presentación">
        <UFormField label="Nombre" help="Para reconocerla en el orden; no se proyecta.">
          <UInput v-model="title" size="lg" class="w-full">
            <template v-if="title" #trailing>
              <AppClearButton @clear="title = ''" />
            </template>
          </UInput>
        </UFormField>
        <div class="flex flex-wrap items-center gap-3 rounded-item p-3 ring-1 ring-default" data-markdown-summary>
          <span class="flex min-w-0 flex-[1_1_14rem] flex-col">
            <span class="text-sm font-bold text-highlighted">
              {{ markdownCount ? `${markdownCount} ${markdownCount === 1 ? "diapositiva" : "diapositivas"}` : "Sin diapositivas todavía" }}
            </span>
            <span class="text-xs text-muted">Su orden, lo que dicen y cómo se ven.</span>
          </span>
          <UButton
            icon="i-tabler-edit"
            label="Editar las diapositivas"
            data-markdown-open
            @click="markdownOpen = true"
          />
        </div>
        <UModal
          v-model:open="markdownOpen"
          fullscreen
          :title="title || 'Presentación'"
          description="Sus diapositivas: su orden, lo que dicen y cómo se ven."
        >
          <template #content>
            <CultoMarkdownEditor
              v-model="markdown"
              v-model:slide="markdownSlide"
              v-model:background="background"
              v-model:transition="transition"
              v-model:scale="scalePercent"
              :inherited="inheritedBackground"
              :inherited-note="inheritedNote"
              :entry="entry"
              :title="title"
              :saved="!live"
              :details="slides"
              @arrange="kept => set(kept as Partial<CultoItem>)"
              @details="toDetails"
              @close="markdownOpen = false"
            />
          </template>
        </UModal>
        <UButton
          color="neutral"
          variant="soft"
          icon="i-tabler-help-circle"
          label="Cómo se escribe"
          class="self-start"
          @click="guideOpen = true"
        />
        <USlideover
          v-model:open="guideOpen"
          side="right"
          title="Diapositivas en Markdown"
          :ui="{ content: 'max-w-3xl' }"
        >
          <template #body>
            <AppDialogAbout>
              Cómo escribir las diapositivas del sermón, paso a paso.
            </AppDialogAbout>
            <CultoMarkdownGuide />
          </template>
        </USlideover>
      </CultoEditorBlock>

      <!-- An announcement from a template: its name and its fields. -->
      <CultoEditorBlock
        v-else-if="item.kind === 'screen' && item.notice"
        :title="`Anuncio · ${NOTICE_KIND_LABELS[item.notice.kind]}`"
      >
        <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <UFormField label="Etiqueta" help="Arriba, en letra pequeña.">
            <UInput v-model="eyebrow" size="lg" class="w-full" />
          </UFormField>
          <UFormField :label="item.notice.kind === 'event' ? 'Nombre de la actividad' : 'Título'">
            <UInput v-model="title" size="lg" class="w-full" />
          </UFormField>
        </div>
        <CultoNoticeEditor :notice="item.notice" @update="n => set({ notice: n })" />
      </CultoEditorBlock>

      <!-- Screen -->
      <template v-else>
        <CultoEditorBlock title="Qué es">
          <UFormField label="Momento" help="Decide los fondos que se ofrecen primero.">
            <USelect
              v-model="moment"
              :items="momentItems"
              size="lg"
              class="w-full sm:w-64"
            />
          </UFormField>
          <UFormField label="Diseño">
            <URadioGroup
              :model-value="item.layout"
              :items="layoutItems"
              orientation="horizontal"
              variant="card"
              @update:model-value="v => set({ layout: v as ScreenLayout })"
            />
          </UFormField>
          <UFormField v-if="item.layout === 'image'" label="Imagen" help="Un afiche, una foto: se muestra entera.">
            <div class="flex items-center gap-3">
              <img
                v-if="imageUrl"
                :src="imageUrl"
                alt=""
                class="h-16 aspect-video object-contain rounded-tile ring-1 ring-default bg-muted"
              >
              <UButton
                color="neutral"
                variant="outline"
                icon="i-tabler-photo"
                :label="item.mediaId ? 'Cambiar imagen' : 'Elegir imagen'"
                @click="imageInput?.click()"
              />
            </div>
            <input
              ref="image"
              type="file"
              accept="image/*"
              class="hidden"
              @change="onImage"
            >
          </UFormField>
          <p v-if="item.layout === 'logo'" class="text-sm opacity-75">
            El logo y el nombre son los del tema de la iglesia (en «Opciones» del culto).
          </p>
        </CultoEditorBlock>
        <!-- What it says: each text with its own style right under it. -->
        <CultoEditorBlock title="Contenido">
          <template v-for="f in textFields" :key="f.field">
            <UFormField
              v-if="f.field !== 'body' || item.layout === 'text'"
              :label="f.label"
              :help="f.help"
              :data-text-field="f.field"
            >
              <template #hint>
                <UButton
                  color="neutral"
                  :variant="openStyles.has(f.field) ? 'soft' : 'ghost'"
                  size="xs"
                  class="relative font-semibold"
                  :aria-expanded="openStyles.has(f.field)"
                  :aria-label="`Estilo ${ofName(f.name)}${styleOf(f.field) ? ' (cambiado)' : ''}`"
                  :title="`Alineación y tamaño ${ofName(f.name)}`"
                  @click="toggleStyle(f.field)"
                >
                  Aa
                  <span v-if="styleOf(f.field)" class="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary" aria-hidden="true" />
                </UButton>
              </template>
              <div class="flex flex-col gap-2">
                <UTextarea
                  v-if="f.field === 'title' || f.field === 'body'"
                  v-model="fieldModels[f.field].value"
                  :rows="f.field === 'title' ? 2 : 6"
                  autoresize
                  size="lg"
                  class="w-full"
                  :ui="{ base: 'pe-9', trailing: 'items-start pt-1.5' }"
                >
                  <template v-if="fieldModels[f.field].value" #trailing>
                    <AppClearButton :label="`Borrar ${f.name}`" @clear="fieldModels[f.field].value = ''" />
                  </template>
                </UTextarea>
                <CultoReferenceInput
                  v-else-if="f.field === 'reference'"
                  v-model="fieldModels[f.field].value"
                  :clear-label="`Borrar ${f.name}`"
                />
                <UInput
                  v-else
                  v-model="fieldModels[f.field].value"
                  size="lg"
                  class="w-full"
                >
                  <template v-if="fieldModels[f.field].value" #trailing>
                    <AppClearButton :label="`Borrar ${f.name}`" @clear="fieldModels[f.field].value = ''" />
                  </template>
                </UInput>
                <CultoFieldStyle
                  v-if="openStyles.has(f.field)"
                  :model-value="styleOf(f.field)"
                  :name="f.name"
                  :inherited-align="screenAlign"
                  @update:model-value="v => setStyle(f.field, v)"
                />
              </div>
            </UFormField>
          </template>
        </CultoEditorBlock>
      </template>

      <!-- The section it belongs to (the Lord's supper, the offering…). -->
      <UFormField
        v-if="!live && (sectionItems.length > 1 || canGroup)"
        label="Sección"
        help="Una sección junta diapositivas sueltas, lecturas e himnos de un momento del culto, y se mueven juntos."
      >
        <div class="flex flex-wrap items-center gap-2">
          <USelect
            v-if="sectionItems.length > 1"
            :model-value="item.sectionId ?? 'none'"
            :items="sectionItems"
            size="lg"
            class="w-full sm:w-64"
            @update:model-value="v => culto.setItemSection(item.id, v === 'none' ? undefined : String(v))"
          />
          <UButton
            v-if="canGroup"
            color="neutral"
            variant="outline"
            icon="i-tabler-stack-2"
            label="Agrupar en una sección"
            @click="culto.groupInSection(item.id)"
          />
        </div>
      </UFormField>
    </div>

    <div
      v-if="tab === 'look'"
      :id="`${tabsId}-panel`"
      role="tabpanel"
      :aria-labelledby="`${tabsId}-look`"
      class="flex flex-col gap-5"
    >
      <!-- Its number and title: the theme's corner, or one of its own. -->
      <UFormField v-if="item.kind === 'hymn'" label="Título del himno" :help="hymnCornerHelp">
        <div class="flex flex-wrap items-end gap-3">
          <CultoCornerPicker v-model="hymnCorner" />
          <UButton
            v-if="item.titleCorner"
            color="neutral"
            variant="link"
            size="sm"
            label="Como en el tema"
            @click="set({ titleCorner: undefined })"
          />
        </div>
      </UFormField>
      <UFormField
        v-if="item.kind === 'screen' && (item.layout === 'title' || item.layout === 'quote' || item.layout === 'text')"
        label="Alineación de toda la diapositiva"
        help="Cada texto puede tener la suya con «Aa»."
      >
        <!-- Three tiles apart, each a third of the width (never wider
              than a phone), the icon over its word; the chosen one lit. -->
        <div
          role="radiogroup"
          aria-label="Alineación de toda la diapositiva"
          class="grid w-full max-w-sm grid-cols-3 gap-2"
          data-screen-align
        >
          <button
            v-for="a in alignItems"
            :key="a.value"
            type="button"
            role="radio"
            :aria-checked="screenAlign === a.value"
            class="flex min-w-0 flex-col items-center gap-1 rounded-item px-2 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            :class="screenAlign === a.value
              ? 'bg-primary/10 text-primary ring-2 ring-primary'
              : 'text-default ring-1 ring-default hover:bg-elevated'"
            @click="set({ align: a.value })"
          >
            <UIcon :name="a.icon" class="size-5" />
            <span class="truncate">{{ a.label }}</span>
          </button>
        </div>
      </UFormField>
      <UFormField
        v-if="item.kind !== 'hymn'"
        :label="`Tamaño de letra · ${scalePercent} %`"
        :help="item.kind === 'markdown' ? 'Para todas sus diapositivas, sobre lo que cada una tenga.' : undefined"
      >
        <USlider
          v-model="scalePercent"
          :min="60"
          :max="150"
          :step="5"
        />
      </UFormField>
      <UFormField v-if="item.kind !== 'slides'" label="Fondo">
        <CultoBackgroundPicker
          v-model="background"
          inherit
          :inherited="inheritedBackground"
          :inherited-note="inheritedNote"
          :moment="backgroundMoment?.moment"
          :moment-label="backgroundMoment?.label"
        />
        <div
          v-if="ownBackgrounds?.own"
          class="mt-3 flex flex-col items-start gap-2 rounded-item bg-warning/10 px-3 py-2.5 text-sm text-default"
          data-own-backgrounds
        >
          <p class="text-pretty">
            <template v-if="ownBackgrounds.own === ownBackgrounds.total">
              Las {{ ownBackgrounds.total }} diapositivas tienen su propio fondo en el texto: este no se ve en ninguna.
            </template>
            <template v-else>
              {{ ownBackgrounds.own }} de {{ ownBackgrounds.total }} diapositivas tienen su propio fondo en el texto: este se ve en las otras {{ ownBackgrounds.total - ownBackgrounds.own }}.
            </template>
          </p>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-tabler-photo-check"
            label="Usar este fondo en todas"
            data-own-backgrounds-clear
            @click="backgroundForAll"
          />
        </div>
      </UFormField>
      <UFormField label="Transición" help="Al entrar a este elemento y entre sus diapositivas.">
        <CultoTransitionPicker
          v-model="transition"
          inherit
          :inherited="themeTransitions.element"
          label="Transición de este elemento"
        />
      </UFormField>
      <div v-if="!live" class="flex flex-wrap items-center gap-2 border-t border-default pt-4">
        <UDropdownMenu :items="styleMenu">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-tabler-brush"
            trailing-icon="i-tabler-chevron-down"
            label="Usar este estilo en…"
            data-copy-style
          />
        </UDropdownMenu>
        <span class="text-xs text-muted text-pretty">El fondo, la transición, el tamaño y la alineación.</span>
      </div>
    </div>

    <div
      v-if="tab === 'notes'"
      :id="`${tabsId}-panel`"
      role="tabpanel"
      :aria-labelledby="`${tabsId}-notes`"
    >
      <UFormField label="Notas para quien dirige" help="No se proyectan; se ven en el culto en vivo.">
        <UTextarea
          v-model="notes"
          :rows="5"
          autoresize
          class="w-full"
          :ui="{ base: 'pe-9', trailing: 'items-start pt-1' }"
        >
          <template v-if="notes" #trailing>
            <AppClearButton label="Borrar las notas" @clear="notes = ''" />
          </template>
        </UTextarea>
      </UFormField>
    </div>

    <!-- Last, apart from what is used all the time (NN/g: consequential
      options away from the benign ones). It can be undone. -->
    <div v-if="!live" class="mt-auto border-t border-default pt-3">
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-tabler-trash"
        label="Quitar del culto"
        class="-ms-2 text-muted hover:text-error"
        data-item-remove
        @click="emit('remove')"
      />
    </div>
  </div>
</template>

<style scoped>
/* The field of a text touched on the preview: lit for a moment. */
.field-flash {
  animation: field-flash 1.4s ease;
  border-radius: var(--radius-item, 12px);
}
@keyframes field-flash {
  0%,
  40% {
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--ui-primary) 35%, transparent);
    background: color-mix(in srgb, var(--ui-primary) 8%, transparent);
  }
}
@media (prefers-reduced-motion: reduce) {
  .field-flash {
    animation: none;
  }
}
</style>
