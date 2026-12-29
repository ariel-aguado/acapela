<script lang="ts" setup>
import type { DateValue, Time } from "@internationalized/date";

import { getLocalTimeZone, parseDate, parseTime, today } from "@internationalized/date";
import { VueDraggable } from "vue-draggable-plus";

import type { ItemScreens } from "~/composables/use-culto-screens";
import type { CultoTemplate, TemplateColors } from "~/utils/culto/templates";
import type { BibleBook } from "~~/lib/bible";
import type { Background, Culto, CultoItem, CultoSection, NoticeKind, ScreenItem, SectionMoment, TextField } from "~~/lib/culto";

import { cultoWhen, formatCultoDate, partOfDay, SCREEN_TEMPLATES } from "~/stores/culto";
import { fetchBooks } from "~/utils/bible/books";
import { shortReference } from "~/utils/bible/short-book-names";
import { importSlides, talksFromFiles, titleFromFiles } from "~/utils/culto/import-slides";
import { deckTitle, parseDeck } from "~/utils/culto/markdown";
import { itemLook, MOMENT_TINTS, momentTone, screenMomentOf, spokenLabel } from "~/utils/culto/moment";
import { NOTICE_TEMPLATES, noticeTemplate } from "~/utils/culto/notices";
import { pendingOf } from "~/utils/culto/pending";
import { blocksOf } from "~/utils/culto/sections";
import { canShareFiles, downloadFile, exportCulto, importCulto, shareFile } from "~/utils/culto/transfer";
import { SCREEN_MOMENT_LABELS } from "~~/lib/culto";

// Preparing a service: its order (hymns, readings, screens), each element's
// fields and a preview of the screens it becomes. Works the same on a phone
// and on a computer; "Iniciar culto" opens the live console.
useHead({ title: "Culto" });

const culto = useCultoStore();
const songStore = useSongStore();
const songbook = useSongbookStore();
const bible = useBibleStore();
const { current, sorted } = storeToRefs(culto);
const { show: toast } = useUndoToast();
const route = useRoute();
const router = useRouter();

const items = computed<CultoItem[]>(() => current.value?.items ?? []);
const { entries, flat } = useCultoScreens(items);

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
const isWide = useMediaQuery("(min-width: 1280px)");

// On a computer the three parts (order, preview, settings) are split by two
// lines dragged to give each the room it needs, and the order shrinks to its
// handles and tiles; kept on this device. As in the editors people know
// (slides on the left, the slide in the middle, its inspector on the right),
// the preview is the work itself: it takes the middle and the room a wide
// screen has; the settings are a column on the right.
const ORDER_WIDTH = 352;
const SETTINGS_WIDTH = 400;
const SETTINGS_MIN = 340;
const PREVIEW_MIN = 360;
const GUTTER = 20;
const editorLayout = useLocalStorage("culto-editor-layout", {
  orderWidth: ORDER_WIDTH,
  settingsWidth: SETTINGS_WIDTH,
  orderCompact: false,
}, { mergeDefaults: true });
const orderCompact = computed({
  get: () => isLarge.value && editorLayout.value.orderCompact,
  set: (value: boolean) => {
    editorLayout.value.orderCompact = value;
  },
});
const editorGrid = useTemplateRef<HTMLElement>("editorGrid");
const selectedGrid = useTemplateRef<HTMLElement>("selectedGrid");
const { width: editorWidth } = useElementSize(editorGrid);
const { width: selectedWidth } = useElementSize(selectedGrid);
const orderMax = computed(() => Math.max(260, editorWidth.value - GUTTER - (isWide.value
  ? SETTINGS_MIN + GUTTER + PREVIEW_MIN
  : 360)));
const settingsMax = computed(() => Math.max(SETTINGS_MIN, (selectedWidth.value || editorWidth.value - editorLayout.value.orderWidth - GUTTER) - GUTTER - PREVIEW_MIN));
const clampWidth = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const editorColumns = computed(() => !isLarge.value
  ? undefined
  : orderCompact.value
    ? { gridTemplateColumns: "max-content minmax(0,1fr)", columnGap: `${GUTTER}px` }
    : { gridTemplateColumns: `${clampWidth(editorLayout.value.orderWidth, 260, orderMax.value)}px auto minmax(0,1fr)`, columnGap: 0 });
const selectedColumns = computed(() => isWide.value
  ? { gridTemplateColumns: `minmax(0,1fr) auto ${clampWidth(editorLayout.value.settingsWidth, SETTINGS_MIN, settingsMax.value)}px`, columnGap: 0 }
  : undefined);

// One under the other, the chosen element's settings and then its screens
// (the preview), with a bar to go between them; lit, the one in view: the
// preview once its top passes the middle of the window.
type SelectedPart = "screens" | "settings";
const selectedParts: { id: SelectedPart; label: string; icon: string }[] = [
  { id: "settings", label: "Ajustes", icon: "i-tabler-adjustments" },
  { id: "screens", label: "Vista previa", icon: "i-tabler-device-desktop" },
];
const selectedScreens = useTemplateRef<HTMLElement>("selectedScreens");
const selectedSettings = useTemplateRef<HTMLElement>("selectedSettings");
const selectedPart = ref<SelectedPart>("settings");

// The bar sticks under the top bar, or at the very top while the capsules
// are away (use-hide-on-scroll.ts); stuck, it takes the whole width, as a
// bar of its own; back in its place, its own size again (as Superbiblia).
const { visible: chromeVisible } = useHideOnScroll();
const selectedSwitch = useTemplateRef<HTMLElement>("selectedSwitch");
const switchStuck = ref(false);
let switchFrame = 0;
function measureSwitch() {
  const el = selectedSwitch.value;
  if (!el)
    return;
  // A sticky top counts from under the page's own top padding (.page-scroll).
  const box = el.closest<HTMLElement>(".page-scroll");
  const from = box
    ? box.getBoundingClientRect().top + (Number.parseFloat(getComputedStyle(box).paddingTop) || 0)
    : 0;
  const top = Number.parseFloat(getComputedStyle(el).top) || 0;
  switchStuck.value = el.getBoundingClientRect().top <= from + top + 1;
}
useEventListener(document, "scroll", () => {
  cancelAnimationFrame(switchFrame);
  switchFrame = requestAnimationFrame(measureSwitch);
}, { capture: true, passive: true });
watch(chromeVisible, () => setTimeout(measureSwitch, 260));
function updateSelectedPart() {
  const top = selectedScreens.value?.getBoundingClientRect().top;
  if (top !== undefined) {
    selectedPart.value = top < window.innerHeight / 2
      ? "screens"
      : "settings";
  }
}
function goToPart(part: SelectedPart) {
  const el = part === "screens"
    ? selectedScreens.value
    : selectedSettings.value;
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}
watch(selectedId, () => nextTick(updateSelectedPart));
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
    && only?.kind === "screen" && only.title === welcome.title && only.eyebrow === welcome.eyebrow && !only.body && !only.background && !only.notes;
});

const showTheme = ref(false);
const showMessages = ref(false);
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
/** How many messages show by themselves with each element. */
const messagesByItem = computed(() => {
  const counts: Record<string, number> = {};
  for (const m of current.value?.messages ?? []) {
    if (m.trigger)
      counts[m.trigger.itemId] = (counts[m.trigger.itemId] ?? 0) + 1;
  }
  return counts;
});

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
  toast(`Se descargó «${file.name}». Para enviarlo, adjúntalo a un correo o un chat; para cargarlo, en cualquier dispositivo: Culto › ⋯ › Abrir archivo, o arrástralo a la página.`, undefined, 10000);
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

const cultoMenu = computed(() => [
  [
    {
      label: "Tema de la iglesia…",
      icon: "i-tabler-palette",
      onSelect: () => (showTheme.value = true),
    },
    {
      label: "Mensajes sobre la pantalla…",
      icon: "i-tabler-message-2",
      onSelect: () => (showMessages.value = true),
    },
    {
      label: "Compartir con la congregación…",
      icon: "i-tabler-users",
      onSelect: () => (showShare.value = true),
    },
    {
      label: "Conectar con SúperBiblia…",
      icon: "i-tabler-presentation",
      onSelect: () => atril.openAtril(),
    },
  ],
  [
    {
      label: "Nuevo culto",
      icon: "i-tabler-plus",
      onSelect: createNew,
    },
    {
      label: "Duplicar…",
      icon: "i-tabler-copy",
      onSelect: () => startDuplicate(),
    },
    {
      label: "Guardar como plantilla…",
      icon: "i-tabler-template",
      onSelect: () => (showSaveTemplate.value = true),
    },
    {
      label: "Todos los cultos…",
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
      icon: "i-tabler-download",
      onSelect: downloadCurrent,
    },
    ...(canSend.value
      ? [
          {
            label: "Enviar…",
            icon: "i-tabler-send",
            onSelect: sendCurrent,
          },
        ]
      : []),
    {
      label: "Abrir archivo…",
      icon: "i-tabler-file-import",
      onSelect: () => importInput.value?.click(),
    },
  ],
  [
    {
      label: "Borrar este culto",
      icon: "i-tabler-trash",
      color: "error" as const,
      // Nothing to delete: the only one, as a new one starts.
      disabled: isBlank.value,
      onSelect: removeCulto,
    },
  ],
]);

// ------------------------------------------------------------ adding
// Three ways to the same place (NN/g: actions next to their object, not
// only on hover): the buttons at the foot add last, as by default; the
// chosen element's «+» inserts right after it; a «+» line between rows (on
// hover, for the mouse) inserts there. Inside a section it stays in it.
// What is added is chosen, announced with «Deshacer», and lit for a moment.

/** Where something new goes: last, right after an element, or last in a section. */
type Target = { after: string; loose?: boolean } | { section: string } | null;

const pickHymn = ref(false);
/** Where the hymn being picked, or the slides being read, will go. */
const pendingTarget = ref<Target>(null);
/** The hymn being picked starts a «Himnos» section. */
const pendingHymnSection = ref(false);
const { sections } = storeToRefs(culto);
const announcement = ref("");
const flashId = ref<string | null>(null);

function place(item: CultoItem, target: Target) {
  const placed = target && "section" in target
    ? culto.addToSection(target.section, item)
    : target && "after" in target
      ? culto.insertAfter(target.after, item, target.loose)
      : culto.addItem(item);
  done(placed.id, target);
}

/** After adding: chosen, lit for a moment, announced, with «Deshacer». */
function done(id: string, target: Target) {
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
    announcement.value = `Se insertó ${what}${after
      ? ` después de «${spokenLabel(after)}»`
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

// The moments that always come as a section of their own, so their screen
// is in it from the start and what is added to them goes with it.
const SECTION_MOMENTS = new Set<string>([
  "welcome",
  "supper",
  "offering",
  "sermon",
  "notices",
]);

/**
 * An element as the first of a new section (inside a section, just the
 * element: sections do not nest).
 */
function placeInSection(item: CultoItem, moment: SectionMoment, title: string, target: Target) {
  const after = target && "after" in target
    ? items.value.find(i => i.id === target.after)
    : null;
  if ((target && "section" in target) || (after?.sectionId && !(target && "after" in target && target.loose))) {
    place(item, target);
    return;
  }
  const index = after
    ? items.value.findIndex(i => i.id === after.id) + 1
    : undefined;
  culto.createSection(moment, title, [item], index);
  done(item.id, target);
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
 * An announcement from a template: in the «Anuncios» section asked for, or
 * the service's first one, or a new one where it is added.
 */
function placeNotice(kind: NoticeKind, target: Target) {
  const item = culto.newScreen(noticeTemplate(kind));
  if (target && "section" in target) {
    place(item, target);
    return;
  }
  const notices = sections.value.find(s => s.moment === "notices");
  if (notices && !target) {
    place(item, { section: notices.id });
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

// «Diapositivas»: the templates themselves (each one opens the wizard in
// it), and the other ways: blank, or from a file.
const { all: slideTemplates } = useSlideTemplates();
const SLIDE_KIND_TINTS: Record<string, string> = {
  sermon: "blue",
  study: "amber",
  kids: "lime",
  notices: "pink",
  celebration: "wine",
};
const slidesMenu = computed(() => [
  [
    { label: "Plantillas", type: "label" as const },
    ...slideTemplates.value.map(t => ({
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
      description: "La galería de plantillas, con sus portadas",
      onSelect: () => writeSlidesFor(null),
    },
  ],
  [
    { label: "Otras formas", type: "label" as const },
    {
      label: "En blanco",
      icon: "i-tabler-file",
      tint: "gray",
      description: "Escribirlas desde cero, en Markdown",
      onSelect: () => place(culto.newMarkdown("", ""), null),
    },
    {
      label: "Subir archivo",
      icon: "i-tabler-file-upload",
      tint: "orange",
      description: "Desde un archivo: PDF, imágenes, .md, .html o .zip",
      onSelect: () => pickSlidesFor(null),
    },
  ],
]);

function templateItems(target: Target) {
  const screens: { label: string; icon: string; tint: string; description?: string; onSelect: () => void }[] = SCREEN_TEMPLATES.map(t => ({
    label: t.label,
    icon: itemLook({ ...t.item, id: "" }).icon,
    tint: MOMENT_TINTS[t.item.moment ?? "other"] ?? "gray",
    // The central moments come as a section, ready for their passages.
    onSelect: () => SECTION_MOMENTS.has(t.item.moment ?? "other")
      ? placeSection(t.label, t.item, target)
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

/** Hymn, passage and slides: what a service has most. */
function basicTiles(target: Target) {
  return [
    {
      label: "Himno",
      icon: "i-tabler-music",
      tint: "violet",
      onSelect: () => pickHymnFor(target),
    },
    {
      label: "Cita bíblica",
      icon: "i-tabler-book",
      tint: "aqua",
      onSelect: () => place(culto.newReading("", bible.currentId), target),
    },
    {
      label: "Diapositivas",
      icon: "i-tabler-presentation-analytics",
      tint: "indigo",
      description: "Desde una plantilla ya diseñada, para rellenar, o en blanco",
      onSelect: () => writeSlidesFor(target),
    },
    {
      label: "Subir diapositivas",
      icon: "i-tabler-file-upload",
      tint: "orange",
      description: "Diapositivas desde un archivo: PDF, imágenes, .md, .html o .zip",
      onSelect: () => pickSlidesFor(target),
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
      { label: "Pantalla", type: "label" as const },
      ...templateItems(target),
      {
        label: "En blanco",
        icon: "i-tabler-file",
        tint: "gray",
        description: "Una pantalla en blanco",
        onSelect: () => place(culto.newScreen(), target),
      },
    ],
    [
      { label: "Anuncio", type: "label" as const },
      ...noticeItems(target),
    ],
  ];
}

function addReading() {
  place(culto.newReading("", bible.currentId), null);
}

const screenMenu = [
  templateItems(null),
  [
    { label: "Anuncio", type: "label" as const },
    ...noticeItems(null),
  ],
  [
    {
      label: "En blanco",
      icon: "i-tabler-file",
      tint: "gray",
      description: "Una pantalla en blanco",
      onSelect: () => place(culto.newScreen(), null),
    },
  ],
];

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

/** Each element's family and label, for its row and the service's map. */
const looks = computed(() => new Map(items.value.map(i => [
  i.id,
  itemLook(i),
])));
const hymnCount = computed(() => items.value.filter(i => i.kind === "hymn").length);
/** The chosen element's first field to fill (a reading's passage), focused. */
function focusEditorField() {
  const field = document.querySelector<HTMLInputElement>("#c-selected input[role='combobox'], #c-selected input, #c-selected textarea");
  field?.scrollIntoView({ block: "center", behavior: "smooth" });
  field?.focus({ preventScroll: true });
  field?.select();
}

/** A reading's name in the map: its passage, short («Ap 3:2-5»), which says more than «Lectura». */
const bibleBooks = shallowRef<BibleBook[]>([]);
onMounted(async () => {
  const bible = useBibleStore();
  if (!bible.loaded)
    await bible.refresh().catch(() => {});
  if (bible.currentId)
    bibleBooks.value = await fetchBooks(bible.currentId).catch(() => []);
});
/** Under a thumbnail of the strip: slides by their own name, the rest as in the map. */
function stripName(entry: ItemScreens) {
  return entry.item.kind === "slides" || entry.item.kind === "markdown"
    ? entry.label
    : mapName(entry.item);
}
function mapName(item: CultoItem) {
  if (item.kind === "reading") {
    return item.reference.trim()
      ? shortReference(item.reference, bibleBooks.value)
      : "Lectura";
  }
  return looks.value.get(item.id)?.label ?? "";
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
const flatIds = computed(() => dragBlocks.value.flatMap(b => b.kind === "item"
  ? [b.entry.item.id]
  : b.items.map(e => e.entry.item.id)));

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
  const here = delta < 0
    ? "up"
    : "down";
  const there = delta < 0
    ? "down"
    : "up";
  const button = document.querySelector<HTMLButtonElement>(`[data-move-for="${id}"][data-move="${here}"]:not(:disabled)`)
    ?? document.querySelector<HTMLButtonElement>(`[data-move-for="${id}"][data-move="${there}"]`);
  button?.focus();
}

// ------------------------------------------------------------ a chosen section

const selectedSectionId = ref<string | null>(null);
const selectedSection = computed(() => sections.value.find(s => s.id === selectedSectionId.value) ?? null);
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
  document.querySelector<HTMLButtonElement>(`[data-section-move="${id}"][data-move="${delta < 0
    ? "up"
    : "down"}"]:not(:disabled)`)?.focus();
}

/** What can be added to a section: a screen of its moment, a passage, a hymn. */
/** «Añadir a Santa Cena»: a screen of its moment, a passage, a hymn, slides… */
function sectionMenu(section: CultoSection) {
  const target: Target = { section: section.id };
  const notices = section.moment === "notices"
    ? [
        [
          { label: "Anuncios", type: "label" as const },
          ...noticeItems(target),
        ],
      ]
    : [];
  return [
    ...notices,
    [
      {
        label: "Pantalla",
        icon: "i-tabler-presentation",
        tint: MOMENT_TINTS[screenMomentOf(section.moment)] ?? "gray",
        onSelect: () => place(culto.newScreen(undefined, {
          moment: screenMomentOf(section.moment),
          layout: "title",
          eyebrow: section.title,
        }), target),
      },
      ...basicTiles(target),
    ],
  ];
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
  selectedId.value = id;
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
const editorOpen = computed(() => !isLarge.value && route.hash === "#editar" && !!selected.value);
function openEditor(tab: EditorTab) {
  editorTab.value = selectedSectionId.value
    ? "settings"
    : tab;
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

// The bar takes the app menu's place while something is chosen.
const appNavHidden = useState<boolean>("app-nav-hidden", () => false);
watchEffect(() => {
  appNavHidden.value = !isLarge.value && !!selectedId.value;
});
onBeforeUnmount(() => {
  appNavHidden.value = false;
});
/** «⋯» of the bar: what the order's row offers, for the chosen one. */
const barMenu = computed(() => {
  const section = selectedSection.value;
  const id = selectedId.value;
  if (section) {
    return [
      [
        {
          label: "Subir la sección",
          icon: "i-tabler-chevron-up",
          onSelect: () => stepSection(section.id, -1),
        },
        {
          label: "Bajar la sección",
          icon: "i-tabler-chevron-down",
          onSelect: () => stepSection(section.id, 1),
        },
      ],
      [
        {
          label: "Quitar con sus elementos",
          icon: "i-tabler-trash",
          color: "error" as const,
          onSelect: () => removeSection(section),
        },
      ],
    ];
  }
  if (!id)
    return [];
  return [
    [
      {
        label: "Subir",
        icon: "i-tabler-chevron-up",
        disabled: flatIds.value[0] === id,
        onSelect: () => step(id, -1),
      },
      {
        label: "Bajar",
        icon: "i-tabler-chevron-down",
        disabled: flatIds.value.at(-1) === id,
        onSelect: () => step(id, 1),
      },
    ],
    [
      {
        label: "Quitar",
        icon: "i-tabler-trash",
        color: "error" as const,
        onSelect: () => removeItem(id),
      },
    ],
  ];
});
</script>

<template>
  <div
    class="page-scroll culto-page relative"
    @scroll.passive="updateSelectedPart"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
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
    <div class="w-full max-w-[120rem] mx-auto px-4 py-4 flex flex-col gap-5">
      <!-- The service, in one line (NN/g: visual hierarchy, proximity): its
        name, edited in place, with the list of services beside it; when it
        is (date, time, part of the day) in one button; its main action and
        its menu. On a phone, in rows that fit its width (no sideways
        scrolling): the name; when, with the menu; messages and sharing side
        by side; and the main action across, the largest target. Every
        action keeps its label (icons alone are guessed).
        On a computer it is the page's fixed bar, always in sight, in place
        of Acapela's (which goes up with the page): the logo, which goes to
        the home page, then the service, with room for its whole name, and
        its actions. Moved to the body, so nothing in the page holds it. -->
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
          <div class="title-edit flex w-full min-w-0 items-center gap-1 lg:w-auto lg:min-w-40 lg:flex-1" data-guia="culto-nombre">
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
          <!-- The church, beside the service: its theme always in sight. -->
          <CultoChurchChip
            class="lg:order-1"
            compact
            data-guia="culto-iglesia"
            @open="showTheme = true"
          />
          <div class="flex w-full min-w-0 items-center gap-2 lg:contents">
            <UPopover v-model:open="dateOpen">
              <UButton
                color="neutral"
                variant="outline"
                :size="isLarge ? 'lg' : 'xl'"
                class="min-w-0 max-lg:flex-1 lg:order-2"
                :ui="{ label: 'lg:max-xl:sr-only' }"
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
            <UDropdownMenu :items="cultoMenu">
              <UButton
                color="neutral"
                variant="outline"
                :size="isLarge ? 'lg' : 'xl'"
                class="lg:order-5"
                icon="i-tabler-dots"
                aria-label="Más opciones del culto"
                data-guia="culto-menu"
              />
            </UDropdownMenu>
          </div>
          <div class="grid w-full grid-cols-2 gap-2 lg:contents" data-culto-actions>
            <UButton
              v-if="isLarge"
              color="neutral"
              variant="outline"
              size="lg"
              square
              class="lg:order-4"
              icon="i-tabler-letter-case"
              aria-label="Apariencia: tamaño de letra y tema"
              title="Apariencia"
              aria-haspopup="dialog"
              @click="fontSidebarOpen = !fontSidebarOpen"
            />
            <UButton
              color="neutral"
              variant="outline"
              :size="isLarge ? 'lg' : 'xl'"
              class="justify-center lg:order-3"
              :ui="{ label: 'lg:max-[90rem]:sr-only' }"
              icon="i-tabler-message-2"
              :label="current?.messages?.length ? `Mensajes (${current.messages.length})` : 'Mensajes'"
              data-guia="culto-mensajes"
              @click="showMessages = true"
            />
            <UButton
              color="neutral"
              variant="outline"
              :size="isLarge ? 'lg' : 'xl'"
              class="justify-center lg:order-3"
              :ui="{ label: 'lg:max-[90rem]:sr-only' }"
              icon="i-tabler-users"
              label="Compartir"
              title="Compartir con la congregación: un enlace para seguir el culto en el teléfono"
              data-guia="culto-compartir"
              @click="showShare = true"
            />
            <UButton
              to="/culto/vivo"
              :size="isLarge ? 'lg' : 'xl'"
              :icon="liveSince ? 'i-tabler-broadcast' : 'i-tabler-player-play-filled'"
              :label="liveSince ? 'Volver al culto en vivo' : 'Iniciar culto'"
              class="col-span-2 justify-center lg:order-6 lg:ms-1"
              data-guia="culto-iniciar"
              :disabled="!totalScreens"
            />
          </div>
        </header>
      </Teleport>

      <CultoChurchInvite @open="showTheme = true" />

      <!-- The service at a glance: a strip of thumbnails, one per element
        (components/culto/service-strip.vue). -->
      <CultoServiceStrip
        v-if="items.length"
        v-model:blocks="dragBlocks"
        :add-items="addMenu(null)"
        :selected-id="selectedSection ? null : selectedId"
        :name="stripName"
        data-guia="culto-mapa"
        @choose="choose"
        @grid="showGrid = true"
        @moved="commitDrag"
      />

      <div
        ref="editorGrid"
        class="grid grid-cols-[minmax(0,1fr)] gap-5 items-start"
        :style="editorColumns"
        data-editor-grid
      >
        <!-- Order -->
        <CultoPanel
          title="Orden del culto"
          icon="i-tabler-list-numbers"
          :body-class="orderCompact ? 'flex flex-col gap-3 p-2' : 'flex flex-col gap-3 p-3'"
          :compact="orderCompact"
          class="c-order"
          :class="{ 'c-order--compact': orderCompact }"
          data-guia="culto-orden"
        >
          <template v-if="isLarge" #actions>
            <UButton
              color="neutral"
              variant="soft"
              size="md"
              square
              :class="orderCompact ? 'size-full min-h-12 justify-center rounded-t-panel rounded-b-none' : '-my-1'"
              :ui="{ leadingIcon: 'size-5' }"
              :icon="orderCompact ? 'i-tabler-layout-sidebar-left-expand' : 'i-tabler-layout-sidebar-left-collapse'"
              :aria-label="orderCompact ? 'Mostrar el orden completo' : 'Encoger el orden'"
              :title="orderCompact ? 'Mostrar el orden completo' : 'Encoger el orden: solo los íconos, más lugar para lo demás'"
              :aria-pressed="orderCompact"
              data-order-compact
              @click="orderCompact = !orderCompact"
            />
          </template>
          <template v-if="items.length" #meta>
            {{ items.length }} {{ items.length === 1 ? 'elemento' : 'elementos' }} · {{ totalScreens }} {{ totalScreens === 1 ? 'pantalla' : 'pantallas' }}<template v-if="hymnCount">
              · {{ hymnCount }} {{ hymnCount === 1 ? 'himno' : 'himnos' }}
            </template>
          </template>
          <p v-if="!items.length && !orderCompact" class="text-sm opacity-70">
            Todavía no hay nada. Empieza por un himno o una pantalla de bienvenida.
          </p>
          <!-- What the template left to fill in, each one a step away. -->
          <CultoPendingList v-if="!orderCompact" :items="items" @choose="choosePending" />
          <!-- Blocks: an element on its own or a section with its elements.
            Each level is dragged by its own handle. -->
          <VueDraggable
            v-model="dragBlocks"
            tag="ol"
            class="flex flex-col gap-1.5"
            handle=".block-handle"
            :group="ORDER_GROUP"
            :animation="150"
            :force-fallback="true"
            ghost-class="drag-ghost"
            chosen-class="drag-chosen"
            @end="commitDrag"
          >
            <li
              v-for="(block, bi) in dragBlocks"
              :key="block.key"
              class="order-li relative scroll-mt-28 scroll-mb-6"
              :data-item-id="block.kind === 'item' ? block.entry.item.id : undefined"
            >
              <!-- «+» under it: inserts right after this block. -->
              <CultoInsertLine
                v-if="(bi < dragBlocks.length - 1 || (block.kind === 'item' && block.entry.item.id === selectedId && !selectedSection))"
                :on="block.kind === 'item' && block.entry.item.id === selectedId && !selectedSection"
                :items="addMenu(block.kind === 'item' ? { after: block.entry.item.id } : { after: block.items.at(-1)!.entry.item.id, loose: true })"
                :label="`Insertar después de «${block.kind === 'item' ? spokenLabel(block.entry) : block.section.title}»`"
                :compact="orderCompact"
              />
              <CultoOrderRow
                v-if="block.kind === 'item'"
                :entry="block.entry"
                :selected="block.entry.item.id === selectedId && !selectedSection"
                :can-up="flatIds[0] !== block.entry.item.id"
                :can-down="flatIds.at(-1) !== block.entry.item.id"
                handle="block-handle"
                :compact="orderCompact"
                :flash="flashId === block.entry.item.id"
                :messages="messagesByItem[block.entry.item.id] ?? 0"
                @choose="choose(block.entry.item.id)"
                @step="d => step(block.entry.item.id, d)"
              />
              <!-- A section: its elements in one container, in its colour. -->
              <section
                v-else
                class="section-box flex flex-col gap-1.5 rounded-item p-1.5"
                :class="[`moment--${momentTone(block.section.moment)}`, { 'section-box--on': selectedSectionId === block.section.id }]"
                :aria-label="`Sección ${block.section.title}`"
              >
                <div class="flex items-center gap-1 ps-0.5 pe-1">
                  <span class="block-handle self-stretch flex items-center ps-1.5 cursor-grab touch-none opacity-50 hover:opacity-100" aria-hidden="true" title="Arrastrar la sección">
                    <UIcon name="i-tabler-grip-vertical" class="size-5" />
                  </span>
                  <UButton
                    v-if="orderCompact"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    square
                    icon="i-tabler-stack-2"
                    class="text-(--m-label)"
                    :aria-current="selectedSectionId === block.section.id ? 'true' : undefined"
                    :aria-label="`Sección ${block.section.title}, ${block.items.length} ${block.items.length === 1 ? 'elemento' : 'elementos'}`"
                    :title="block.section.title"
                    @click="chooseSection(block.section)"
                  />
                  <button
                    v-else
                    type="button"
                    class="flex-1 min-w-0 flex items-baseline gap-2 py-1.5 ps-1 text-start"
                    :aria-current="selectedSectionId === block.section.id ? 'true' : undefined"
                    @click="chooseSection(block.section)"
                  >
                    <span class="text-sm font-bold uppercase tracking-wider text-(--m-label) truncate">{{ block.section.title }}</span>
                    <span class="text-xs text-muted shrink-0">{{ block.items.length }} {{ block.items.length === 1 ? 'elemento' : 'elementos' }}</span>
                  </button>
                  <template v-if="selectedSectionId === block.section.id && !orderCompact">
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      square
                      icon="i-tabler-chevron-up"
                      :disabled="dragBlocks[0] === block"
                      :aria-label="`Subir la sección ${block.section.title}`"
                      :data-section-move="block.section.id"
                      data-move="up"
                      @click="stepSection(block.section.id, -1)"
                    />
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      square
                      icon="i-tabler-chevron-down"
                      :disabled="dragBlocks.at(-1) === block"
                      :aria-label="`Bajar la sección ${block.section.title}`"
                      :data-section-move="block.section.id"
                      data-move="down"
                      @click="stepSection(block.section.id, 1)"
                    />
                  </template>
                </div>
                <VueDraggable
                  v-model="block.items"
                  tag="ol"
                  class="flex flex-col gap-1.5 min-h-2"
                  handle=".item-handle"
                  :group="SECTION_GROUP"
                  :empty-insert-threshold="24"
                  :animation="150"
                  :force-fallback="true"
                  ghost-class="drag-ghost"
                  chosen-class="drag-chosen"
                  @end="commitDrag"
                >
                  <li
                    v-for="({ entry }, ei) in block.items"
                    :key="entry.item.id"
                    class="order-li relative scroll-mt-28 scroll-mb-6"
                    :data-item-id="entry.item.id"
                  >
                    <CultoInsertLine
                      v-if="(ei < block.items.length - 1 || (entry.item.id === selectedId && !selectedSection))"
                      :on="entry.item.id === selectedId && !selectedSection"
                      :items="addMenu({ after: entry.item.id })"
                      :label="`Insertar en ${block.section.title} después de «${spokenLabel(entry)}»`"
                      :compact="orderCompact"
                    />
                    <CultoOrderRow
                      :entry="entry"
                      :selected="entry.item.id === selectedId && !selectedSection"
                      :can-up="true"
                      :can-down="true"
                      handle="item-handle"
                      :compact="orderCompact"
                      :flash="flashId === entry.item.id"
                      :messages="messagesByItem[entry.item.id] ?? 0"
                      @choose="choose(entry.item.id)"
                      @step="d => step(entry.item.id, d)"
                    />
                  </li>
                </VueDraggable>
                <CultoAddGrid :items="sectionMenu(block.section)" :label="`Añadir a ${block.section.title}`" :content="{ align: 'start' }">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    icon="i-tabler-plus"
                    class="self-start text-(--m-label)"
                    :square="orderCompact"
                    :label="orderCompact ? undefined : `Añadir a ${block.section.title}`"
                    :aria-label="`Añadir a ${block.section.title}`"
                    :title="orderCompact ? `Añadir a ${block.section.title}` : undefined"
                  />
                </CultoAddGrid>
              </section>
            </li>
          </VueDraggable>
          <p class="sr-only" aria-live="polite">
            {{ announcement }}
          </p>
          <template #footer>
            <!-- Shrunk, everything that can be added in one menu. -->
            <div v-if="orderCompact" class="flex" data-guia="culto-agregar">
              <CultoAddGrid :items="addMenu(null)" label="Agregar al final del orden" :content="{ side: 'right', align: 'end' }">
                <UButton
                  color="neutral"
                  variant="soft"
                  icon="i-tabler-plus"
                  label="Opciones"
                  class="w-full flex-col justify-center gap-0.5 rounded-t-none rounded-b-panel px-2 py-3 text-xs"
                  :ui="{ leadingIcon: 'size-5' }"
                  :loading="!!importing"
                  aria-label="Agregar: opciones"
                  :title="importing || 'Agregar al final del orden'"
                  data-add-options
                />
              </CultoAddGrid>
            </div>
            <div v-else class="flex flex-col gap-2" data-guia="culto-agregar">
              <span class="text-xs font-bold text-muted">Agregar</span>
              <div class="flex flex-wrap gap-2">
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-tabler-music"
                  label="Himno"
                  @click="pickHymnFor(null)"
                />
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-tabler-book"
                  label="Lectura"
                  @click="addReading"
                />
                <CultoAddGrid :items="screenMenu" label="Agregar una pantalla" :content="{ align: 'start' }">
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-tabler-presentation"
                    label="Pantalla"
                    trailing-icon="i-tabler-chevron-down"
                  />
                </CultoAddGrid>
                <CultoAddGrid :items="slidesMenu" label="Agregar diapositivas" :content="{ align: 'start' }">
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-tabler-slideshow"
                    label="Diapositivas"
                    trailing-icon="i-tabler-chevron-down"
                    :loading="!!importing"
                    data-add-slides
                  />
                </CultoAddGrid>
              </div>
              <p class="text-xs opacity-60">
                Lo nuevo se agrega al final del orden.
              </p>
              <p v-if="importing" class="text-xs opacity-80">
                {{ importing }}
              </p>
            </div>
            <input
              ref="slidesFile"
              type="file"
              accept="application/pdf,image/*,.md,.markdown,text/markdown,.html,.htm,text/html,.zip,application/zip"
              multiple
              class="hidden"
              @change="onSlidesFiles"
            >
          </template>
        </CultoPanel>

        <CultoResizeHandle
          v-if="isLarge && !orderCompact"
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
              ? 'flex flex-col gap-5 min-w-0 self-stretch scroll-mt-20'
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
            <!-- One under the other (phone, tablet): a small bar, held under the
            top bar while this element is in sight, to go between its screens
            and its settings; it lights the one in view (NN/g: sticky in-page
            links show where you are, and stay small). Both stay on the page,
            in one scroll: no tabs hiding one of them. -->
            <nav
              v-if="isLarge && !isWide"
              ref="selectedSwitch"
              class="selected-switch glass sticky z-20 -mb-2 grid grid-cols-2 gap-1 self-center rounded-full p-1"
              :class="{ 'selected-switch--stuck': switchStuck, 'selected-switch--top': !chromeVisible && !isLarge }"
              aria-label="Ir a los ajustes o a la vista previa"
              data-selected-switch
            >
              <UButton
                v-for="part in selectedParts"
                :key="part.id"
                :icon="part.icon"
                :label="part.label"
                :color="selectedPart === part.id ? 'primary' : 'neutral'"
                :variant="selectedPart === part.id ? 'soft' : 'ghost'"
                :aria-current="selectedPart === part.id ? 'location' : undefined"
                class="justify-center rounded-full px-4"
                @click="goToPart(part.id)"
              />
            </nav>
            <div
              ref="selectedGrid"
              :class="[
                phoneScreens ? 'flex flex-col gap-5' : 'grid grid-cols-[minmax(0,1fr)] gap-5 items-start',
                { 'culto-sheet__body min-h-0 flex-1 content-start overflow-y-auto overscroll-contain px-3 pt-3': !isLarge },
                // As tall as the order beside it: the preview, sticky, follows
                // the page down to its end, not only to the end of the settings.
                { 'flex-1 content-stretch': isWide },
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
                  <span class="font-semibold text-highlighted tabular-nums">Pantalla {{ miniScreen.index + 1 }} de {{ selected.screens.length }}</span>
                  <span class="text-muted">Así se ve. Toca para verlas todas.</span>
                </span>
              </button>
              <div
                v-show="isLarge || editorTab === 'settings' || selectedSection"
                ref="selectedSettings"
                class="min-w-0 rounded-panel p-4 bg-default shadow-card scroll-mt-[calc(var(--bar-top)+3.75rem)]"
                :class="{ 'order-3': isWide }"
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
                  @remove="removeItem(selected.item.id)"
                />
              </div>
              <CultoResizeHandle
                v-if="isWide"
                v-model="editorLayout.settingsWidth"
                label="Ancho de los ajustes"
                :min="SETTINGS_MIN"
                :max="settingsMax"
                :initial="SETTINGS_WIDTH"
                class="order-2"
                reverse
              />
              <!-- The screens (the preview), in the middle on a wide screen
              (before the settings by `order`; on a phone the settings come
              first), stay at the top while the settings beside them scroll;
              no taller than the window lets them be, so all of it stays in
              sight. -->
              <!-- Sticky right under the page's fixed bar (a sticky top counts
              from under the page box's padding, which is the bar's room). -->
              <div
                v-show="isLarge || (editorTab === 'screens' && !selectedSection)"
                ref="selectedScreens"
                class="flex flex-col gap-3 min-w-0 scroll-mt-[calc(var(--bar-top)+3.75rem)]"
                :class="{ 'flex-1': phoneScreens, 'order-1 sticky top-0 z-10 mx-auto w-full max-w-[max(24rem,calc((100dvh-22rem)*16/9))]': isWide }"
              >
                <p v-if="selected.status === 'error' && selected.all.length" class="rounded-item bg-warning/10 text-warning px-4 py-3 text-sm font-medium">
                  {{ selected.error }}
                </p>
                <CultoPanel
                  title="Pantallas"
                  icon="i-tabler-device-desktop"
                  :body-class="phoneScreens ? 'p-3 flex flex-1 flex-col' : 'p-3'"
                  :class="{ 'flex-1': phoneScreens }"
                  data-guia="culto-pantallas"
                >
                  <template #meta>
                    {{ looks.get(selected.item.id)?.label }}
                  </template>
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
                </CultoPanel>
              </div>
              <!-- Room under the last field, over the phone's own bar. -->
              <div v-if="!isLarge" class="h-[calc(env(safe-area-inset-bottom,0px)+1rem)]" aria-hidden="true" />
            </div>
          </section>
        </Teleport>
      </div>
    </div>

    <!-- The chosen one's bar is taller than the app menu it replaces: room
      for it under the last element. -->
    <div v-if="!isLarge && selected" class="h-16" aria-hidden="true" />

    <CultoThemeDialog v-model:open="showTheme" />
    <CultoMessagesDialog v-model:open="showMessages" :entries="entries" />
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
    <CultoScreensGrid
      v-model:open="showGrid"
      :entries="entries"
      :selected-id="selectedSection ? null : selectedId"
      :name="stripName"
      @choose="choose"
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
          v-if="!isLarge && selected && !editorOpen"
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
                  <template v-else>{{ selected.screens.length }} {{ selected.screens.length === 1 ? 'pantalla' : 'pantallas' }}</template>
                </span>
              </span>
              <UDropdownMenu :items="barMenu" :content="{ side: 'top', align: 'end' }">
                <UButton
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-tabler-dots"
                  aria-label="Más acciones"
                />
              </UDropdownMenu>
              <UButton
                color="neutral"
                variant="ghost"
                square
                icon="i-tabler-x"
                aria-label="Dejar de elegirlo"
                data-culto-bar-close
                @click="selectedId = null"
              />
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
/* The «+» under a row shows while the mouse is anywhere over the row. */
@media (hover: hover) {
  .order-li:hover > .insert-line {
    opacity: 1;
  }
}
/* The service's name, edited in place. With a mouse, being anywhere over it
   frames the name and brings «Editar»; on a touch screen the pencil is
   always there. While typing, only the frame. */
.title-edit__input {
  transition: box-shadow 120ms ease;
}
@media (hover: hover) {
  .title-edit__button {
    opacity: 0;
    transition: opacity 120ms ease;
  }
  .title-edit:hover .title-edit__button,
  .title-edit__button:focus-visible {
    opacity: 1;
  }
  .title-edit:hover .title-edit__input {
    box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  }
}
.title-edit .title-edit__input:focus {
  box-shadow: inset 0 0 0 2px var(--ui-primary);
}
.title-edit:has(.title-edit__input:focus) .title-edit__button {
  visibility: hidden;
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

/* A section of the service: its elements on a tint of its family. */
.section-box {
  background: color-mix(in oklab, var(--m-seg) 12%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--m-seg) 30%, transparent);
}
.section-box--on {
  box-shadow: inset 0 0 0 1.5px var(--ui-primary);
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
/* The names over the service's map: sections and lone elements, small. */
.map-label {
  font-size: 0.56rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  line-height: 1.2;
  text-transform: uppercase;
}
/* A passage keeps its letters as written: «Ap 3:2-5», not «AP 3:2-5». */
.map-label--ref {
  font-size: 0.6rem;
  letter-spacing: 0.02em;
  text-transform: none;
}
/* Computer: the page's own fixed bar (4rem) is the top bar, and it stays:
   the page starts 1rem under it. */
@media (min-width: 1024px) {
  .culto-page {
    --bar-top: 5rem;
  }
}
.selected-switch {
  /* Under the floating top bar (a sticky top counts from under the page's
     padding, which is the bar's room); at the very top while it is away. */
  top: 4px;
  width: min(20rem, 100%);
  transition:
    top 250ms ease-in-out,
    width 250ms ease-in-out;
}
/* The chosen one's own view (phone, tablet held upright): its bar under
   the phone's status bar. */
.culto-sheet__head {
  padding-top: calc(env(safe-area-inset-top, 0px) + 0.5rem);
}
.culto-sheet__body {
  scrollbar-width: none;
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
.selected-switch--top {
  top: calc(env(safe-area-inset-top, 0px) + var(--float-gap) - var(--bar-top));
}
.selected-switch--stuck {
  width: 100%;
}
@media (prefers-reduced-motion: reduce) {
  .selected-switch {
    transition: none;
  }
}
</style>
