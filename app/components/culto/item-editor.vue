<script setup lang="ts">
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { ImportProgress } from "~/utils/culto/import-slides";
import type { Background, CultoItem, FieldStyle, ReadingMode, ScreenLayout, ScreenMoment, ScreenTransition, TextAlign, TextField, TitleCorner } from "~~/lib/culto";

import { GALLERY } from "~/utils/culto/backgrounds";
import { importSlides, markdownDownload, talksFromFiles } from "~/utils/culto/import-slides";
import { deckTitle, parseDeck, slideAtLine } from "~/utils/culto/markdown";
import { importImage, mediaUrl } from "~/utils/culto/media";
import { itemLook, rowTitle, screenMoment } from "~/utils/culto/moment";
import { DEFAULT_TRANSITIONS, SCREEN_LAYOUT_LABELS, SCREEN_MOMENT_LABELS, TITLE_CORNER_LABELS, TRANSITION_LABELS, TRANSITION_SPEED_LABELS } from "~~/lib/culto";

// The fields of one element of the service, by kind. Every change is saved
// at once (the store writes to this device) and the screens re-flow.
// `live`: editing while the service is projected. The changes are only
// proposed ("change") over a copy, applied when the operator says so; what
// changes the order itself (removing it, its section) is left to the editor.
const props = defineProps<{
  entry: ItemScreens;
  live?: boolean;
}>();

const emit = defineEmits<{
  (e: "remove"): void;
  (e: "change", changes: Partial<CultoItem>): void;
  /** Enter on a complete passage in its field. */
  (e: "referenceDone"): void;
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
  { field: "reference", label: "Referencia o subtítulo", name: "la referencia" },
  {
    field: "body",
    label: "Texto",
    name: "el texto",
    help: "Si no cabe, sigue en otras pantallas. Una línea en blanco separa párrafos.",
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
  { label: "Un versículo por pantalla", value: "verse" },
];
const versionItems = computed(() => versions.value.map(v => ({ label: v.label, value: v.id })));

const background = computed({
  get: () => item.value.background,
  set: (value: Background | undefined) => set({ background: value }),
});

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
// The talk is one text, as in Slidev: «---» starts a new slide.
const markdownArea = useTemplateRef<{ textareaRef?: HTMLTextAreaElement }>("markdownArea");
function addMarkdownSlide() {
  const text = markdown.value.replace(/\s+$/, "");
  markdown.value = `${text}${text ? "\n\n---\n\n" : ""}## `;
  nextTick(() => {
    const el = markdownArea.value?.textareaRef;
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      el.scrollTop = el.scrollHeight;
    }
  });
}
async function downloadMarkdown() {
  const it = item.value;
  if (it.kind !== "markdown")
    return;
  // With pictures of this device: a .zip with them.
  const { blob, name } = await markdownDownload(it.title || deckTitle(it.markdown), it.markdown);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The slide where the cursor is: set by hand below the text, and shown in
// the preview (its first screen) when the cursor goes to another one.
const markdownSlide = ref(0);
function followCursor(e: Event) {
  const el = e.target as HTMLTextAreaElement;
  const line = el.value.slice(0, el.selectionStart).split("\n").length - 1;
  const slide = slideAtLine(parseDeck(el.value), line);
  if (slide)
    markdownSlide.value = slide.index;
}
const screenFocus = useScreenFocus();
watch(markdownSlide, (n) => {
  const screen = props.entry.all.find(s => s.key === `s${n}` || s.key.includes(`:s${n}:`));
  if (screen)
    screenFocus.value = { itemId: item.value.id, key: screen.key };
});

// The cursor when the field was left (a button takes the focus).
let lastCursor: number | null = null;
function rememberCursor(e: Event) {
  lastCursor = (e.target as HTMLTextAreaElement).selectionEnd;
}

/** Text at the cursor (or at the end), on lines of its own. */
function insertMarkdown(text: string) {
  const el = markdownArea.value?.textareaRef;
  const value = markdown.value;
  const at = el && document.activeElement === el
    ? el.selectionEnd
    : lastCursor ?? value.length;
  const before = value.slice(0, at).replace(/[ \t]*$/, "");
  const after = value.slice(at);
  const lead = !before || before.endsWith("\n\n")
    ? ""
    : before.endsWith("\n")
      ? "\n"
      : "\n\n";
  const tail = after.startsWith("\n")
    ? ""
    : "\n";
  markdown.value = `${before}${lead}${text}${tail}${after}`;
  const caret = before.length + lead.length + text.length;
  nextTick(() => {
    const area = markdownArea.value?.textareaRef;
    area?.focus();
    area?.setSelectionRange(caret, caret);
  });
}

const markdownInput = useTemplateRef<HTMLInputElement>("markdownFile");
const markdownMessage = ref("");
/** A .md (alone, with its pictures, or in a .zip): it replaces the text. */
async function onMarkdownFile(e: Event) {
  const files = [
    ...(e.target as HTMLInputElement).files ?? [],
  ];
  (e.target as HTMLInputElement).value = "";
  markdownMessage.value = "";
  try {
    const { talks } = await talksFromFiles(files);
    const talk = talks[0];
    if (!talk) {
      markdownMessage.value = "No vino ningún archivo .md.";
      return;
    }
    set({ markdown: talk.markdown } as Partial<CultoItem>);
    if (talk.missing.length)
      markdownMessage.value = `Faltan imágenes: ${talk.missing.join(", ")}. Elígelas junto con el .md, o en un .zip con él.`;
  }
  catch (err) {
    markdownMessage.value = `No se pudo leer: ${err instanceof Error
      ? err.message
      : String(err)}`;
  }
}

const markdownImageInput = useTemplateRef<HTMLInputElement>("markdownImage");
const addingImage = ref(false);
/** Pictures of this device, written where the cursor was. */
async function onMarkdownImage(e: Event) {
  const files = [
    ...(e.target as HTMLInputElement).files ?? [],
  ];
  (e.target as HTMLInputElement).value = "";
  if (!files.length)
    return;
  addingImage.value = true;
  markdownMessage.value = "";
  try {
    const refs: string[] = [];
    for (const file of files)
      refs.push(`![${file.name.replace(/\.\w+$/, "").replace(/[[\]]/g, "")}](media:${await importImage(file, file.name)})`);
    insertMarkdown(refs.join("\n\n"));
  }
  catch (err) {
    markdownMessage.value = `No se pudo leer la imagen: ${err instanceof Error
      ? err.message
      : String(err)}`;
  }
  finally {
    addingImage.value = false;
  }
}
const MARKDOWN_HELP: [string, string][] = [
  ["---", "en una línea sola: diapositiva nueva"],
  ["# Título", "una portada (la primera) o el título de la diapositiva"],
  ["- idea", "una lista; 1. para numerarla"],
  ["**negrita**  *cursiva*", "énfasis"],
  ["> cita\n> — Salmos 91:1", "una cita con su referencia"],
  ["<v-clicks>\n\n- uno\n- dos\n\n</v-clicks>", "cada punto aparece con un clic (una pantalla más); <v-click> para un bloque"],
  ["<!-- nota -->", "al final: nota para quien dirige"],
  ["![](media:…)", "una imagen: con «Agregar imagen», o elegida junto con el .md"],
  ["layout: cover", "entre dos ---, arriba: portada; también quote, center"],
  ["layout: image\nimage: media:…", "la imagen sola, grande; image-left o image-right, al lado del texto"],
  ["layout: two-cols", "dos columnas: ::right:: en una línea sola empieza la segunda"],
  ["```mermaid\nflowchart LR\n  A[Pecado] --> B[Cruz] --> C[Vida]\n```", "un diagrama (Mermaid), con los colores de la pantalla"],
  ["background: #1b1a22", "el fondo de esa diapositiva: un color, una imagen o uno de la galería"],
  ["hide: true", "entre dos ---, arriba: no se proyecta"],
];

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
// background are in «Presentación», folded with a summary.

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

const presentationOpen = ref(false);
const backgroundName = computed(() => {
  const b = background.value;
  if (!b)
    return "Fondo predeterminado";
  if (b.kind === "acapela")
    return "La cruz al amanecer";
  if (b.kind === "gallery")
    return GALLERY.find(g => g.id === b.id)?.label ?? "Galería";
  return b.kind === "color"
    ? "Color"
    : "Imagen propia";
});
// Its own transition, entering it and between its screens; none: the theme's.
const themeTransitions = computed(() => useCultoStore().theme.transitions ?? DEFAULT_TRANSITIONS);
const transition = computed({
  get: () => item.value.transition,
  set: (value: ScreenTransition | undefined) => set({ transition: value } as Partial<CultoItem>),
});
const transitionName = computed(() => {
  const t = transition.value;
  if (!t)
    return "transición predeterminada";
  return t.kind === "cut"
    ? "corte"
    : `${TRANSITION_LABELS[t.kind].toLowerCase()} ${TRANSITION_SPEED_LABELS[t.speed].toLowerCase()}`;
});

/** The background it shows, its own or the theme's, as a small picture. */
const backgroundThumb = useBackgroundThumb(() => background.value ?? culto.theme.background);

const headLook = computed(() => itemLook(item.value));
const headTitle = computed(() => rowTitle(props.entry));

const presentationSummary = computed(() => {
  if (item.value.kind === "slides")
    return transitionName.value;
  const parts = [backgroundName.value];
  if (item.value.kind !== "hymn")
    parts.push(`letra ${scalePercent.value} %`);
  if (item.value.kind === "screen" && (item.value.layout === "title" || item.value.layout === "quote" || item.value.layout === "text"))
    parts.push(alignItems.find(a => a.value === screenAlign.value)!.label.toLowerCase());
  parts.push(transitionName.value);
  return parts.join(" · ");
});

onMounted(() => {
  if (!bible.loaded)
    bible.refresh();
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- What is being edited. -->
    <header v-if="!live" class="editor-head -mx-4 -mt-4 flex items-center gap-3 rounded-t-panel border-b border-muted bg-default px-4 py-3">
      <CultoMomentTile :item="item" />
      <div class="flex min-w-0 flex-1 flex-col">
        <h2 class="truncate font-semibold text-highlighted">
          {{ headTitle }}
        </h2>
        <p class="truncate text-xs text-muted">
          <span class="font-semibold text-(--m-label)" :class="`moment--${headLook.tone}`">{{ headLook.label }}</span>
          <template v-if="entry.status === 'ready'">
            · {{ entry.screens.length }} {{ entry.screens.length === 1 ? 'pantalla' : 'pantallas' }}
          </template>
          <template v-if="item.inserted">
            · insertado en vivo
          </template>
        </p>
      </div>
      <UButton
        v-if="!live"
        color="error"
        variant="ghost"
        icon="i-tabler-trash"
        label="Quitar"
        @click="emit('remove')"
      />
    </header>

    <!-- Hymn -->
    <CultoEditorBlock v-if="item.kind === 'hymn'" icon="i-tabler-music" title="Himno">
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
      <!-- Its number and title: the theme's corner, or one of its own. -->
      <UFormField label="Título del himno" :help="hymnCornerHelp">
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
    </CultoEditorBlock>

    <!-- Reading -->
    <CultoEditorBlock v-else-if="item.kind === 'reading'" icon="i-tabler-book" title="Lectura">
      <div class="flex flex-wrap gap-3">
        <UFormField label="Cita" class="flex-1 min-w-64" help="Escríbela o elige libro, capítulo y versículos.">
          <CultoPassagePicker v-model="reference" :version-id="item.versionId" @done="emit('referenceDone')" />
        </UFormField>
        <UFormField label="Versión" class="w-56">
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
    <CultoEditorBlock v-else-if="item.kind === 'slides'" icon="i-tabler-presentation" title="Diapositivas">
      <UFormField label="Nombre" help="Para reconocerlas en el orden; no se proyecta.">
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
          De PowerPoint, Keynote o Google Slides: expórtalas como PDF. Para quitar una, ocúltala en la lista de pantallas.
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
    <CultoEditorBlock v-else-if="item.kind === 'markdown'" icon="i-tabler-markdown" title="Diapositivas en Markdown">
      <UFormField label="Nombre" help="Para reconocerlas en el orden; no se proyecta.">
        <UInput v-model="title" size="lg" class="w-full">
          <template v-if="title" #trailing>
            <AppClearButton @clear="title = ''" />
          </template>
        </UInput>
      </UFormField>
      <UFormField label="Texto" help="Como en Slidev: cada «---» en una línea sola empieza otra diapositiva.">
        <UTextarea
          ref="markdownArea"
          v-model="markdown"
          :rows="12"
          :maxrows="30"
          autoresize
          class="w-full"
          spellcheck="true"
          :ui="{ base: 'font-mono text-sm leading-relaxed' }"
          data-markdown-text
          @blur="rememberCursor"
          @click="followCursor"
          @keyup="followCursor"
          @focus="followCursor"
        />
      </UFormField>
      <div class="flex flex-wrap gap-2">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-tabler-plus"
          label="Nueva diapositiva"
          @click="addMarkdownSlide"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-tabler-photo-plus"
          label="Agregar imagen"
          :loading="addingImage"
          @click="markdownImageInput?.click()"
        />
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-tabler-file-upload"
          label="Abrir .md o .zip"
          @click="markdownInput?.click()"
        />
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-tabler-download"
          label="Descargar"
          @click="downloadMarkdown"
        />
        <input
          ref="markdownFile"
          type="file"
          accept=".md,.markdown,text/markdown,text/plain,.zip,application/zip,image/*"
          multiple
          class="hidden"
          @change="onMarkdownFile"
        >
        <input
          ref="markdownImage"
          type="file"
          accept="image/*"
          multiple
          class="hidden"
          data-markdown-image
          @change="onMarkdownImage"
        >
      </div>
      <p v-if="markdownMessage" class="text-xs text-warning">
        {{ markdownMessage }}
      </p>
      <CultoMarkdownSlide v-model="markdown" :index="markdownSlide" :inherited="background" />
      <details class="rounded-item bg-elevated/60 px-3 py-2 text-sm">
        <summary class="cursor-pointer font-medium">
          Cómo se escribe
        </summary>
        <dl class="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <template v-for="[code, what] in MARKDOWN_HELP" :key="code">
            <dt><code class="whitespace-pre font-mono text-xs">{{ code }}</code></dt>
            <dd class="text-muted">
              {{ what }}
            </dd>
          </template>
        </dl>
      </details>
    </CultoEditorBlock>

    <!-- Screen -->
    <template v-else>
      <CultoEditorBlock icon="i-tabler-category" title="Qué es">
        <UFormField label="Momento" help="Su icono y su color en el orden del culto.">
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
          El logo y el nombre son los del tema de la iglesia (en el menú ⋯ del culto).
        </p>
      </CultoEditorBlock>
      <!-- What it says: each text with its own style right under it. -->
      <CultoEditorBlock icon="i-tabler-forms" title="Contenido">
        <template v-for="f in textFields" :key="f.field">
          <UFormField
            v-if="f.field !== 'body' || item.layout === 'text'"
            :label="f.label"
            :help="f.help"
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

    <!-- How it looks: folded, with a summary and the background's picture. -->
    <UCollapsible v-model:open="presentationOpen" class="editor-block flex flex-col rounded-item bg-elevated/50 ring-1 ring-default">
      <UButton
        color="neutral"
        variant="ghost"
        class="w-full gap-3 rounded-item p-4 text-start"
        :trailing-icon="presentationOpen ? 'i-tabler-chevron-up' : 'i-tabler-chevron-down'"
        :ui="{ trailingIcon: 'ms-auto' }"
      >
        <span class="flex min-w-0 flex-1 flex-col items-start gap-1">
          <span class="flex items-center gap-2 text-sm font-bold text-highlighted">
            <UIcon name="i-tabler-palette" class="size-4.5 text-primary" />
            Presentación
          </span>
          <span class="text-sm font-normal text-muted text-pretty">{{ presentationSummary }}</span>
        </span>
        <span
          v-if="item.kind !== 'slides'"
          class="h-10 aspect-video shrink-0 rounded-tile ring-1 ring-default bg-muted"
          :style="backgroundThumb"
          aria-hidden="true"
        />
      </UButton>
      <template #content>
        <div class="flex flex-col gap-5 px-4 pt-1 pb-4">
          <UFormField
            v-if="item.kind === 'screen' && (item.layout === 'title' || item.layout === 'quote' || item.layout === 'text')"
            label="Alineación de toda la pantalla"
            help="Cada texto puede tener la suya con «Aa»."
          >
            <UFieldGroup role="radiogroup" aria-label="Alineación de toda la pantalla">
              <UButton
                v-for="a in alignItems"
                :key="a.value"
                color="neutral"
                :variant="screenAlign === a.value ? 'solid' : 'outline'"
                size="lg"
                :icon="a.icon"
                :label="a.label"
                role="radio"
                :aria-checked="screenAlign === a.value"
                @click="set({ align: a.value })"
              />
            </UFieldGroup>
          </UFormField>
          <UFormField v-if="item.kind !== 'hymn'" :label="`Tamaño de letra · ${scalePercent} %`">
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
              :moment="backgroundMoment?.moment"
              :moment-label="backgroundMoment?.label"
            />
          </UFormField>
          <UFormField label="Transición" help="Al entrar a este elemento y entre sus pantallas.">
            <CultoTransitionPicker
              v-model="transition"
              inherit
              :inherited="themeTransitions.element"
              label="Transición de este elemento"
            />
          </UFormField>
        </div>
      </template>
    </UCollapsible>

    <!-- Where it is in the order and the notes: nothing projected. -->
    <CultoEditorBlock icon="i-tabler-list-details" title="En el orden">
      <!-- The section it belongs to (the Lord's supper, the offering…). -->
      <UFormField
        v-if="!live && (sectionItems.length > 1 || canGroup)"
        label="Sección"
        help="Una sección junta pantallas, citas e himnos de un momento del culto, y se mueven juntos."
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

      <UFormField label="Notas para quien dirige" help="No se proyectan; se ven en la consola.">
        <UTextarea
          v-model="notes"
          :rows="2"
          autoresize
          class="w-full"
          :ui="{ base: 'pe-9', trailing: 'items-start pt-1' }"
        >
          <template v-if="notes" #trailing>
            <AppClearButton label="Borrar las notas" @clear="notes = ''" />
          </template>
        </UTextarea>
      </UFormField>
    </CultoEditorBlock>
  </div>
</template>
