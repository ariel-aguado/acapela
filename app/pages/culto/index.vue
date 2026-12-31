<script lang="ts" setup>
import type { DateValue, Time } from "@internationalized/date";

import { getLocalTimeZone, parseDate, parseTime, today } from "@internationalized/date";
import { createReusableTemplate } from "@vueuse/core";
import { VueDraggable } from "vue-draggable-plus";

import type { ItemScreens } from "~/composables/use-culto-screens";
import type { CultoTemplate, TemplateColors } from "~/utils/culto/templates";
import type { Background, Culto, CultoItem, CultoSection, MessageKind, NoticeKind, ScreenItem, ScreenMessage, SectionMoment, TextField } from "~~/lib/culto";

import { cultoWhen, formatCultoDate, partOfDay, SCREEN_TEMPLATES } from "~/stores/culto";
import { sceneFor } from "~/utils/culto/backgrounds";
import { importSlides, talksFromFiles, titleFromFiles } from "~/utils/culto/import-slides";
import { deckTitle, parseDeck } from "~/utils/culto/markdown";
import { MESSAGE_ICONS, MESSAGE_KINDS, MESSAGE_TINTS, messagesInOrder, messageWhen } from "~/utils/culto/message-look";
import { itemLook, MOMENT_TINTS, PRESENTATION_HINT, SLIDE_HINT, spokenLabel } from "~/utils/culto/moment";
import { NOTICE_TEMPLATES, noticeTemplate } from "~/utils/culto/notices";
import { pendingOf } from "~/utils/culto/pending";
import { blocksOf } from "~/utils/culto/sections";
import { EDITOR_KEYS, kbdsOf, kbdText, SLIDES_FIND } from "~/utils/culto/shortcuts";
import { ORDER_DRAG, quietHold } from "~/utils/culto/touch-drag";
import { canShareFiles, downloadFile, exportCulto, importCulto, shareFile } from "~/utils/culto/transfer";
import { MESSAGE_KIND_LABELS, MESSAGE_TEMPLATES, SCREEN_MOMENT_LABELS } from "~~/lib/culto";

// Preparing a service: its order (hymns, readings, screens), each element's
// fields and a preview of the screens it becomes. Works the same on a phone
// and on a computer; "Iniciar culto" opens the live console.
useHead({ title: "Culto" });

const culto = useCultoStore();
const songStore = useSongStore();
const songbook = useSongbookStore();
const bible = useBibleStore();
const { current, sorted } = storeToRefs(culto);
/** The bar to add: under the slide, or alone in an empty service. */
const [DefineAddBar, AddBar] = createReusableTemplate();
const { show: toast } = useUndoToast();
const route = useRoute();
const router = useRouter();

const items = computed<CultoItem[]>(() => current.value?.items ?? []);
const { entries, flat } = useCultoScreens(items, {
  sections: () => current.value?.sections,
});

const selectedId = ref<string | null>(null);
const selected = computed(() => entries.value.find(e => e.item.id === selectedId.value) ?? null);
/** The element before the chosen one, for ← on its first screen. */
const prevEntry = computed(() => {
  const at = entries.value.findIndex(e => e.item.id === selectedId.value);
  return at > 0
    ? entries.value[at - 1] ?? null
    : null;
});
/** The element after the chosen one, for the stage's «Siguiente». */
const nextEntry = computed(() => {
  const at = entries.value.findIndex(e => e.item.id === selectedId.value);
  return at >= 0
    ? entries.value[at + 1] ?? null
    : null;
});

// On a computer the three parts are side by side (order, preview,
// settings); on a phone or a tablet held upright only the strip and the order
// are on the page, and the chosen element opens on a view of its own.
const isLarge = useMediaQuery("(min-width: 1024px)");
// «Apariencia», the panel of the layout (layouts/default.vue).
const fontSidebarOpen = useState<boolean>("app-font-sidebar", () => false);

// On a computer something is always chosen (its settings are beside the
// order); on a phone nothing is until it is touched: then a bar comes up
// with it, instead of the app's menu.
watch([items, isLarge], ([list, large]) => {
  const gone = selectedId.value && !list.some(i => i.id === selectedId.value);
  if (gone || (large && !selectedId.value)) {
    selectedId.value = large
      ? list[0]?.id ?? null
      : null;
  }
}, { immediate: true });
/**
 * Choosing an element, from the order or the strip, keeps the page where it
 * is: on the phone (one under the other) the person may first want to see or
 * change something there; its settings and its preview are further down, and
 * «Ajustes · Vista previa» takes there.
 */

// On a computer, the chosen element stays in sight in the order: going to
// the next one from the screens («Siguiente») scrolls the list only when
// the element was out of view.

// On a computer the three parts (order, preview, settings) are split by two
// lines dragged to give each the room it needs, and the order shrinks to its
// handles and tiles; kept on this device. As in the editors people know
// (slides on the left, the slide in the middle, its inspector on the right),
// the preview is the work itself: it takes the middle and the room a wide
// screen has; the settings are a column on the right.
const ORDER_WIDTH = 312;
const SETTINGS_WIDTH = 352;
const SETTINGS_MIN = 300;
const PREVIEW_MIN = 360;
const GUTTER = 20;
const editorLayout = useLocalStorage("culto-editor-layout", {
  orderWidth: ORDER_WIDTH,
  settingsWidth: SETTINGS_WIDTH,
}, { mergeDefaults: true });
const editorGrid = useTemplateRef<HTMLElement>("editorGrid");
const selectedGrid = useTemplateRef<HTMLElement>("selectedGrid");
const { width: editorWidth } = useElementSize(editorGrid);
const { width: selectedWidth } = useElementSize(selectedGrid);
const orderMax = computed(() => Math.max(260, editorWidth.value - GUTTER - (SETTINGS_MIN + GUTTER + PREVIEW_MIN)));
const settingsMax = computed(() => Math.max(SETTINGS_MIN, (selectedWidth.value || editorWidth.value - editorLayout.value.orderWidth - GUTTER) - GUTTER - PREVIEW_MIN));
const clampWidth = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const editorColumns = computed(() => !isLarge.value
  ? undefined
  : { gridTemplateColumns: `${clampWidth(editorLayout.value.orderWidth, 260, orderMax.value)}px auto minmax(0,1fr)`, columnGap: 0 });
const selectedColumns = computed(() => isLarge.value
  ? { gridTemplateColumns: `minmax(0,1fr) auto ${clampWidth(editorLayout.value.settingsWidth, SETTINGS_MIN, settingsMax.value)}px`, columnGap: 0 }
  : undefined);

// On a phone, the chosen element's settings and its slides, in two tabs.
type SelectedPart = "screens" | "settings";
const selectedParts: { id: SelectedPart; label: string; icon: string }[] = [
  { id: "settings", label: "Ajustes", icon: "i-tabler-adjustments" },
  { id: "screens", label: "Vista previa", icon: "i-tabler-device-desktop" },
];

watch(selectedId, async (id) => {
  if (!isLarge.value || !id)
    return;
  await nextTick();
  document.querySelector(`.c-order [data-item-id="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
});

const totalScreens = computed(() => entries.value.reduce((n, e) => n + e.screens.length, 0));

// ------------------------------------------------------------ the service

// The services by day, and on a day by time, the time first (NN/g: the
// first words tell them apart): "19:00 · noche — Culto de oración".
const cultoItems = computed(() => {
  const days = new Map<string, typeof sorted.value>();
  for (const c of sorted.value) {
    days.set(c.date, [
      ...(days.get(c.date) ?? []),
      c,
    ]);
  }
  return [
    ...days.entries(),
  ].map(([date, list]) => [
    {
      type: "label" as const,
      label: formatCultoDate(date),
    },
    ...list.map(c => ({
      label: c.time
        ? `${c.time} · ${partOfDay(c.time)} — ${c.title}`
        : c.title,
      value: c.id,
    })),
  ]);
});

/** All the services, to find, filter, group and sort them. */
const showList = ref(false);
/**
 * The list of services, by day and time, to switch to another one; the
 * whole list, to find, filter and sort them, at its foot.
 */
const switchItems = computed(() => [
  ...cultoItems.value.map(group => group.map(entry => "value" in entry
    ? {
        label: entry.label,
        icon: entry.value === current.value?.id
          ? "i-tabler-check"
          : undefined,
        onSelect: () => culto.select(entry.value),
      }
    : entry)),
  [
    {
      label: "Ver y organizar todos…",
      icon: "i-tabler-layout-list",
      onSelect: () => (showList.value = true),
    },
  ],
]);

/** "Dom 29 nov · 19:00 · noche": when it is, short, for its button. */
function whenShort(c: { date: string; time?: string }) {
  const [y, m, d] = c.date.split("-").map(Number);
  const day = y && m && d
    ? new Date(y, m - 1, d).toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" }).replace(/[.,]/g, "")
    : c.date;
  const part = partOfDay(c.time);
  const text = part
    ? `${day} · ${c.time} · ${part}`
    : day;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// The time: optional, with Nuxt UI's time field; the part of the day
// (mañana, tarde, noche) follows from it.
const timeModel = computed({
  get: () => {
    try {
      return current.value?.time
        ? parseTime(current.value.time)
        : undefined;
    }
    catch {
      return undefined;
    }
  },
  set: (value: Time | undefined | null) => culto.patch({
    time: value
      ? `${String(value.hour).padStart(2, "0")}:${String(value.minute).padStart(2, "0")}`
      : undefined,
  }),
});

const titleModel = computed({
  get: () => current.value?.title ?? "",
  set: (title: string) => culto.patch({ title }),
});
const titleInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>("titleInput");
function editTitle() {
  titleInput.value?.inputRef?.focus();
  titleInput.value?.inputRef?.select();
}
// The date, with Nuxt UI's calendar (a button with the date that opens it).
const dateOpen = ref(false);
const calendarDate = computed({
  get: () => {
    try {
      return current.value?.date
        ? parseDate(current.value.date)
        : today(getLocalTimeZone());
    }
    catch {
      return today(getLocalTimeZone());
    }
  },
  set: (value: DateValue | undefined) => {
    if (value) {
      culto.patch({
        date: value.toString(),
      });
    }
  },
});

function removeCulto() {
  const target = current.value;
  if (!target)
    return;
  // A plain deep copy for «Deshacer»: structuredClone fails on reactive data.
  const copy = JSON.parse(JSON.stringify(target)) as typeof target;
  culto.remove(target.id);
  // The last one gone: an empty one to keep working on.
  const fresh = culto.sorted.length
    ? null
    : culto.create();
  toast(`Se borró «${copy.title} · ${cultoWhen(copy)}».`, {
    label: "Deshacer",
    run: () => {
      if (fresh)
        culto.remove(fresh.id);
      culto.cultos = [...culto.cultos, copy];
      culto.select(copy.id);
    },
  }, 8000);
}

/**
 * The only service and as a new one starts (its usual name, no time, only
 * the sample welcome): deleting it would leave the same, so it can't be.
 */
const isBlank = computed(() => {
  const c = current.value;
  const only = c?.items.length === 1
    ? c.items[0]
    : null;
  const welcome = SCREEN_TEMPLATES[0]!.item;
  // The sample welcome comes in its section.
  const sections = c?.sections ?? [];
  const onlyWelcome = !sections.length || (sections.length === 1 && sections[0]!.moment === "welcome" && only?.sectionId === sections[0]!.id);
  return !!c && sorted.value.length === 1 && c.title === "Culto del domingo" && !c.time && onlyWelcome
    && only?.kind === "screen" && only.title === welcome.title && only.eyebrow === welcome.eyebrow && !only.body && !only.notes
    && (!only.background || JSON.stringify(only.background) === JSON.stringify(sceneFor(welcome)));
});

const showTheme = ref(false);
const showShare = ref(false);

// SúperBiblia's lectern, paired before the service (see use-atril.ts): whoever
// preaches can tie their screens to the sermon's slides ahead of time; the
// slides only change once the service is live (the same key carries on).
const programShare = useProgramShare();
const atrilRoom = ref<string | null>(null);
const atril = useAtril({
  culto: () => current.value ?? null,
  enabled: () => true,
  entries,
  flat,
  roomCode: atrilRoom,
  ensureRoom: async () => {
    const c = current.value;
    if (!c)
      return;
    atrilRoom.value = programShare.roomFor(c.id).code;
    try {
      const { encoded } = await programShare.build(c);
      const { room } = await programShare.publish(c.id, encoded, c.updatedAt);
      atrilRoom.value = room.code;
    }
    catch {}
  },
  show: () => {},
});
watch(() => current.value?.id, (id) => {
  atrilRoom.value = id && programShare.hasRoom(id)
    ? programShare.roomFor(id).code
    : null;
  atril.resume();
}, { immediate: true });
/** The messages over the screen, each under the element that brings it. */
const orderMessages = computed(() => messagesInOrder(current.value?.messages ?? [], items.value.map(x => x.id)));

// ------------------------------------------------------------ another device
// A file with the service, its theme and images (utils/culto/transfer.ts).

const importInput = useTemplateRef<HTMLInputElement>("importFile");

// Two actions that say what they do (NN/g): «Descargar archivo» everywhere,
// «Enviar…» only where the browser can hand a file to the share sheet.
const canSend = ref(false);
onMounted(() => {
  canSend.value = canShareFiles();
});

// The first time here, how to prepare a service (see utils/guide-tours.ts).
onMounted(() => useGuide().autoStart("culto"));

async function currentFile() {
  return current.value
    ? exportCulto(toRaw(current.value), toRaw(culto.theme))
    : null;
}

async function downloadCurrent() {
  const file = await currentFile();
  if (!file)
    return;
  downloadFile(file);
  toast(`Se descargó «${file.name}». Para enviarlo, adjúntalo a un correo o un chat; para cargarlo, en cualquier dispositivo: Culto › Opciones › Abrir archivo, o arrástralo a la página.`, undefined, 10000);
}

async function sendCurrent() {
  const file = await currentFile();
  if (file)
    await shareFile(file);
}

async function onImportFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (file)
    await openFile(file);
}

// A service file dropped anywhere on the page opens too.
const dropping = ref(false);
function hasFiles(e: DragEvent) {
  return [
    ...(e.dataTransfer?.types ?? []),
  ].includes("Files");
}
/** Only pictures: they go to a background picker, not to «open a service». */
function onlyImages(e: DragEvent) {
  const items = [
    ...(e.dataTransfer?.items ?? []),
  ].filter(i => i.kind === "file");
  return items.length > 0 && items.every(i => i.type.startsWith("image/"));
}
function onDragOver(e: DragEvent) {
  if (!hasFiles(e))
    return;
  // Dropped outside a picker, a picture would make the browser open it.
  e.preventDefault();
  if (!onlyImages(e))
    dropping.value = true;
}
function onDragLeave(e: DragEvent) {
  if (e.relatedTarget === null || !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node))
    dropping.value = false;
}
async function onDrop(e: DragEvent) {
  dropping.value = false;
  const file = e.dataTransfer?.files?.[0];
  if (!file)
    return;
  e.preventDefault();
  if (file.type.startsWith("image/"))
    return;
  await openFile(file);
}

/** Opens a service file: it is added, chosen and ready to project. */
async function openFile(file: File) {
  try {
    const { culto: received, theme } = await importCulto(file);
    culto.cultos = [...culto.cultos, received];
    culto.select(received.id);
    // The sender's theme, only if this device has none of its own yet.
    const own = culto.theme;
    if (theme && !own.churchName && !own.logoId && own.background.kind === "acapela")
      culto.setTheme(theme);
    toast(`Se abrió «${received.title}». Listo para proyectar.`, {
      label: "Iniciar culto",
      run: () => navigateTo("/culto/vivo"),
    }, 9000);
  }
  catch (err) {
    toast(err instanceof Error
      ? err.message
      : String(err), undefined, 8000);
  }
}

/**
 * A new service, empty or a copy, is opened; the one being edited stays in
 * the list, and the notice says so and leads back to it.
 */
function announceLeave(made: Culto, previous: Culto | null, how: "new" | "copy") {
  if (!previous)
    return;
  const name = `«${previous.title} · ${cultoWhen(previous)}»`;
  toast(how === "new"
    ? `Se creó un culto nuevo. ${name} sigue guardado en la lista.`
    : `Se duplicó para ${formatCultoDate(made.date)}. ${name} sigue guardado en la lista.`, {
    label: "Volver al anterior",
    run: () => culto.select(previous.id),
  }, 9000);
}
// «Nuevo culto»: in blank, repeating the last one or from a template
// (CultoNewDialog), the gallery first.
const showNew = ref(false);
const showSaveTemplate = ref(false);
/** The latest service, to repeat it: the newest by its day. */
const showGrid = ref(false);
/** «Ver todas» grows out of the order's panel and goes back to it, as live. */
const { MORPHS, morphDialog } = useMorphDialog();
function setGrid(open: boolean) {
  morphDialog(open, {
    name: "culto-slides",
    state: showGrid,
    inside: "[data-slides-grid]",
    to: "[data-guia=culto-orden]",
  });
}
/** A text touched on the preview: the editor goes to it (item-editor.vue). */
const editOnScreen = useState<{ field: TextField; at: number } | null>("culto-edit-on-screen", () => null);
const lastCulto = computed(() => culto.sorted[0] ?? null);
function createNew() {
  showNew.value = true;
}
function createBlank() {
  const previous = current.value;
  announceLeave(culto.create(), previous, "new");
}
function createFromTemplate(template: CultoTemplate, colors: TemplateColors) {
  const previous = current.value;
  const made = culto.create({
    template,
    colors,
    songbookId: songbook.currentId,
    versionId: bible.currentId,
  });
  // On a computer, the first thing left to fill in is chosen: the way in.
  const first = made.items.find(i => pendingOf(i));
  if (first && isLarge.value)
    choosePending(first.id);
  announceLeave(made, previous, "new");
}

// Duplicating: from the menu (this one) or from the list (any one); the
// day, time and name are chosen first. Cancelled from the list, back to it.
const showDuplicate = ref(false);
const duplicateSource = ref<Culto | null>(null);
const duplicateFromList = ref(false);
function startDuplicate(id?: string) {
  const source = id
    ? culto.cultos.find(c => c.id === id)
    : current.value;
  if (!source)
    return;
  duplicateSource.value = source;
  duplicateFromList.value = !!id && showList.value;
  showList.value = false;
  showDuplicate.value = true;
}
const duplicated = ref(false);
const previousOpen = ref<Culto | null>(null);
function onDuplicated(copy: Culto, source: Culto) {
  duplicated.value = true;
  // From the list it was not the one open: lead back to what was.
  announceLeave(copy, duplicateFromList.value ? previousOpen.value : source, "copy");
}
watch(showDuplicate, (value, was) => {
  if (value) {
    duplicated.value = false;
    previousOpen.value = current.value;
  }
  else if (was && !duplicated.value && duplicateFromList.value) {
    showList.value = true;
  }
});

const showHelp = ref(false);
/** «Opciones» open: its entries' keys choose them. */
const optionsOpen = ref(false);
/** Not a computer: its shortcuts are not offered (as .kbd-hint does). */
const touch = useMediaQuery("(hover: none) and (pointer: coarse), not all and (min-width: 64rem)");

const cultoMenu = computed(() => [
  [
    {
      label: "Tema de la iglesia…",
      kbds: kbdsOf(EDITOR_KEYS.church),
      icon: "i-tabler-palette",
      onSelect: () => (showTheme.value = true),
    },
    {
      label: "Compartir con la congregación…",
      kbds: kbdsOf(EDITOR_KEYS.share),
      icon: "i-tabler-users",
      onSelect: () => (showShare.value = true),
    },
    {
      label: "Conectar con SúperBiblia…",
      kbds: kbdsOf(EDITOR_KEYS.atril),
      icon: "i-tabler-presentation",
      onSelect: () => atril.openAtril(),
    },
    {
      label: "Apariencia: letra y tema…",
      kbds: kbdsOf(EDITOR_KEYS.look),
      icon: "i-tabler-letter-case",
      onSelect: () => (fontSidebarOpen.value = !fontSidebarOpen.value),
    },
  ],
  [
    {
      label: "Nuevo culto",
      kbds: kbdsOf(EDITOR_KEYS.create),
      icon: "i-tabler-plus",
      onSelect: createNew,
    },
    {
      label: "Duplicar…",
      kbds: kbdsOf(EDITOR_KEYS.duplicate),
      icon: "i-tabler-copy",
      onSelect: () => startDuplicate(),
    },
    {
      label: "Guardar como plantilla…",
      kbds: kbdsOf(EDITOR_KEYS.template),
      icon: "i-tabler-template",
      onSelect: () => (showSaveTemplate.value = true),
    },
    {
      label: "Todos los cultos…",
      kbds: kbdsOf(EDITOR_KEYS.list),
      icon: "i-tabler-layout-list",
      onSelect: () => (showList.value = true),
    },
  ],
  [
    // As a file, to take it to another device or share it: save, send,
    // open (or drop it on the page).
    { label: "Archivo", type: "label" as const },
    {
      label: "Descargar archivo",
      kbds: kbdsOf(EDITOR_KEYS.download),
      icon: "i-tabler-download",
      onSelect: downloadCurrent,
    },
    ...(canSend.value
      ? [
          {
            label: "Enviar…",
            kbds: kbdsOf(EDITOR_KEYS.send),
            icon: "i-tabler-send",
            onSelect: sendCurrent,
          },
        ]
      : []),
    {
      label: "Abrir archivo…",
      kbds: kbdsOf(EDITOR_KEYS.open),
      icon: "i-tabler-file-import",
      onSelect: () => importInput.value?.click(),
    },
  ],
  ...(touch.value
    ? []
    : [
        [
          {
            label: "Atajos de teclado",
            icon: "i-tabler-keyboard",
            kbds: kbdsOf(EDITOR_KEYS.help),
            onSelect: () => (showHelp.value = true),
          },
        ],
      ]),
  [
    {
      label: "Borrar este culto",
      kbds: kbdsOf(EDITOR_KEYS.remove),
      icon: "i-tabler-trash",
      color: "error" as const,
      // Nothing to delete: the only one, as a new one starts.
      disabled: isBlank.value,
      onSelect: removeCulto,
    },
  ],
]);

// ------------------------------------------------------------ adding
// One place for it: the bar under the slide (on a phone, «Añadir» at the
// bottom), always last in the service, whatever is chosen: in the last section
// if the service ends in one, and a moment opens its own. To put something in between, the «+» between two rows; inside a section it stays in it. What is added is chosen, announced with «Deshacer», and lit for a
// moment.

/** Where something new goes: last (none), right after an element, or last in a section. */
type Target = { after: string; loose?: boolean } | { section: string } | null;

const { sections } = storeToRefs(culto);
const selectedSectionId = ref<string | null>(null);
const selectedSection = computed(() => sections.value.find(s => s.id === selectedSectionId.value) ?? null);
/** A message is not in the order: it is hung on what is chosen. */
const messageTarget = computed<Target>(() => selectedId.value && !selectedSectionId.value
  ? { after: selectedId.value }
  : null);
const pickHymn = ref(false);
/** Where the hymn being picked, or the slides being read, will go. */
const pendingTarget = ref<Target>(null);
/** The hymn being picked starts a «Himnos» section. */
const pendingHymnSection = ref(false);
const announcement = ref("");
const flashId = ref<string | null>(null);

function place(item: CultoItem, target: Target) {
  const placed = target && "section" in target
    ? culto.addToSection(target.section, item)
    : target && "after" in target
      ? culto.insertAfter(target.after, item, target.loose)
      : culto.addItem({ ...item, sectionId: items.value.at(-1)?.sectionId });
  done(placed.id, target);
}

/** After adding: chosen, lit for a moment, announced, with «Deshacer». */
function done(id: string, target: Target) {
  selectedSectionId.value = null;
  selectedId.value = id;
  flashId.value = id;
  setTimeout(() => {
    if (flashId.value === id)
      flashId.value = null;
  }, 1600);
  nextTick(() => {
    const index = entries.value.findIndex(e => e.item.id === id);
    const entry = entries.value[index];
    const after = target && "after" in target
      ? entries.value.find(e => e.item.id === target.after)
      : null;
    const what = entry
      ? itemLook(entry.item).label
      : "Elemento";
    // At the end, in a section that was there: which one.
    const section = !target && entries.value[index - 1]?.item.sectionId === entry?.item.sectionId
      ? sections.value.find(s => s.id === entry?.item.sectionId)
      : null;
    announcement.value = `Se insertó ${what}${after
      ? ` después de «${spokenLabel(after)}»`
      : section
        ? ` en la sección «${section.title}»`
        : ""}. Posición ${index + 1} de ${entries.value.length}.`;
    toast(announcement.value, {
      label: "Deshacer",
      run: () => culto.removeItem(id),
    });
    document.querySelector(`[data-item-id="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
}

function addHymn(songId: number) {
  const target = pendingTarget.value;
  pendingTarget.value = null;
  const hymn = culto.newHymn(songbook.currentId, songId);
  if (pendingHymnSection.value) {
    pendingHymnSection.value = false;
    placeInSection(hymn, "hymns", "Himnos", target);
    return;
  }
  place(hymn, target);
}

// Slides from a PDF or images: chosen first, then imported as a new element.
const slidesInput = useTemplateRef<HTMLInputElement>("slidesFile");
const importing = ref<string | null>(null);
async function onSlidesFiles(e: Event) {
  const target = pendingTarget.value;
  pendingTarget.value = null;
  const chosen = [
    ...(e.target as HTMLInputElement).files ?? [],
  ];
  (e.target as HTMLInputElement).value = "";
  if (!chosen.length)
    return;
  importing.value = `Preparando ${chosen[0]!.name}…`;
  try {
    // A Markdown talk (a .md, or a .zip with it) is an element of its own,
    // with the pictures chosen with it; the pictures it does not name stay
    // out, a PDF still becomes slides.
    const { talks, rest } = await talksFromFiles(chosen);
    for (const talk of talks) {
      const title = deckTitle(talk.markdown) || titleFromFiles([
        new File([], talk.name),
      ]);
      const sermon = parseDeck(talk.markdown).head.sermon;
      if (typeof sermon === "string" && sermon)
        placeSermonTalk(title, talk.markdown, sermon, target);
      else
        place(culto.newMarkdown(title, talk.markdown), target);
      if (talk.missing.length) {
        toast(`Faltan ${talk.missing.length === 1
          ? "una imagen"
          : `${talk.missing.length} imágenes`} de «${talk.name}»: ${talk.missing.slice(0, 3).join(", ")}${talk.missing.length > 3
          ? "…"
          : ""}. Elígelas junto con el archivo, o súbelo en un .zip con ellas.`, undefined, 10000);
      }
    }
    const files = talks.length
      ? rest.filter(f => !f.type.startsWith("image/"))
      : rest;
    if (!files.length)
      return;
    const ids = await importSlides(files, (p) => {
      importing.value = `Preparando ${p.name}: ${p.done} de ${p.total}…`;
    });
    if (ids.length)
      place(culto.newSlides(titleFromFiles(files), ids), target);
  }
  catch (err) {
    toast(`No se pudo leer el archivo: ${err instanceof Error
      ? err.message
      : String(err)}`, undefined, 8000);
  }
  finally {
    importing.value = null;
  }
}

/**
 * An element as the first of a new section. From inside a section (the «+»
 * under what was just added), right after it, since they do not nest; in one
 * of its same moment, it is one more of it.
 */
function placeInSection(item: CultoItem, moment: SectionMoment, title: string, target: Target) {
  const after = target && "after" in target
    ? items.value.find(i => i.id === target.after)
    : null;
  const insideId = target && "section" in target
    ? target.section
    : target && !target.loose
      ? after?.sectionId
      : undefined;
  const inside = sections.value.find(s => s.id === insideId);
  if (inside?.moment === moment) {
    place(item, target);
    return;
  }
  const last = inside
    ? items.value.findLast(i => i.sectionId === inside.id)
    : after;
  const index = last
    ? items.value.findIndex(i => i.id === last.id) + 1
    : undefined;
  culto.createSection(moment, title, [item], index);
  done(item.id, last
    ? { after: last.id, loose: true }
    : null);
}

/**
 * Slides written in SúperBiblia for a sermon (`sermon:` in their
 * headmatter): they go to the «Sermón» section, made if there is none, since
 * that is what the lectern passes. The same sermon's slides, already here,
 * are replaced in their place (with «Deshacer»), so a new version is never
 * left beside the old one.
 */
function placeSermonTalk(title: string, markdown: string, sermon: string, target: Target) {
  const same = items.value.find(i => i.kind === "markdown" && parseDeck(i.markdown).head.sermon === sermon);
  if (same?.kind === "markdown") {
    const before = { title: same.title, markdown: same.markdown };
    culto.updateItem(same.id, { title, markdown } as Partial<CultoItem>);
    selectedSectionId.value = null;
    selectedId.value = same.id;
    toast(`Se reemplazaron las diapositivas de «${title}» con las que llegaron.`, {
      label: "Deshacer",
      run: () => culto.updateItem(same.id, before as Partial<CultoItem>),
    }, 10000);
    return;
  }
  const item = culto.newMarkdown(title, markdown);
  const section = (culto.current?.sections ?? []).find(s => s.moment === "sermon");
  if (section)
    place(item, { section: section.id });
  else
    placeInSection(item, "sermon", SCREEN_MOMENT_LABELS.sermon, target);
}

/** A central moment's template: a section with its title screen. */
function placeSection(title: string, template: Omit<ScreenItem, "id">, target: Target) {
  placeInSection(culto.newScreen(template), template.moment ?? "other", title, target);
}

/**
 * An announcement from a template: in the «Anuncios» section it is added to,
 * or in a new one there.
 */
function placeNotice(kind: NoticeKind, target: Target) {
  const item = culto.newScreen(noticeTemplate(kind));
  // At the end, with the announcements the service ends in.
  const last = sections.value.find(s => s.id === items.value.at(-1)?.sectionId);
  if (!target && last?.moment === "notices") {
    place(item, null);
    return;
  }
  placeInSection(item, "notices", "Anuncios", target);
}

const NOTICE_TINTS: Record<string, string> = { event: "rose", prayer: "sky", birthdays: "pink" };
function noticeItems(target: Target) {
  return NOTICE_TEMPLATES.map(t => ({
    label: t.label,
    icon: t.icon,
    tint: NOTICE_TINTS[t.kind] ?? "pink",
    description: t.description,
    onSelect: () => placeNotice(t.kind, target),
  }));
}

/** «Himnos»: the hymn is picked first, and comes in a section of its own. */
function pickHymnSectionFor(target: Target) {
  pickHymnFor(target);
  pendingHymnSection.value = true;
}

function pickHymnFor(target: Target) {
  // A hymn on its own, unless «Himnos» asks for its section right after.
  pendingHymnSection.value = false;
  pendingTarget.value = target;
  pickHymn.value = true;
}

function pickSlidesFor(target: Target) {
  pendingTarget.value = target;
  slidesInput.value?.click();
}

/** Slides written here, in Markdown: from a template (the wizard), or blank. */
const showSlideWizard = ref(false);
/** The template the wizard opens in (one chosen in the grid); none: its gallery. */
const slideWizardStart = ref("");
const slideWizardTarget = ref<Target>(null);
function writeSlidesFor(target: Target, start = "") {
  slideWizardStart.value = start;
  slideWizardTarget.value = target;
  showSlideWizard.value = true;
}
function onSlideWizard(result: { markdown: string; background?: Background; title: string }) {
  const target = slideWizardTarget.value;
  slideWizardTarget.value = null;
  place(culto.newMarkdown(result.title, result.markdown, result.background
    ? { background: result.background }
    : {}), target);
}

// «Presentación»: the templates themselves (each one opens the wizard in
// it), and the other ways: blank, or from a file.
const { all: slideTemplates } = useSlideTemplates();
const SLIDE_KIND_TINTS: Record<string, string> = {
  sermon: "blue",
  study: "amber",
  kids: "lime",
  prayer: "violet",
  notices: "pink",
  celebration: "wine",
};
/** The ones a church uses the most, in the grid; the rest, in «Ver todas». */
const FEATURED_SLIDES = [
  "predicacion",
  "serie",
  "evangelio",
  "estudio",
  "ninos",
  "oracion",
  "anuncios",
  "cena",
  "testimonio",
];
const slidesMenu = computed(() => [
  [
    { label: "Plantillas", type: "label" as const },
    ...slideTemplates.value.filter(t => t.own || FEATURED_SLIDES.includes(t.id)).map(t => ({
      label: t.label,
      icon: t.icon,
      tint: t.own
        ? "gray"
        : SLIDE_KIND_TINTS[t.kind] ?? "indigo",
      description: t.description,
      onSelect: () => writeSlidesFor(null, t.id),
    })),
    {
      label: "Ver todas",
      icon: "i-tabler-layout-grid",
      tint: "indigo",
      description: `Las ${slideTemplates.value.length} plantillas, con sus portadas`,
      onSelect: () => writeSlidesFor(null),
    },
  ],
  [
    { label: "Otras formas", type: "label" as const },
    ...slidesFromScratch(null),
  ],
]);
/** A presentation without a template: written from blank, or from a file. */
function slidesFromScratch(target: Target) {
  return [
    {
      label: "En blanco",
      icon: "i-tabler-file",
      tint: "gray",
      description: "Escribirla desde cero, en Markdown",
      onSelect: () => place(culto.newMarkdown("", ""), target),
    },
    {
      label: "Subir archivo",
      icon: "i-tabler-file-upload",
      tint: "orange",
      description: "Desde un archivo: PDF, imágenes, .md, .html o .zip",
      onSelect: () => pickSlidesFor(target),
    },
  ];
}

function templateItems(target: Target) {
  const screens: { label: string; icon: string; tint: string; description?: string; onSelect: () => void }[] = SCREEN_TEMPLATES.map(t => ({
    label: t.label,
    icon: itemLook({ ...t.item, id: "" }).icon,
    tint: MOMENT_TINTS[t.item.moment ?? "other"] ?? "gray",
    // A moment comes as a section, under its name: what is added next goes
    // with it, and it is dragged whole.
    onSelect: () => t.item.moment && t.item.moment !== "other"
      ? placeSection(SCREEN_MOMENT_LABELS[t.item.moment], t.item, target)
      : place(culto.newScreen(t.item), target),
  }));
  // «Himnos» after the welcome, as a service goes: hymns sung together.
  const at = SCREEN_TEMPLATES.findIndex(t => t.item.moment === "welcome") + 1;
  screens.splice(at, 0, {
    label: "Himnos",
    icon: "i-tabler-music",
    tint: "violet",
    description: "Una sección de himnos: se elige el primero",
    onSelect: () => pickHymnSectionFor(target),
  });
  return screens;
}

/** Hymn, passage and message: one tap each. */
function basicTiles(target: Target) {
  return [
    {
      label: "Himno",
      icon: "i-tabler-music",
      tint: "violet",
      onSelect: () => pickHymnFor(target),
    },
    {
      label: "Lectura",
      icon: "i-tabler-book",
      tint: "aqua",
      onSelect: () => place(culto.newReading("", bible.currentId), target),
    },
    {
      label: "Mensaje",
      icon: "i-tabler-message-2",
      tint: "pink",
      description: "Un aviso, una alerta o una felicitación encima de la pantalla, sin cambiarla",
      onSelect: () => writeMessageFor(target),
    },
  ];
}

/** The same grid wherever something is added. */
function addMenu(target: Target) {
  return [
    [
      { label: "Lo más usado", type: "label" as const },
      ...basicTiles(target),
    ],
    [
      { label: "Presentación", type: "label" as const, description: PRESENTATION_HINT },
      {
        label: "Desde plantilla",
        icon: "i-tabler-presentation-analytics",
        tint: "indigo",
        description: "Ya diseñada, para rellenar",
        onSelect: () => writeSlidesFor(target),
      },
      ...slidesFromScratch(target),
    ],
    [
      { label: "Diapositiva", type: "label" as const, description: SLIDE_HINT },
      ...templateItems(target),
      {
        label: "En blanco",
        icon: "i-tabler-file",
        tint: "gray",
        description: "Una diapositiva en blanco",
        onSelect: () => place(culto.newScreen(), target),
      },
    ],
    [
      { label: "Anuncio", type: "label" as const },
      ...noticeItems(target),
    ],
  ];
}

// «Mensaje»: over the slides instead of among them. Added from an element, it
// is hung on it (it shows by itself when that goes on air), which the dialog
// says and lets change. In the order, it is a line under that element.
const writingMessage = ref(false);
const editingMessage = ref<ScreenMessage | null>(null);
const messageStart = ref<ScreenMessage | null>(null);
const messageElements = computed(() => entries.value.map(e => ({ id: e.item.id, label: e.label })));
/** Under it in the dialog: the first slide of its element, or of the service. */
const messageScreen = computed(() => {
  const on = (editingMessage.value ?? messageStart.value)?.trigger?.itemId;
  return (entries.value.find(e => e.item.id === on && e.screens.length) ?? entries.value.find(e => e.screens.length))?.screens[0] ?? null;
});
function writeMessageFor(target: Target, kind: MessageKind = "notice") {
  const itemId = target && "after" in target && !target.loose
    ? target.after
    : null;
  editingMessage.value = null;
  messageStart.value = {
    ...culto.newMessage(kind),
    ...(itemId
      ? {
          trigger: { itemId, delay: 0 },
        }
      : {}),
  };
  writingMessage.value = true;
}
function editMessage(message: ScreenMessage) {
  editingMessage.value = message;
  writingMessage.value = true;
}
function saveMessage(message: ScreenMessage) {
  const isNew = !editingMessage.value;
  culto.saveMessage(message);
  if (!isNew)
    return;
  const cultoId = current.value?.id;
  toast("Se añadió el mensaje.", {
    label: "Deshacer",
    run: () => culto.removeMessage(message.id, cultoId),
  });
}
function removeMessage(id: string) {
  const cultoId = current.value?.id;
  const removed = culto.removeMessage(id, cultoId);
  if (removed) {
    toast("Se eliminó el mensaje.", {
      label: "Deshacer",
      run: () => culto.saveMessage(removed, cultoId),
    });
  }
}
const messageMenu = computed(() => [
  [
    { label: "Mensaje sobre la pantalla", type: "label" as const },
    ...MESSAGE_KINDS.map(kind => ({
      label: MESSAGE_KIND_LABELS[kind],
      icon: MESSAGE_ICONS[kind],
      tint: MESSAGE_TINTS[kind],
      description: MESSAGE_TEMPLATES[kind].hint,
      onSelect: () => writeMessageFor(messageTarget.value, kind),
    })),
  ],
]);

function addReading() {
  place(culto.newReading("", bible.currentId), null);
}

/** «Diapositiva»: the moments of a service, and its announcements. */
const screenMenu = computed(() => {
  const target = null;
  const notices = [
    { label: "Anuncio", type: "label" as const },
    ...noticeItems(target),
  ];
  const ready = [
    { label: "Momentos del culto", type: "label" as const },
    ...templateItems(target),
    {
      label: "En blanco",
      icon: "i-tabler-file",
      tint: "gray",
      description: "Una diapositiva en blanco",
      onSelect: () => place(culto.newScreen(), target),
    },
  ];
  return [ready, notices];
});

function removeItem(id: string) {
  const index = items.value.findIndex(i => i.id === id);
  const item = items.value[index];
  if (!item)
    return;
  culto.removeItem(id);
  toast("Se quitó el elemento.", {
    label: "Deshacer",
    run: () => {
      culto.addItem(item, index);
      selectedId.value = item.id;
    },
  });
}

/** The chosen element's first field to fill (a reading's passage), focused. */
async function focusEditorField() {
  document.querySelector<HTMLElement>("#c-selected [data-editor-tab=content]")?.click();
  await nextTick();
  const field = document.querySelector<HTMLInputElement>("#c-selected input[role='combobox'], #c-selected input, #c-selected textarea");
  field?.scrollIntoView({ block: "center", behavior: "smooth" });
  field?.focus({ preventScroll: true });
  field?.select();
}

// A service already live (left for the editor from the console): the
// button goes back to it, where it was, instead of starting it.
const liveSince = useSessionStorage<number>("cultoLiveStartedAt", 0);

// ------------------------------------------------------------ order, with sections
// The order in blocks: an element on its own, or a section (the Lord's
// supper, the offering, the sermon…) with its elements, which move with it.
// Two levels of dragging: blocks in the order (by their handle), and the
// elements of a section inside it or into another one. The arrows of the
// chosen element do the same without dragging (NN/g, WCAG 2.2 · 2.5.7); at
// a section's edge they take it out. Every move is announced.

// Elements are the same shape inside a section and out of it, so one can be
// dragged from the order into a section, out of one or into another; a
// section only goes between blocks (see sectionPut).
type ItemBlock = { key: string; kind: "item"; entry: ItemScreens };
type DragBlock
  = | ItemBlock
    | { key: string; kind: "section"; section: CultoSection; items: ItemBlock[] };

const itemBlock = (entry: ItemScreens): ItemBlock => ({ key: entry.item.id, kind: "item", entry });

const dragBlocks = ref<DragBlock[]>([]);
watch([entries, sections], () => {
  const byId = new Map(entries.value.map(e => [e.item.id, e]));
  dragBlocks.value = blocksOf(items.value, sections.value).map(b => b.kind === "item"
    ? {
        key: b.item.id,
        kind: "item" as const,
        entry: byId.get(b.item.id)!,
      }
    : {
        key: `s:${b.section.id}`,
        kind: "section" as const,
        section: b.section,
        items: b.items.map(i => byId.get(i.id)).filter(e => !!e).map(itemBlock),
      }).filter(b => b.kind === "section" || b.entry);
}, { immediate: true });

/** Where everything is, in order: the first and last can't go further. */

function announce(id: string) {
  const index = entries.value.findIndex(e => e.item.id === id);
  const entry = entries.value[index];
  if (!entry)
    return;
  const section = sections.value.find(s => s.id === entry.item.sectionId);
  announcement.value = `${spokenLabel(entry).replace(/[.\s]+$/, "")}. Posición ${index + 1} de ${entries.value.length}${section
    ? `, en ${section.title}`
    : ""}.`;
}

/** Into a section's list only elements go, never another section. */
const ORDER_GROUP = { name: "order", pull: true, put: true };
const SECTION_GROUP = {
  name: "order",
  pull: true,
  put: (_to: unknown, _from: unknown, dragged: HTMLElement) => !!dragged.dataset.itemId,
};

/** After dragging: the new order and sections, as they are on screen. */
function commitDrag(event?: { item?: HTMLElement }) {
  culto.setLayout(dragBlocks.value.flatMap(b => b.kind === "item"
    ? [
        { id: b.entry.item.id },
      ]
    : b.items.map(e => ({ id: e.entry.item.id, sectionId: b.section.id }))));
  const id = event?.item?.dataset.itemId;
  if (id)
    nextTick(() => announce(id));
}

async function step(id: string, delta: -1 | 1) {
  culto.stepItemInOrder(id, delta);
  await nextTick();
  announce(id);
}

// ------------------------------------------------------------ a chosen section

watch(selectedId, () => {
  selectedSectionId.value = null;
});

function chooseSection(section: CultoSection) {
  const first = items.value.find(i => i.sectionId === section.id);
  if (first)
    selectedId.value = first.id;
  nextTick(() => {
    selectedSectionId.value = section.id;
  });
}

async function stepSection(id: string, delta: -1 | 1) {
  culto.stepSectionInOrder(id, delta);
  await nextTick();
  const section = sections.value.find(s => s.id === id);
  const at = dragBlocks.value.findIndex(b => b.kind === "section" && b.section.id === id);
  if (section)
    announcement.value = `${section.title}. Lugar ${at + 1} de ${dragBlocks.value.length} en el orden.`;
}

function removeSection(section: CultoSection) {
  const saved = culto.removeSection(section.id);
  if (!saved)
    return;
  toast(`Se quitó «${section.title}» con sus elementos.`, {
    label: "Deshacer",
    run: () => culto.restoreSection(saved),
  });
}

onMounted(() => {
  culto.ensureCurrent();
  songStore.getSongs();
  if (!bible.loaded)
    bible.refresh();
});

/** From «Por completar»: chosen in the order, and its editor open (on a phone, its own view). */
function choosePending(id: string) {
  selectedSectionId.value = null;
  selectedId.value = id;
  if (!isLarge.value)
    openEditor("settings");
}

function choose(id: string) {
  // A second touch on the one already chosen opens it.
  if (!isLarge.value && selectedId.value === id && !selectedSectionId.value) {
    openEditor("settings");
    return;
  }
  // Choosing a section already points to its first element: touching that
  // one changes nothing in `selectedId`, and the section has to be let go.
  selectedSectionId.value = null;
  selectedId.value = id;
}

/** From «Ver todas»: its element, chosen. */
function chooseFromSlides(id: string) {
  setGrid(false);
  choose(id);
}

// ------------------------------------------------------------ the chosen one, on a phone
// Its own view over the page, the whole screen (NN/g: a long, complex form
// does not belong in a sheet, and a partial overlay is lost by a touch
// outside it): «Listo» and the phone's Back close it (the address gets
// #editar, so Back takes it away), tabs go between its settings and its
// screens without closing, and ‹ › go to the element before or after.
type EditorTab = "settings" | "screens";
const editorTab = ref<EditorTab>("settings");
/**
 * On a phone, «Vista previa» takes the rest of the screen: the stage down
 * to the bottom, with «Siguiente» at its foot, the same size from one
 * element to the next (NN/g: a stable layout; the primary content uses the
 * room the small screen has, no false floor half way down).
 */
const phoneScreens = computed(() => !isLarge.value && editorTab.value === "screens" && !selectedSection.value);
/** A presentation opens at once in its slides, over its settings (NN/g: fewer steps to the main task). */
const straightToSlides = ref(false);
function onSlidesClosed(details: boolean) {
  const straight = straightToSlides.value;
  straightToSlides.value = false;
  if (straight && !details)
    closeEditor();
}
const editorOpen = computed(() => !isLarge.value && route.hash === "#editar" && !!selected.value);
function openEditor(tab: EditorTab) {
  editorTab.value = selectedSectionId.value
    ? "settings"
    : tab;
  straightToSlides.value = editorTab.value === "settings" && !selectedSectionId.value && selected.value?.item.kind === "markdown";
  if (route.hash !== "#editar")
    router.push({ hash: "#editar" });
}
function closeEditor() {
  if (route.hash !== "#editar")
    return;
  // Opened here: Back, as the phone's. Opened from an address: just out.
  if (window.history.state?.back)
    router.back();
  else
    router.replace({ hash: "" });
}
// Nothing chosen any more (removed), or a computer: the view goes.
watch([selected, isLarge], ([s, large]) => {
  if ((!s || large) && route.hash === "#editar")
    router.replace({ hash: "" });
});
// The view scrolls in the same box as the settings beside the order.
const sheetBody = selectedGrid;
watch(editorTab, () => sheetBody.value?.scrollTo({ top: 0 }));
function stepEditor(delta: -1 | 1) {
  const to = delta < 0
    ? prevEntry.value
    : nextEntry.value;
  if (!to)
    return;
  selectedId.value = to.item.id;
  sheetBody.value?.scrollTo({ top: 0 });
}
/** What the bar and the view call it. */
const chosenLabel = computed(() => selectedSection.value?.title
  ?? (selected.value
    ? spokenLabel(selected.value)
    : ""));
// The screen the editor is on (a Markdown slide's cursor), or its first:
// small, at the top of the settings, as it changes.
const screenFocus = useScreenFocus();
const miniScreen = computed(() => {
  const s = selected.value;
  if (!s)
    return null;
  const focus = screenFocus.value;
  const at = focus?.itemId === s.item.id
    ? s.screens.findIndex((_, i) => s.keys[i] === focus.key)
    : -1;
  const index = Math.max(0, at);
  return s.screens[index]
    ? { screen: s.screens[index]!, index }
    : null;
});

// The page's own bar (adding and starting, or the chosen one) takes the app
// menu's place; the logo goes back to the home page.
const appNavHidden = useState<boolean>("app-nav-hidden", () => false);
watchEffect(() => {
  appNavHidden.value = !isLarge.value;
});
onBeforeUnmount(() => {
  appNavHidden.value = false;
});
/** «Quitar» of the bar and its key: the section with its elements, or the element. */
function removeChosen() {
  if (selectedSection.value)
    removeSection(selectedSection.value);
  else if (selectedId.value)
    removeItem(selectedId.value);
}

// ------------------------------------------------------------ keyboard
// The keys are in utils/culto/shortcuts.ts, with the live page's. A dialog,
// a grid to add or the element's view on a phone keep the keys to themselves.
const { bind } = useKeyShortcuts({
  blocked: () => !!document.querySelector("[role=dialog][data-state=open], .driver-popover") || editorOpen.value,
  menu: optionsOpen,
});
/** The same as pressing it, where it is: what is not there does nothing. */
function press(selector: string) {
  document.querySelector<HTMLElement>(selector)?.click();
}
bind([EDITOR_KEYS.options], () => (optionsOpen.value = true), { inMenu: false });
bind([EDITOR_KEYS.help], () => (showHelp.value = true));
bind([EDITOR_KEYS.allSlides], () => items.value.length && setGrid(true));
bind([EDITOR_KEYS.start], () => {
  if (totalScreens.value)
    navigateTo("/culto/vivo");
});
// Adding, after what is chosen.
bind([EDITOR_KEYS.hymn], () => pickHymnFor(null));
bind([EDITOR_KEYS.reading], addReading);
bind([EDITOR_KEYS.screen], () => press("[data-add-screen]"));
bind([EDITOR_KEYS.slides], () => press("[data-add-slides]"));
bind([EDITOR_KEYS.message], () => press("[data-add-message]"));
// The chosen slide.
bind([EDITOR_KEYS.hide], () => press("[data-slide-hide]"));
bind([EDITOR_KEYS.cut], () => press("[data-slide-cut]"));
bind([EDITOR_KEYS.join], () => press("[data-slide-join]"));
bind([EDITOR_KEYS.reset], () => press("[data-slide-reset]"));
["content", "look", "notes"].forEach((tab, i) => bind([
  String(i + 1),
], () => press(`[data-editor-tab=${tab}]`)));
// The order: ↑ ↓ choose, with Alt they move. Not where the arrows are taken.
const UPDOWN_TAKEN = "[role=radiogroup], [role=radio], [role=tablist], [role=slider], [role=spinbutton], [role=separator], [role=combobox]";
function arrow(delta: -1 | 1, run: () => void) {
  bind([
    delta < 0
      ? "ArrowUp"
      : "ArrowDown",
  ], () => {
    if (!document.activeElement?.closest(UPDOWN_TAKEN))
      run();
  });
}
arrow(-1, () => prevEntry.value && (selectedId.value = prevEntry.value.item.id));
arrow(1, () => {
  // From a section, down to its first element (the one it points to).
  if (selectedSectionId.value)
    selectedSectionId.value = null;
  else if (nextEntry.value)
    selectedId.value = nextEntry.value.item.id;
});
function moveChosen(delta: -1 | 1) {
  if (selectedSectionId.value)
    stepSection(selectedSectionId.value, delta);
  else if (selectedId.value)
    step(selectedId.value, delta);
}
bind(["alt+ArrowUp"], () => moveChosen(-1));
bind(["alt+ArrowDown"], () => moveChosen(1));
bind([EDITOR_KEYS.removeItem], removeChosen);
// «Opciones».
bind([EDITOR_KEYS.church], () => (showTheme.value = true));
bind([EDITOR_KEYS.share], () => (showShare.value = true));
bind([EDITOR_KEYS.atril], () => atril.openAtril());
bind([EDITOR_KEYS.look], () => (fontSidebarOpen.value = !fontSidebarOpen.value));
bind([EDITOR_KEYS.create], createNew);
bind([EDITOR_KEYS.duplicate], () => startDuplicate());
bind([EDITOR_KEYS.template], () => (showSaveTemplate.value = true));
bind([EDITOR_KEYS.list], () => (showList.value = true));
bind([EDITOR_KEYS.download], downloadCurrent);
bind([EDITOR_KEYS.send], () => {
  if (canSend.value)
    sendCurrent();
});
bind([EDITOR_KEYS.open], () => importInput.value?.click());
bind([EDITOR_KEYS.remove], () => {
  if (!isBlank.value)
    removeCulto();
});

const shortcutGroups = computed(() => [
  {
    title: "Añadir al final",
    items: [
      {
        keys: kbdsOf(EDITOR_KEYS.hymn),
        label: "Himno",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.reading),
        label: "Lectura",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.screen),
        label: "Diapositiva o anuncio",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.slides),
        label: "Presentación",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.message),
        label: "Mensaje sobre la pantalla",
      },
    ],
  },
  {
    title: "Orden del culto",
    items: [
      {
        keys: ["↑", "↓"],
        label: "Elegir el elemento anterior / siguiente",
      },
      {
        keys: ["Alt", "↑", "↓"],
        label: "Mover lo elegido",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.removeItem),
        label: "Quitar lo elegido",
      },
      {
        keys: ["Ctrl", "Z"],
        label: "Deshacer, mientras se ve el aviso",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.allSlides),
        label: "Ver todas las diapositivas",
      },
      {
        keys: kbdsOf(SLIDES_FIND),
        label: "Buscar, dentro de «Ver todas»",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.start),
        label: liveSince.value ? "Volver al culto en vivo" : "Iniciar el culto",
      },
    ],
  },
  {
    title: "Diapositiva",
    items: [
      {
        keys: ["←", "→"],
        label: "Diapositiva anterior / siguiente",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.hide),
        label: "Ocultarla / mostrarla",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.cut),
        label: "Partirla en dos",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.join),
        label: "Unirla con la anterior",
      },
      {
        keys: kbdsOf(EDITOR_KEYS.reset),
        label: "Restablecer las del elemento",
      },
      {
        keys: ["1", "2", "3"],
        label: "Contenido, Aspecto, Notas",
      },
    ],
  },
  {
    title: "Opciones",
    items: [
      {
        keys: kbdsOf(EDITOR_KEYS.options),
        label: "Abrir «Opciones»",
      },
      ...cultoMenu.value.flat().flatMap(entry => "kbds" in entry && entry.kbds
        ? [
            {
              keys: entry.kbds,
              label: String(entry.label).replace(/…$/, ""),
            },
          ]
        : []),
    ],
  },
]);
</script>

<template>
  <div
    class="page-scroll culto-page relative"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <DefineAddBar>
      <!-- Adding, always in the same place: at the end of the service. -->
      <div class="flex shrink-0 flex-col items-center gap-1.5" data-guia="culto-agregar">
        <div class="add-bar flex max-w-full flex-wrap items-center justify-center rounded-panel bg-default px-2.5 py-1.5 shadow-[var(--shadow-float)] ring-1 ring-default" role="group" aria-label="Añadir al final del culto">
          <span class="flex items-center gap-1.5 ps-1.5 pe-2.5 text-sm font-bold text-primary @max-[34rem]:hidden" aria-hidden="true"><UIcon name="i-tabler-plus" class="size-4.5" />Añadir</span>
          <button
            type="button"
            class="add-bar__button"
            :title="`Añadir un himno (${kbdText(EDITOR_KEYS.hymn)})`"
            data-add-hymn
            @click="pickHymnFor(null)"
          >
            <CultoAddIcon icon="i-tabler-music" tint="violet" size="md" />Himno
          </button>
          <button
            type="button"
            class="add-bar__button"
            :title="`Añadir una lectura (${kbdText(EDITOR_KEYS.reading)})`"
            data-add-reading
            @click="addReading"
          >
            <CultoAddIcon icon="i-tabler-book" tint="aqua" size="md" />Lectura
          </button>
          <CultoAddGrid
            :items="screenMenu"
            label="Añadir una diapositiva"
            :hint="SLIDE_HINT"
            :content="{ side: 'top' }"
          >
            <button
              type="button"
              class="add-bar__button"
              :title="`Añadir una diapositiva (${kbdText(EDITOR_KEYS.screen)})`"
              data-add-screen
            >
              <CultoAddIcon icon="i-tabler-artboard" tint="amber" size="md" />Diapositiva
            </button>
          </CultoAddGrid>
          <CultoAddGrid
            :items="slidesMenu"
            label="Añadir una presentación"
            :hint="PRESENTATION_HINT"
            :content="{ side: 'top' }"
          >
            <button
              type="button"
              class="add-bar__button"
              :disabled="!!importing"
              :title="`Añadir una presentación (${kbdText(EDITOR_KEYS.slides)})`"
              data-add-slides
            >
              <CultoAddIcon
                :icon="importing ? 'i-tabler-loader-2' : 'i-tabler-presentation-analytics'"
                tint="indigo"
                size="md"
                :spin="!!importing"
              />Presentación
            </button>
          </CultoAddGrid>
          <CultoAddGrid :items="messageMenu" label="Añadir un mensaje sobre la pantalla" :content="{ side: 'top' }">
            <button
              type="button"
              class="add-bar__button"
              :title="`Añadir un mensaje sobre la pantalla (${kbdText(EDITOR_KEYS.message)})`"
              data-add-message
            >
              <CultoAddIcon icon="i-tabler-message-2" tint="pink" size="md" />Mensaje
            </button>
          </CultoAddGrid>
        </div>
        <p v-if="importing" class="text-xs text-muted" role="status">
          {{ importing }}
        </p>
      </div>
    </DefineAddBar>
    <!-- A service file being dragged over the page. -->
    <div
      v-if="dropping"
      class="pointer-events-none fixed inset-4 z-50 grid place-items-center rounded-panel border-4 border-dashed border-primary bg-primary/10 backdrop-blur-sm"
    >
      <p class="flex items-center gap-3 rounded-panel bg-default px-6 py-4 text-lg font-semibold shadow-card">
        <UIcon name="i-tabler-file-import" class="size-7 text-primary" />
        Suelta el archivo para abrir el culto
      </p>
    </div>
    <div class="culto-frame mx-auto flex w-full max-w-[120rem] flex-col gap-4 px-4 py-4 lg:pt-0">
      <!-- The service: its name, edited in place, with the list of services
        beside it; when it is; and, at the end, sharing it, everything else in
        «Opciones», and its one main action, starting (NN/g: aesthetic and
        minimalist design). On a computer it is the page's fixed bar, in place
        of Acapela's, with the logo to go to the home page; moved to the body,
        so nothing in the page holds it. On a phone, starting is in the bar at
        the bottom, under the thumb. -->
      <Teleport to="body" :disabled="!isLarge">
        <header
          class="culto-head flex flex-wrap items-center gap-x-3 gap-y-2 lg:fixed lg:inset-x-0 lg:top-0 lg:z-30 lg:h-16 lg:flex-nowrap lg:gap-2 lg:border-b lg:border-default lg:bg-default lg:px-3"
          data-culto-head
        >
          <!-- Computer: Acapela, the way back to the home page. -->
          <div class="hidden shrink-0 items-center gap-1 lg:flex">
            <NuxtLink
              to="/"
              class="inline-flex h-11 items-center gap-2 rounded-full pe-2 ps-0.5 hover:bg-(--control-bg)"
              aria-label="Acapela, ir al inicio"
              title="Inicio"
            >
              <span class="brand-dot size-9" aria-hidden="true"><AppBrandMark class="size-6" /></span>
              <span class="wordmark hidden text-[1.2rem] leading-none text-highlighted xl:block">Acapela</span>
            </NuxtLink>
            <span class="mx-1.5 h-8 w-px bg-(--ui-border)" aria-hidden="true" />
          </div>
          <!-- Its name: a click on it, or on its pencil, and it is typed over. -->
          <div class="title-edit flex w-full min-w-0 items-center gap-1 lg:w-auto lg:min-w-32 lg:flex-[0_1_auto]" data-guia="culto-nombre">
            <UInput
              ref="titleInput"
              v-model="titleModel"
              variant="ghost"
              size="xl"
              class="min-w-0 max-w-full"
              :ui="{ base: 'title-edit__input text-xl font-bold text-highlighted ps-2.5 pe-11 [field-sizing:content] min-w-24 max-w-full text-ellipsis', trailing: 'pe-1.5' }"
              aria-label="Nombre del culto"
              title="Cambiar el nombre"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            >
              <!-- Inside the field, at the end of the name it changes. -->
              <template #trailing>
                <UButton
                  color="primary"
                  variant="soft"
                  size="sm"
                  square
                  class="title-edit__button"
                  icon="i-tabler-pencil"
                  aria-label="Editar el nombre del culto"
                  title="Cambiar el nombre"
                  data-culto-title-edit
                  @click="editTitle"
                />
              </template>
            </UInput>
            <UDropdownMenu :items="switchItems">
              <UButton
                color="neutral"
                variant="ghost"
                :size="isLarge ? 'lg' : 'xl'"
                square
                class="shrink-0"
                icon="i-tabler-chevron-down"
                aria-label="Elegir otro culto"
                :title="sorted.length > 1 ? `${sorted.length} cultos guardados` : 'Todos los cultos'"
              />
            </UDropdownMenu>
          </div>
          <div class="flex w-full min-w-0 items-center gap-2 lg:contents">
            <UPopover v-model:open="dateOpen">
              <UButton
                color="neutral"
                variant="ghost"
                size="lg"
                class="min-w-0 text-muted max-lg:-ms-0.5 max-lg:me-auto"
                icon="i-tabler-calendar-event"
                :label="current ? whenShort(current) : 'Cuándo'"
                :aria-label="current ? `Cuándo: ${cultoWhen(current)}. Cambiar fecha u hora` : 'Cuándo'"
                data-guia="culto-fecha"
              />
              <template #content>
                <div class="flex flex-col gap-3 p-3">
                  <UCalendar v-model="calendarDate" />
                  <div class="flex flex-wrap items-center gap-2 border-t border-muted pt-3">
                    <span class="text-sm font-medium">Hora</span>
                    <UInputTime
                      v-model="timeModel"
                      :hour-cycle="24"
                      aria-label="Hora del culto (opcional)"
                    />
                    <UBadge
                      v-if="partOfDay(current?.time)"
                      color="neutral"
                      variant="soft"
                      :label="partOfDay(current?.time)!"
                    />
                    <UButton
                      v-if="current?.time"
                      color="neutral"
                      variant="link"
                      size="sm"
                      label="Quitar hora"
                      @click="culto.patch({ time: undefined })"
                    />
                  </div>
                  <p class="max-w-64 text-xs text-muted">
                    La hora es opcional: distingue varios cultos del mismo día.
                  </p>
                </div>
              </template>
            </UPopover>
            <span class="hidden flex-1 lg:block" />
            <UButton
              color="neutral"
              variant="outline"
              size="lg"
              class="shrink-0 max-lg:size-10 max-lg:justify-center max-lg:p-0 lg:order-4"
              icon="i-tabler-share"
              aria-label="Compartir"
              title="Compartir con la congregación: un enlace para seguir el culto en el teléfono"
              data-guia="culto-compartir"
              @click="showShare = true"
            >
              <span class="max-lg:hidden">Compartir</span>
              <span class="kbd-hint flex gap-0.5 max-xl:hidden"><UKbd
                v-for="k in kbdsOf(EDITOR_KEYS.share)"
                :key="k"
                :value="k"
                size="sm"
              /></span>
            </UButton>
            <UDropdownMenu v-model:open="optionsOpen" :items="cultoMenu" :ui="{ itemTrailingKbds: 'kbd-hint' }">
              <UButton
                color="neutral"
                variant="outline"
                size="lg"
                class="shrink-0 max-lg:size-10 max-lg:justify-center max-lg:p-0 lg:order-5"
                icon="i-tabler-dots"
                aria-label="Opciones del culto"
                data-guia="culto-menu"
              >
                <span class="max-lg:hidden">Opciones</span>
                <span class="kbd-hint flex gap-0.5 max-xl:hidden"><UKbd
                  v-for="k in kbdsOf(EDITOR_KEYS.options)"
                  :key="k"
                  :value="k"
                  size="sm"
                /></span>
              </UButton>
            </UDropdownMenu>
          </div>
          <UButton
            v-if="isLarge"
            to="/culto/vivo"
            size="lg"
            :icon="liveSince ? 'i-tabler-broadcast' : 'i-tabler-player-play-filled'"
            :label="liveSince ? 'Volver al culto en vivo' : 'Iniciar culto'"
            class="order-6 shrink-0 justify-center"
            data-guia="culto-iniciar"
            :title="liveSince ? 'El culto sigue: lo proyectado se queda en pantalla' : undefined"
            :disabled="!totalScreens"
          >
            <template #trailing>
              <span class="kbd-hint flex gap-0.5 max-xl:hidden" data-start-keys><UKbd
                v-for="k in kbdsOf(EDITOR_KEYS.start)"
                :key="k"
                :value="k"
                size="sm"
              /></span>
            </template>
          </UButton>
        </header>
      </Teleport>

      <CultoChurchInvite @open="showTheme = true" />

      <div
        ref="editorGrid"
        class="grid grid-cols-[minmax(0,1fr)] gap-5 lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)]"
        :style="editorColumns"
        data-editor-grid
      >
        <!-- Order -->
        <CultoPanel
          title="Orden del culto"
          body-class="flex flex-col gap-3 p-2 soft-scrollbar lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
          class="c-order"
          data-guia="culto-orden"
        >
          <template #actions>
            <UButton
              v-if="items.length"
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-tabler-layout-grid"
              aria-label="Ver todas las diapositivas"
              :title="`Ver todas las diapositivas (${kbdText(EDITOR_KEYS.allSlides)})`"
              aria-haspopup="dialog"
              data-all-slides
              @click="setGrid(true)"
            >
              <span class="@max-[17.5rem]:hidden">Ver todas</span>
              <CultoKeys :combo="EDITOR_KEYS.allSlides" class="@max-[17.5rem]:hidden" />
            </UButton>
          </template>
          <template #sub>
            <span data-slides-total>{{ totalScreens === 1 ? '1 diapositiva' : `${totalScreens} diapositivas` }}</span>
          </template>
          <p v-if="!items.length" class="text-sm opacity-70">
            Todavía no hay nada. Empieza por un himno o una diapositiva de bienvenida, con «Añadir».
          </p>
          <!-- What the template left to fill in, each one a step away. -->
          <CultoPendingList :items="items" @choose="choosePending" />
          <!-- Blocks: an element on its own or a section with its elements.
            Each level is dragged by its own handle. -->
          <VueDraggable
            v-model="dragBlocks"
            v-scroll-fade.parent="isLarge"
            tag="ol"
            class="flex flex-col gap-1"
            v-bind="ORDER_DRAG"
            handle=".block-handle"
            :group="ORDER_GROUP"
            @end="commitDrag"
          >
            <li
              v-for="(block, bi) in dragBlocks"
              :key="block.key"
              class="order-li relative scroll-mt-28 scroll-mb-6"
              :class="{ 'order-li--section': block.kind === 'section', 'order-li--loose': block.kind === 'item' && dragBlocks[bi - 1]?.kind === 'section' }"
              :data-item-id="block.kind === 'item' ? block.entry.item.id : undefined"
            >
              <!-- «+» under it: inserts right after this block (after a section,
                out of it: in the gap below, apart from its last element's). -->
              <CultoInsertLine
                v-if="block.kind === 'item' || block.items.length"
                :on="!isLarge && (block.kind === 'item' ? block.entry.item.id === selectedId && !selectedSection : block.section.id === selectedSection?.id)"
                :items="addMenu(block.kind === 'item' ? { after: block.entry.item.id } : { after: block.items.at(-1)!.entry.item.id, loose: true })"
                :drawer="!isLarge"
                :label="`Insertar después de «${block.kind === 'item' ? spokenLabel(block.entry) : block.section.title}»`"
              />
              <CultoOrderRow
                v-if="block.kind === 'item'"
                :entry="block.entry"
                :selected="block.entry.item.id === selectedId && !selectedSection"
                handle="block-handle"
                :flash="flashId === block.entry.item.id"
                :removable="isLarge"
                :swipe="!isLarge"
                @choose="choose(block.entry.item.id)"
                @remove="removeItem(block.entry.item.id)"
              />
              <template v-if="block.kind === 'item'">
                <CultoMessageLine
                  v-for="m in orderMessages.byItem[block.entry.item.id]"
                  :key="m.id"
                  :message="m"
                  :swipe="!isLarge"
                  :note="messageWhen(m)"
                  action="Editar el mensaje"
                  @choose="editMessage(m)"
                  @remove="removeMessage(m.id)"
                />
              </template>
              <!-- A section: its name over its elements, as in the live console. -->
              <section
                v-else
                class="section-box flex flex-col gap-1 rounded-item"
                :class="{ 'section-box--on': selectedSectionId === block.section.id }"
                :aria-label="`Sección ${block.section.title}`"
              >
                <div class="block-handle order-row flex items-center pe-1" @contextmenu="quietHold">
                  <span class="order-row__grip flex cursor-grab touch-none items-center justify-center self-stretch text-muted" aria-hidden="true" title="Arrastrar la sección">
                    <UIcon name="i-tabler-grip-vertical" class="order-row__dots size-4" />
                  </span>
                  <button
                    type="button"
                    class="min-w-0 flex-1 truncate py-1.5 text-start text-[0.8125rem] font-semibold text-muted hover:text-highlighted"
                    title="Editar la sección"
                    :aria-current="selectedSectionId === block.section.id ? 'true' : undefined"
                    @click="chooseSection(block.section)"
                  >
                    {{ block.section.title }}
                  </button>
                </div>
                <VueDraggable
                  v-model="block.items"
                  tag="ol"
                  class="flex min-h-2 flex-col gap-1"
                  v-bind="ORDER_DRAG"
                  handle=".item-handle"
                  :group="SECTION_GROUP"
                  :empty-insert-threshold="24"
                  @end="commitDrag"
                >
                  <li
                    v-for="{ entry } in block.items"
                    :key="entry.item.id"
                    class="order-li relative scroll-mt-28 scroll-mb-6"
                    :data-item-id="entry.item.id"
                  >
                    <CultoInsertLine
                      :on="!isLarge && entry.item.id === selectedId && !selectedSection"
                      :items="addMenu({ after: entry.item.id })"
                      :drawer="!isLarge"
                      :label="`Insertar en ${block.section.title} después de «${spokenLabel(entry)}»`"
                    />
                    <CultoOrderRow
                      :entry="entry"
                      :selected="entry.item.id === selectedId && !selectedSection"
                      handle="item-handle"
                      :flash="flashId === entry.item.id"
                      :removable="isLarge"
                      :swipe="!isLarge"
                      @choose="choose(entry.item.id)"
                      @remove="removeItem(entry.item.id)"
                    />
                    <CultoMessageLine
                      v-for="m in orderMessages.byItem[entry.item.id]"
                      :key="m.id"
                      :message="m"
                      :swipe="!isLarge"
                      :note="messageWhen(m)"
                      action="Editar el mensaje"
                      @choose="editMessage(m)"
                      @remove="removeMessage(m.id)"
                    />
                  </li>
                </VueDraggable>
              </section>
            </li>
          </VueDraggable>
          <!-- Without an element: shown by hand, during the service. -->
          <section
            v-if="orderMessages.loose.length"
            class="flex flex-col gap-1"
            aria-label="Mensajes"
            data-loose-messages
          >
            <h3 class="px-2 pt-1 text-[0.8125rem] font-semibold text-muted">
              Mensajes
            </h3>
            <CultoMessageLine
              v-for="m in orderMessages.loose"
              :key="m.id"
              :message="m"
              :swipe="!isLarge"
              note="a mano"
              action="Editar el mensaje"
              @choose="editMessage(m)"
              @remove="removeMessage(m.id)"
            />
          </section>
          <p class="sr-only" aria-live="polite">
            {{ announcement }}
          </p>
        </CultoPanel>

        <CultoResizeHandle
          v-if="isLarge"
          v-model="editorLayout.orderWidth"
          label="Ancho del orden del culto"
          :min="260"
          :max="orderMax"
          :initial="ORDER_WIDTH"
        />

        <!-- Selected element: beside the order on a computer; on a phone or
          a tablet held upright, a view of its own over the whole screen
          (openEditor), with «Listo», its name, ‹ › and two tabs. -->
        <Teleport to="body" :disabled="isLarge">
          <section
            v-if="selected && (isLarge || editorOpen)"
            id="c-selected"
            :class="isLarge
              ? 'flex min-h-0 min-w-0 flex-col'
              : 'culto-sheet fixed inset-0 z-40 flex flex-col bg-(--ui-bg-muted)'"
            :role="isLarge ? undefined : 'dialog'"
            :aria-modal="isLarge ? undefined : 'true'"
            :aria-label="isLarge ? 'Elemento elegido' : `Editar ${chosenLabel}`"
            @keydown.esc="!isLarge && closeEditor()"
          >
            <template v-if="!isLarge">
              <header class="culto-sheet__head flex items-center gap-1 bg-default px-2 pb-2 shadow-card">
                <UButton
                  color="primary"
                  variant="ghost"
                  size="lg"
                  label="Listo"
                  class="shrink-0 font-bold"
                  data-sheet-close
                  @click="closeEditor"
                />
                <h2 class="min-w-0 flex-1 truncate text-center text-base font-bold text-highlighted">
                  {{ chosenLabel }}
                </h2>
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="lg"
                  square
                  icon="i-tabler-chevron-left"
                  aria-label="Elemento anterior"
                  :disabled="!prevEntry || !!selectedSection"
                  data-sheet-prev
                  @click="stepEditor(-1)"
                />
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="lg"
                  square
                  icon="i-tabler-chevron-right"
                  aria-label="Elemento siguiente"
                  :disabled="!nextEntry || !!selectedSection"
                  data-sheet-next
                  @click="stepEditor(1)"
                />
              </header>
              <div
                v-if="!selectedSection"
                role="tablist"
                aria-label="Ajustes o vista previa"
                class="mx-3 mt-3 grid grid-cols-2 gap-1 rounded-full bg-default p-1 shadow-card"
              >
                <button
                  v-for="part in selectedParts"
                  :key="part.id"
                  type="button"
                  role="tab"
                  :aria-selected="editorTab === part.id"
                  class="flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition-colors"
                  :class="editorTab === part.id ? 'bg-primary/10 text-primary' : 'text-muted'"
                  :data-sheet-tab="part.id"
                  @click="editorTab = part.id"
                >
                  <UIcon :name="part.icon" class="size-4.5" />
                  {{ part.label }}
                </button>
              </div>
            </template>
            <div
              ref="selectedGrid"
              v-scroll-fade="!isLarge"
              :class="[
                phoneScreens ? 'flex flex-col gap-5' : 'grid grid-cols-[minmax(0,1fr)] gap-5',
                isLarge ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)]' : 'culto-sheet__body min-h-0 flex-1 content-start overflow-y-auto overscroll-contain px-3 pt-3',
              ]"
              :style="selectedColumns"
            >
              <!-- The screen being edited, small and always in view over the
              settings; touching it shows them all. -->
              <button
                v-if="!isLarge && !selectedSection && editorTab === 'settings' && miniScreen"
                type="button"
                class="sticky -top-3 z-10 -mx-3 -mt-3 flex items-center gap-3 bg-(--ui-bg-muted) px-3 pt-3 pb-2.5 text-start shadow-[0_6px_10px_-8px_rgb(0_0_0/0.25)]"
                data-sheet-mini
                @click="editorTab = 'screens'"
              >
                <span class="w-36 shrink-0 overflow-hidden rounded-tile ring-1 ring-default">
                  <CultoScreen :screen="miniScreen.screen" />
                </span>
                <span class="flex min-w-0 flex-col text-sm">
                  <span class="font-semibold text-highlighted tabular-nums">Diapositiva {{ miniScreen.index + 1 }} de {{ selected.screens.length }}</span>
                  <span class="text-muted">Así se ve. Toca para verlas todas.</span>
                </span>
              </button>
              <div
                v-show="isLarge || editorTab === 'settings' || selectedSection"
                class="min-w-0 rounded-panel bg-default shadow-card"
                :class="{ 'order-3 flex min-h-0 flex-col': isLarge }"
                data-settings
              >
                <!-- It scrolls inside the panel: what fades is the content, not the white box. -->
                <div
                  v-scroll-fade="isLarge"
                  class="p-4"
                  :class="{ 'soft-scrollbar min-h-0 flex-1 overflow-y-auto pt-1.5': isLarge }"
                  data-settings-scroll
                >
                  <CultoSectionEditor
                    v-if="selectedSection"
                    :key="selectedSection.id"
                    :section="selectedSection"
                    @remove="removeSection(selectedSection)"
                    @add-notice="kind => placeNotice(kind, { section: selectedSection!.id })"
                  />
                  <CultoItemEditor
                    v-else
                    :key="selected.item.id"
                    :entry="selected"
                    :slides="!isLarge && straightToSlides"
                    @remove="removeItem(selected.item.id)"
                    @slides-closed="onSlidesClosed"
                  />
                </div>
              </div>
              <CultoResizeHandle
                v-if="isLarge"
                v-model="editorLayout.settingsWidth"
                label="Ancho de los ajustes"
                :min="SETTINGS_MIN"
                :max="settingsMax"
                :initial="SETTINGS_WIDTH"
                class="order-2"
                reverse
              />
              <!-- The slides, in the middle: the work itself, with the room a
                wide screen has, and adding under them. -->
              <div
                v-show="isLarge || (editorTab === 'screens' && !selectedSection)"
                class="flex min-w-0 flex-col gap-3"
                :class="{ 'flex-1': phoneScreens, '@container order-1 min-h-0': isLarge }"
              >
                <div :class="isLarge ? 'edit-stage soft-scrollbar min-h-0 flex-1 overflow-y-auto' : 'flex flex-1 flex-col'" data-guia="culto-pantallas">
                  <p v-if="selected.status === 'error' && selected.all.length" class="mb-3 rounded-item bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
                    {{ selected.error }}
                  </p>
                  <CultoScreenManager
                    :class="{ 'flex-1': phoneScreens }"
                    :entry="selected"
                    :next="nextEntry"
                    :prev="prevEntry"
                    @next="nextEntry && (isLarge ? choose(nextEntry.item.id) : stepEditor(1))"
                    @prev="prevEntry && (isLarge ? choose(prevEntry.item.id) : stepEditor(-1))"
                    @complete="focusEditorField"
                    @edit-field="(f: TextField) => (editOnScreen = { field: f, at: Date.now() })"
                  />
                </div>
                <AddBar v-if="isLarge" />
              </div>
              <!-- Room under the last field, over the phone's own bar. -->
              <div v-if="!isLarge" class="h-[calc(env(safe-area-inset-bottom,0px)+1rem)]" aria-hidden="true" />
            </div>
          </section>
        </Teleport>
        <!-- A service with nothing yet: only the way to begin. -->
        <div v-if="isLarge && !selected" class="@container flex min-h-0 flex-col items-center justify-center gap-6 text-center">
          <p class="max-w-md text-lg font-semibold text-highlighted">
            Añade lo primero del culto: un himno, una lectura o una diapositiva de bienvenida.
          </p>
          <AddBar />
        </div>
      </div>
    </div>

    <!-- The chosen one's bar is taller than the app menu it replaces: room
      for it under the last element. -->
    <div v-if="!isLarge" class="h-16" aria-hidden="true" />

    <input
      ref="slidesFile"
      data-slides-file
      type="file"
      accept="application/pdf,image/*,.md,.markdown,text/markdown,.html,.htm,text/html,.zip,application/zip"
      multiple
      class="hidden"
      @change="onSlidesFiles"
    >
    <AppShortcutsHelp v-model:open="showHelp" :groups="shortcutGroups" />
    <CultoThemeDialog v-model:open="showTheme" />
    <CultoMessageDialog
      v-model:open="writingMessage"
      :message="editingMessage"
      :start="messageStart"
      :items="messageElements"
      :screen="messageScreen"
      @save="saveMessage"
      @remove="removeMessage"
    />
    <CultoShareDialog v-model:open="showShare" />
    <CultoAtrilDialog
      v-model:open="atril.open.value"
      :url="atril.link.value"
      :connected="atril.connected.value"
      :failed="atril.failed.value"
      :paused="false"
      :live="false"
      :items="atril.scopeItems.value"
      :screens="atril.screenCount.value"
      @rotate="atril.openAtril(true)"
    />
    <CultoListDialog v-model:open="showList" @duplicate="startDuplicate" />
    <CultoAllSlides
      :open="showGrid"
      :transition="!MORPHS"
      :entries="entries"
      :flat="flat"
      :selected-id="selectedSection ? null : selectedId"
      @update:open="setGrid($event)"
      @choose="chooseFromSlides"
      @remove-item="removeItem"
    />
    <CultoSaveTemplateDialog
      v-model:open="showSaveTemplate"
      :source="current"
      @saved="(name: string) => toast(`Se guardó la plantilla «${name}». Está en «Nuevo culto».`)"
    />
    <CultoSlideTemplateWizard
      v-model:open="showSlideWizard"
      blank
      :start="slideWizardStart"
      @use="onSlideWizard"
    />
    <CultoNewDialog
      v-model:open="showNew"
      :last="lastCulto"
      @blank="createBlank"
      @repeat="(c: Culto) => startDuplicate(c.id)"
      @template="createFromTemplate"
    />
    <CultoDuplicateDialog v-model:open="showDuplicate" :source="duplicateSource" @done="onDuplicated" />
    <input
      ref="importFile"
      type="file"
      accept=".json,application/json"
      class="hidden"
      @change="onImportFile"
    >
    <CultoAddHymnDialog v-model:open="pickHymn" @go="addHymn" />

    <!-- Phone and tablet held upright: what is chosen, at the bottom, in the
      app menu's place (NN/g: actions repeated at the bottom spare going
      back up a long page). It names it, so it serves from the strip too,
      and opens it on its settings or its screens. -->
    <Teleport to="body">
      <Transition name="culto-bar">
        <div
          v-if="!isLarge && !selected"
          class="culto-bar float-bottom fixed inset-x-2 z-30 sm:inset-x-3"
          data-culto-start
        >
          <div class="glass mx-auto grid max-w-md grid-cols-[2fr_3fr] gap-2 rounded-[1.75rem] p-2.5">
            <CultoAddGrid :items="addMenu(null)" label="Añadir al final del culto" drawer>
              <UButton
                color="neutral"
                variant="outline"
                size="xl"
                icon="i-tabler-plus"
                label="Añadir"
                class="justify-center rounded-full"
                :loading="!!importing"
                data-guia="culto-agregar"
                data-add-all
              />
            </CultoAddGrid>
            <UButton
              to="/culto/vivo"
              size="xl"
              :icon="liveSince ? 'i-tabler-broadcast' : 'i-tabler-player-play-filled'"
              :label="liveSince ? 'Volver al vivo' : 'Iniciar culto'"
              class="justify-center rounded-full"
              data-guia="culto-iniciar"
              :disabled="!totalScreens"
            />
          </div>
        </div>
        <div
          v-else-if="!isLarge && selected && !editorOpen"
          class="culto-bar float-bottom fixed inset-x-2 z-30 sm:inset-x-3"
          role="region"
          aria-label="Elemento elegido"
          data-culto-bar
        >
          <div class="glass mx-auto flex max-w-md flex-col gap-2 rounded-[1.75rem] p-2.5">
            <div class="flex min-w-0 items-center gap-2 ps-1">
              <UIcon v-if="selectedSection" name="i-tabler-stack-2" class="size-5 shrink-0 text-primary" />
              <CultoMomentTile v-else :item="selected.item" size="sm" />
              <span class="flex min-w-0 flex-1 flex-col leading-tight">
                <span class="truncate text-sm font-bold text-highlighted">{{ chosenLabel }}</span>
                <span class="text-xs text-muted tabular-nums">
                  <template v-if="selectedSection">Sección</template>
                  <template v-else>{{ selected.screens.length }} {{ selected.screens.length === 1 ? 'diapositiva' : 'diapositivas' }}</template>
                </span>
              </span>
              <div class="flex shrink-0">
                <UButton
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-tabler-trash"
                  class="h-11 w-10 justify-center hover:text-error"
                  :aria-label="selectedSection ? `Quitar la sección ${chosenLabel} con sus elementos` : `Quitar del culto: ${chosenLabel}`"
                  data-culto-bar-remove
                  @click="removeChosen"
                />
                <UButton
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-tabler-x"
                  class="h-11 w-10 justify-center"
                  aria-label="Dejar de elegirlo"
                  data-culto-bar-close
                  @click="selectedId = null"
                />
              </div>
            </div>
            <div class="grid gap-2" :class="selectedSection ? 'grid-cols-1' : 'grid-cols-2'">
              <UButton
                icon="i-tabler-pencil"
                :label="selectedSection ? 'Editar la sección' : 'Editar'"
                class="justify-center rounded-full"
                size="lg"
                data-culto-bar-edit
                @click="openEditor('settings')"
              />
              <UButton
                v-if="!selectedSection"
                color="primary"
                variant="soft"
                icon="i-tabler-device-desktop"
                label="Vista previa"
                class="justify-center rounded-full"
                size="lg"
                data-culto-bar-preview
                @click="openEditor('screens')"
              />
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style>
/* The «+» under a row shows while the mouse is anywhere over the row; a
   section's, over the gap below it, where what is inserted is out of it. */
.order-li--section {
  padding-bottom: 1rem;
}
@media (hover: hover) {
  .order-li:not(.order-li--section):hover > .insert-line,
  .order-li--section:hover:not(:has(> .section-box:hover)) > .insert-line {
    opacity: 1;
  }
  .order-li:not(.order-li--section):hover > .insert-line button,
  .order-li--section:hover:not(:has(> .section-box:hover)) > .insert-line button {
    pointer-events: auto;
  }
}
/* The service's name, edited in place. Its pencil is always there, quiet, so
   it is known without looking for it (NN/g: a hover only strengthens what is
   already seen); with the mouse over the name, it lights up and frames it. */
.title-edit__input,
.title-edit__button {
  transition:
    box-shadow 120ms ease,
    background-color 120ms ease,
    color 120ms ease;
}
.title-edit__button:not(:hover, :focus-visible) {
  background-color: transparent;
  color: var(--ui-text-muted);
}
@media (hover: hover) {
  .title-edit:hover .title-edit__button {
    background-color: color-mix(in oklab, var(--ui-primary) 14%, transparent);
    color: var(--ui-primary);
  }
  .title-edit:hover .title-edit__input {
    box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  }
}
.title-edit .title-edit__input:focus {
  box-shadow: inset 0 0 0 2px var(--ui-primary);
}

/* Just added: lit for a moment, so the eye finds it. */
.row-flash {
  animation: row-flash 1.6s ease-out;
}
@keyframes row-flash {
  0%,
  35% {
    box-shadow: 0 0 0 3px color-mix(in oklab, var(--ui-primary) 55%, transparent);
    background: color-mix(in oklab, var(--ui-primary) 14%, var(--ui-bg));
  }
}
@media (prefers-reduced-motion: reduce) {
  .row-flash {
    animation: none;
  }
}

/* The chosen section; and an element on its own after a section, set apart
   from it. */
.section-box--on {
  box-shadow: 0 0 0 1.5px var(--ui-primary);
}
.order-li--loose {
  border-top: 1px solid var(--ui-border);
  padding-top: 0.5rem;
}

/* The bar to add under the slide. */
.add-bar__button {
  display: flex;
  min-width: 5.25rem;
  min-height: 4.25rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  border-radius: 0.75rem;
  color: var(--ui-text-highlighted);
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1;
  transition: background-color 120ms ease;
}
/* Little room between the two panels: the five still go in one row. */
@container (max-width: 28.5rem) {
  .add-bar__button {
    min-width: 3.5rem;
    padding-inline: 0.3rem;
    font-size: 0.75rem;
  }
}
.add-bar__button:hover,
.add-bar__button[data-state="open"] {
  background: var(--ui-bg-elevated);
}
.add-bar__button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}

/* Dragging, here and in the screen manager. */
.drag-ghost {
  opacity: 0.35;
}
.drag-chosen {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
  border-radius: 1rem;
}
/* Computer: the page's own fixed bar (4rem) is the top bar, and it stays:
   the page starts 1rem under it. */
@media (min-width: 1024px) {
  .culto-page {
    --bar-top: 5rem;
    --bar-bottom: 0px;
  }
  /* The order, the slide and its settings fill the window, each scrolling on
     its own: what is being worked on never leaves. */
  .culto-frame {
    height: calc(100dvh - var(--bar-top));
  }
  .edit-stage {
    container: edit-stage / size;
    /* Room for the rings, which the scroll would cut. */
    margin: -4px;
    padding: 4px;
  }
}
/* The chosen one's own view (phone, tablet held upright): its bar under
   the phone's status bar. */
.culto-sheet__head {
  padding-top: calc(env(safe-area-inset-top, 0px) + 0.5rem);
}
.culto-sheet__body {
  scrollbar-width: none;
}
/* The slide stays on top while the settings scroll: only the bottom fades. */
.culto-sheet__body.scroll-fade-y {
  --fade-top: 0px;
}
.culto-bar-enter-active,
.culto-bar-leave-active {
  transition:
    transform 220ms ease,
    opacity 220ms ease;
}
.culto-bar-enter-from,
.culto-bar-leave-to {
  transform: translateY(1.5rem);
  opacity: 0;
}
</style>
