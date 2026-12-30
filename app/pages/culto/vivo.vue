<script lang="ts" setup>
import type { DropdownMenuItem } from "@nuxt/ui";

import { createReusableTemplate, StorageSerializers } from "@vueuse/core";

import type { ShortcutGroup } from "~/components/app/shortcuts-help.vue";
import type { InsertWhere } from "~/components/culto/insert-dialog.vue";
import type { ProjectorMessage, ProjectorState } from "~/composables/use-projector-channel";
import type { Screen } from "~/utils/culto/screens";
import type { CultoItem, MessageKind, ScreenMessage, ScreenTransition } from "~~/lib/culto";

import { QUICK_POSITION_KEY } from "~/composables/use-project-hymn";
import { PROJECTOR_WINDOW_NAME } from "~/composables/use-projector-channel";
import { cultoWhen } from "~/stores/culto";
import { SCALE_MAX, SCALE_MIN, SCALE_STEP } from "~/stores/presentation";
import { resolveLook } from "~/utils/culto/look";
import { momentTone, plainCase, rowTitle } from "~/utils/culto/moment";
import { endRoom, followRemote, pairRemote, publishNow, publishPrivate, qrSvg, remoteUrl, roomUrl } from "~/utils/culto/relay";
import { withMarks, wordAtPoint } from "~/utils/culto/screens";
import { blocksOf } from "~/utils/culto/sections";
import { DEFAULT_MOTION, DEFAULT_TRANSITIONS, MESSAGE_KIND_LABELS, PROJECTION_FONTS } from "~~/lib/culto";

// The live console of a service: every screen of every element in order,
// so → goes from the last verse of a hymn to the next reading without
// looking for anything. The projector window (or this screen in full
// screen) shows only the live screen. Anything can be inserted while live.
//
// It is the only projection console. /culto/vivo projects the service being
// prepared; /culto/vivo?libre the free projection ("Proyectar himno": hymns
// one after the other, no service prepared), which says so on top and can
// be saved as a service. N and P go to the next and previous hymn there.
definePageMeta({ bare: true });

const route = useRoute();
const router = useRouter();
const culto = useCultoStore();
const songStore = useSongStore();
const songbookStore = useSongbookStore();
const presentation = usePresentationStore();
const bible = useBibleStore();
const { current, quickCulto } = storeToRefs(culto);
const { songs } = storeToRefs(songStore);
const { show: toast } = useUndoToast();

/** The free projection instead of the prepared service. */
const quick = computed(() => route.query.libre !== undefined);
const liveCulto = computed(() => (quick.value
  ? quickCulto.value
  : current.value));
useHead(() => ({
  title: quick.value
    ? "Proyección libre"
    : "Culto en vivo",
  // What is scrolled to (the tour, the keyboard) stops under the pinned header.
  htmlAttrs: { class: "max-md:scroll-pt-28" },
}));

const items = computed<CultoItem[]>(() => liveCulto.value?.items ?? []);
const { entries, flat } = useCultoScreens(items);

/** The order on the right, with its sections as headings. */
const orderBlocks = computed(() => blocksOf(
  entries.value.map((entry, index) => ({
    id: entry.item.id,
    sectionId: entry.item.sectionId,
    entry,
    index,
  })),
  liveCulto.value?.sections,
));

// ------------------------------------------------------------ position
// Kept as "element + screen", not as a number: inserting or re-flowing
// before it must not move what is on screen. One for the service and one
// for the free projection, so going from one to the other keeps both.
type Position = { itemId: string; key: string } | null;
// With a null start, VueUse cannot guess the type and would keep the text
// «[object Object]»: coming back from the editor would start over.
const servicePosition = useSessionStorage<Position>("cultoLivePosition2", null, { serializer: StorageSerializers.object });
const quickPosition = useSessionStorage<Position>(QUICK_POSITION_KEY, null, { serializer: StorageSerializers.object });
const position = computed<Position>({
  get: () => (quick.value
    ? quickPosition
    : servicePosition).value,
  set: (value) => {
    (quick.value
      ? quickPosition
      : servicePosition).value = value;
  },
});
const black = ref(false);
/** The church's logo instead of the live screen (L). */
const showLogo = ref(false);
/**
 * What the congregation sees: the content, black or the logo, one at a time
 * (one selector instead of two toggles: they are states of the same thing).
 */
type ProjectorMode = "content" | "black" | "logo";
const projectorMode = computed<ProjectorMode>({
  get: () => (black.value
    ? "black"
    : showLogo.value
      ? "logo"
      : "content"),
  set: (mode) => {
    black.value = mode === "black";
    showLogo.value = mode === "logo";
  },
});
const projectorModes: { value: ProjectorMode; label: string; icon: string; key?: string }[] = [
  { value: "content", label: "Contenido", icon: "i-tabler-device-tv" },
  {
    value: "black",
    label: "Negro",
    icon: "i-tabler-screen-share-off",
    key: "B",
  },
  {
    value: "logo",
    label: "Logo",
    icon: "i-tabler-building-church",
    key: "L",
  },
];
/** After something inserted "now", where to come back to. */
const returnTo = ref<{ itemId: string; key: string; afterItemId: string } | null>(null);
/** What stays on the projector after «Aplicar al pasar», until moving on. */
const frozen = ref<{ itemId: string; screen: Screen | null; key: string } | null>(null);

// While the element in position has no screens yet (inserted a moment ago,
// still being measured), the previous screen stays.
let lastLive = { itemId: "", key: "" };
const liveIndex = computed(() => {
  const list = flat.value;
  if (!list.length)
    return -1;
  const pos = position.value;
  if (!pos)
    return 0;
  const sameItem = list.filter(s => s.itemId === pos.itemId);
  // An empty key: its first screen (just inserted).
  const exact = pos.key
    ? list.findIndex(s => s.itemId === pos.itemId && s.screenKey === pos.key)
    : list.indexOf(sameItem[0]!);
  // Otherwise the element got fewer screens (re-flow, hidden): its last one.
  const found = exact >= 0
    ? exact
    : sameItem.length
      ? list.indexOf(sameItem.at(-1)!)
      : list.findIndex(s => s.itemId === lastLive.itemId && s.screenKey === lastLive.key);
  const index = Math.max(0, found);
  lastLive = { itemId: list[index]!.itemId, key: list[index]!.screenKey };
  return index;
});
const live = computed(() => flat.value[liveIndex.value] ?? null);
const liveEntry = computed(() => entries.value.find(e => e.item.id === live.value?.itemId) ?? null);

// The order keeps the element on air in view: going forward it scrolls down
// so the one on air and the one after it show, going back it scrolls up.
// Only the order's own list scrolls (on a computer); never the page.
const orderNav = useTemplateRef<HTMLElement>("orderNav");
function keepInView(smooth: boolean) {
  const id = live.value?.itemId;
  if (!id)
    return;
  const box = orderNav.value?.parentElement;
  const row = orderNav.value?.querySelector<HTMLElement>(`[data-order-item="${CSS.escape(id)}"]`);
  if (!box || !row || box.scrollHeight <= box.clientHeight)
    return;
  const b = box.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  // A row's room on each side: the neighbour stays visible too.
  const margin = Math.min(r.height * 1.5, b.height / 3);
  const delta = r.top < b.top + margin
    ? r.top - b.top - margin
    : r.bottom > b.bottom - margin
      ? r.bottom - b.bottom + margin
      : 0;
  if (delta) {
    box.scrollBy({
      top: delta,
      behavior: !smooth || window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
}
watch(() => live.value?.itemId, () => {
  nextTick(() => keepInView(true));
}, { flush: "post", immediate: true });
/** The element's notes, and the screen's own (a Markdown slide's <!-- note -->). */
const liveNotes = computed(() => {
  const screen = live.value?.screen;
  return [
    liveEntry.value?.item.notes?.trim(),
    screen?.type === "page"
      ? screen.notes?.trim()
      : "",
  ].filter(Boolean).join("\n\n");
});
function goTo(index: number) {
  frozen.value = null;
  const target = flat.value[index];
  if (target)
    position.value = { itemId: target.itemId, key: target.screenKey };
}

/**
 * The screen that comes after `index`: the next one, except at the end of
 * an element inserted "now", which goes back to where the service was.
 */
function nextIndexOf(index: number): number {
  const list = flat.value;
  const back = returnTo.value;
  if (back && list[index]?.itemId === back.afterItemId && list[index + 1]?.itemId !== back.afterItemId) {
    const target = list.findIndex(s => s.itemId === back.itemId && s.screenKey === back.key);
    if (target >= 0)
      return target;
  }
  return index + 1;
}

/** The live element's screens, with their place in the service (for the strip). */
const liveStrip = computed(() => {
  const id = live.value?.itemId;
  return flat.value.map((s, at) => ({ s, at })).filter(x => x.s.itemId === id);
});

/** The next screens in the order they will be shown. */
const upcoming = computed(() => {
  const list: { s: (typeof flat.value)[number]; at: number }[] = [];
  let i = liveIndex.value;
  const pending = frozen.value?.itemId;
  if (pending) {
    const first = flat.value.findIndex(s => s.itemId === pending);
    if (first >= 0) {
      list.push({ s: flat.value[first]!, at: first });
      i = first;
    }
  }
  while (list.length < 4) {
    const n = nextIndexOf(i);
    const s = flat.value[n];
    if (!s || list.some(x => x.at === n))
      break;
    list.push({ s, at: n });
    i = n;
  }
  return list;
});

/** What → shows next: the first of `upcoming`. */
const nextUp = computed(() => upcoming.value[0] ?? null);
const nextAt = computed(() => nextUp.value?.at ?? -1);

/** «Siguiente»'s card: what comes (its tile tells the kind), its name and its screens. */
const nextCard = computed(() => {
  const n = nextUp.value;
  const entry = n && entries.value[n.s.itemIndex];
  if (!n || !entry)
    return null;
  return {
    item: entry.item,
    title: plainCase(rowTitle(entry)),
    same: n.s.itemId === live.value?.itemId,
    at: n.s.index + 1,
    count: entry.screens.length,
  };
});

function next() {
  if (showLogo.value) {
    showLogo.value = false;
    return;
  }
  // After «Aplicar al pasar»: the corrected element, from its start.
  if (frozen.value) {
    const itemId = frozen.value.itemId;
    frozen.value = null;
    position.value = { itemId, key: "" };
    return;
  }
  const target = nextIndexOf(liveIndex.value);
  const back = returnTo.value;
  if (back && flat.value[liveIndex.value]?.itemId === back.afterItemId && flat.value[target]?.itemId !== back.afterItemId)
    returnTo.value = null;
  goTo(target);
}
/** «Anterior»'s card: the screen ← goes back to. */
const prevCard = computed(() => {
  const s = flat.value[liveIndex.value - 1];
  const entry = s && entries.value[s.itemIndex];
  if (!s || !entry)
    return null;
  return {
    screen: s.screen,
    item: entry.item,
    title: plainCase(rowTitle(entry)),
    place: entry.screens.length === 1
      ? "1 diapositiva"
      : `Diapositiva ${s.index + 1} de ${entry.screens.length}`,
  };
});
function prev() {
  goTo(liveIndex.value - 1);
}
/** The n-th screen (from 1) of the element on air; nothing if it has fewer. */
function goToScreenOfLive(n: number) {
  const id = live.value?.itemId;
  if (!id)
    return;
  const first = flat.value.findIndex(s => s.itemId === id);
  const target = flat.value[first + n - 1];
  if (first >= 0 && target?.itemId === id)
    goTo(first + n - 1);
}

function goToItem(itemId: string) {
  goTo(flat.value.findIndex(s => s.itemId === itemId));
}

// ------------------------------------------------------------ inserting

const showInsert = ref(false);
const showGoTo = ref(false);
const showHelp = ref(false);

function insert(item: CultoItem, where: InsertWhere) {
  const list = items.value;
  const currentItemIndex = list.findIndex(i => i.id === live.value?.itemId);
  const index = where === "end" || currentItemIndex < 0
    ? list.length
    : currentItemIndex + 1;
  if (where === "now" && live.value) {
    // Come back to the screen that came next, inside the current element
    // or after it.
    const after = flat.value[liveIndex.value + 1];
    returnTo.value = after
      ? { itemId: after.itemId, key: after.screenKey, afterItemId: item.id }
      : null;
  }
  // Inserted during a section (the Lord's supper), it belongs to it.
  const liveSection = list[currentItemIndex]?.sectionId;
  if (where !== "end" && liveSection)
    item.sectionId = liveSection;
  culto.addItem(item, index, liveCulto.value?.id);
  if (where === "now") {
    position.value = { itemId: item.id, key: "" };
  }
  else {
    toast(where === "end"
      ? "Se agregó al final del culto."
      : "Se agregó después de este elemento.");
  }
}

/** The focus going to «Deshacer», outside the order's drawer, does not close it. */
function keepForUndo(e: Event) {
  const target = (e as CustomEvent<{ originalEvent: Event }>).detail.originalEvent.target;
  if (target instanceof Element && target.closest("[data-undo-toast]"))
    e.preventDefault();
}
/** Out of the order, on a phone (never what is on air); «Deshacer» puts it back. */
function removeFromOrder(itemId: string) {
  const index = items.value.findIndex(i => i.id === itemId);
  const item = items.value[index];
  const entry = entries.value.find(e => e.item.id === itemId);
  const cultoId = liveCulto.value?.id;
  if (!item || !entry || itemId === live.value?.itemId)
    return;
  culto.removeItem(itemId, cultoId);
  toast(`Se quitó «${plainCase(rowTitle(entry))}».`, {
    label: "Deshacer",
    run: () => culto.addItem(item, index, cultoId),
  }, 8000);
}

// ------------------------------------------------------------ listening
/**
 * A passage said during the service, on the screen. In the element on air,
 * the next one or the same section (the sermon's own slide), the console
 * goes there; anywhere else it is a detour: it shows and → comes back to
 * where the service was, also after several passages one after another.
 */
function showPassage(label: string, at: number, versionId?: string) {
  projectorMode.value = "content";
  // The reading on air in another version: the same element, on the same screen.
  const reading = liveEntry.value?.item;
  if (at < 0 && versionId && reading?.kind === "reading" && liveEntry.value?.label === label) {
    const before = reading.versionId;
    culto.updateItem(reading.id, { versionId }, liveCulto.value?.id);
    toast(`${label}: ${bible.versions.find(v => v.id === versionId)?.label ?? versionId}.`, {
      label: "Deshacer",
      run: () => culto.updateItem(reading.id, { versionId: before }, liveCulto.value?.id),
    });
    return;
  }
  const target = flat.value[at];
  const here = live.value;
  const section = liveEntry.value?.item.sectionId;
  if (target && here && (target.itemId === here.itemId || target.itemIndex === here.itemIndex + 1 || (section && entries.value[target.itemIndex]?.item.sectionId === section)))
    return goTo(at);
  const detour = returnTo.value && returnTo.value.afterItemId === here?.itemId
    ? returnTo.value
    : null;
  if (!target) {
    const item = culto.newReading(label, versionId ?? bible.currentId, { inserted: true });
    insert(item, "now");
    if (detour)
      returnTo.value = { ...detour, afterItemId: item.id };
    return;
  }
  const after = flat.value[liveIndex.value + 1];
  returnTo.value = detour
    ? { ...detour, afterItemId: target.itemId }
    : after
      ? { itemId: after.itemId, key: after.screenKey, afterItemId: target.itemId }
      : null;
  goTo(at);
}
/** Another passage in the place of the reading on air: the same element, from its first screen. */
function correctReading(label: string, versionId?: string) {
  const item = liveEntry.value?.item;
  if (item?.kind !== "reading")
    return;
  const { id, reference, versionId: version } = item;
  const cultoId = liveCulto.value?.id;
  const before = position.value;
  culto.updateItem(id, {
    reference: label,
    ...(versionId
      ? { versionId }
      : {}),
  }, cultoId);
  position.value = { itemId: id, key: "" };
  toast(`Cita corregida: ${label}.`, {
    label: "Deshacer",
    run: () => {
      culto.updateItem(id, { reference, versionId: version }, cultoId);
      if (live.value?.itemId === id)
        position.value = before;
    },
  }, 8000);
}
const listening = useSpokenPassages({
  flat,
  liveIndex,
  liveEntry,
  goTo,
  versionAt: (index) => {
    const item = entries.value[flat.value[index]?.itemIndex ?? -1]?.item;
    return item?.kind === "reading"
      ? item.versionId || bible.currentId
      : null;
  },
  show: showPassage,
  correct: correctReading,
});
const { status: listenStatus, error: listenError, heard: listenHeard, offers: listenOffers, devices: listenDevices, settings: listenSettings } = listening;
// It listens from the moment the service is launched, unless whoever leads
// stopped it in this service: then, coming back to the console leaves it so.
const listenStoppedIn = useLocalStorage("culto-escuchar-detenido", "");
const confirmingStop = ref(false);
function startListening() {
  listenStoppedIn.value = "";
  listening.start();
}
function stopListening() {
  confirmingStop.value = false;
  listenStoppedIn.value = liveCulto.value?.id ?? "";
  listening.stop();
}
/** Stopping is asked first: one key or a slip would leave the service without it. */
function askToStop() {
  if (listenStatus.value === "error")
    stopListening();
  else
    confirmingStop.value = true;
}
/** Enter, right after the key, does not stop it. */
function focusKeepListening(e: Event) {
  e.preventDefault();
  (e.target as HTMLElement).querySelector<HTMLElement>("[data-listen-keep]")?.focus();
}
function toggleListening() {
  if (listenStatus.value === "off")
    startListening();
  else
    askToStop();
}
onMounted(() => {
  // The free projection is a few hymns, not a service.
  whenever(() => !quick.value && liveCulto.value?.id, (id) => {
    if (listening.supported && listenStatus.value === "off" && listenStoppedIn.value !== id)
      listening.start();
  }, { immediate: true, once: true });
});

function insertHymn(songId: number) {
  if (quick.value) {
    // The free projection is just the hymns in the order they were shown.
    const item = culto.projectQuick(songbookStore.currentId, songId);
    returnTo.value = null;
    position.value = { itemId: item.id, key: "" };
    return;
  }
  insert(culto.newHymn(songbookStore.currentId, songId, { inserted: true }), "now");
}

/** Free projection: the hymn after or before the one on screen (N, P). */
const liveHymn = computed(() => {
  const item = liveEntry.value?.item;
  return item?.kind === "hymn" && item.songbookId === songbookStore.currentId
    ? item
    : null;
});
function stepHymn(step: number) {
  const id = (liveHymn.value?.songId ?? 0) + step;
  if (quick.value && liveHymn.value && id >= 1 && id <= songs.value.length)
    insertHymn(id);
}

// ------------------------------------------------------------ text size

const liveScale = computed(() => {
  const screen = live.value?.screen;
  return screen && screen.type !== "image"
    ? screen.scale
    : 1;
});
function changeScale(delta: number) {
  const item = liveEntry.value?.item;
  if (!item)
    return;
  const value = Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, liveScale.value + delta)) * 10) / 10;
  if (item.kind === "hymn" && item.scale === undefined)
    presentation.setScale(item.songId, value);
  else
    culto.updateItem(item.id, { scale: value }, liveCulto.value?.id);
}

// ------------------------------------------------------------ projector

// The church's logo screen, on and off with L (before starting, between parts).
const logoScreen = computed<Screen>(() => ({
  type: "page",
  layout: "logo",
  eyebrow: "",
  title: culto.theme.churchName,
  reference: "",
  html: "",
  footer: "",
  counter: "",
  scale: 1,
  mediaId: culto.theme.logoId,
  look: resolveLook(culto.theme),
}));
const onAirBase = computed(() => showLogo.value
  ? logoScreen.value
  : frozen.value
    ? frozen.value.screen
    : live.value?.screen ?? null);

// ------------------------------------------------------------ highlighting
// «Resaltar» (H): the operator touches a word on the screen on air and the
// room sees it under a marker's stroke (again: it goes). Only for this
// screen: the next one comes clean. Another click of the same slide
// (<v-click>, «@2») keeps them.
/** Off for now: no button and no key. `true` brings «Resaltar» back whole. */
const OFFERS_HIGHLIGHT: boolean = false;
const highlighting = ref(false);
const marks = ref<string[]>([]);
const onAir = computed(() => {
  const screen = withMarks(onAirBase.value, marks.value);
  // The reading that «Escuchar» follows: what is read of it, in colour.
  return screen?.type === "page" && listening.readWords.value && !frozen.value && !showLogo.value
    ? { ...screen, read: listening.readWords.value }
    : screen;
});
function toggleMark(word: string) {
  const w = word.toLocaleLowerCase("es");
  marks.value = marks.value.includes(w)
    ? marks.value.filter(m => m !== w)
    : [...marks.value, w];
}

// The transition of each change: the element's own, or the theme's between
// its screens or when a new element begins; the logo, a short fade.
const onAirKey = computed(() => (showLogo.value
  ? "logo"
  : frozen.value
    ? frozen.value.key
    : live.value
      ? `${live.value.itemId}:${live.value.screenKey}`
      : ""));
const onAirTransition = ref<ScreenTransition>(DEFAULT_TRANSITIONS.screen);
let lastItemId = "";
let lastWasLogo = false;
watch(onAirKey, (key) => {
  const itemId = live.value?.itemId ?? "";
  const own = liveEntry.value?.item.transition;
  const theme = culto.theme.transitions ?? DEFAULT_TRANSITIONS;
  onAirTransition.value = key === "logo" || lastWasLogo
    ? { kind: "fade", speed: "fast" }
    : own ?? (itemId !== lastItemId
      ? theme.element
      : theme.screen);
  lastWasLogo = key === "logo";
  if (key !== "logo")
    lastItemId = itemId;
}, { flush: "sync", immediate: true });
/** How the texts come in and what the background does: the theme's, for every screen. */
const onAirMotion = computed(() => culto.theme.motion ?? DEFAULT_MOTION);
/** The operator asked for less motion: the console cuts (the projector does not). */
const reducedMotion = usePreferredReducedMotion();

// ------------------------------------------------------------ messages
// Alerts, notices, congratulations… over whatever is projected. Launched
// here (Mostrar, or written at once with M), or hung on an element of the
// order: they show by themselves when it goes on air. One at a time; each
// leaves after its time, or with «Quitar» (X).
const messages = computed<ScreenMessage[]>(() => liveCulto.value?.messages ?? []);
const messagesOpen = ref(false);
const onAirMessage = ref<{ id: string; key: string; startedAt: number } | null>(null);
let messageTimer: ReturnType<typeof setTimeout> | null = null;
let triggerTimers: ReturnType<typeof setTimeout>[] = [];

const themeFont = computed(() => PROJECTION_FONTS.find(f => f.id === culto.theme.font)?.css ?? "\"Inter\", sans-serif");
/** On air, with its current words (an edit shows at once). */
const liveMessage = computed<ProjectorMessage | null>(() => {
  const on = onAirMessage.value;
  const message = on && messages.value.find(m => m.id === on.id);
  return on && message
    ? {
        message,
        key: on.key,
        startedAt: on.startedAt,
        themeFont: themeFont.value,
      }
    : null;
});

function showMessage(id: string) {
  const message = messages.value.find(m => m.id === id);
  if (!message)
    return;
  if (messageTimer)
    clearTimeout(messageTimer);
  const startedAt = Date.now();
  onAirMessage.value = { id, key: `${id}:${startedAt}`, startedAt };
  messageTimer = message.duration > 0
    ? setTimeout(hideMessage, message.duration * 1000 + (message.kind === "countdown"
        ? 1000
        : 0))
    : null;
}
function hideMessage() {
  if (messageTimer)
    clearTimeout(messageTimer);
  messageTimer = null;
  onAirMessage.value = null;
}

// Hung on an element: shown when it goes on air (not on a reload).
watch(() => live.value?.itemId, (id, old) => {
  if (!id || id === old)
    return;
  triggerTimers.forEach(clearTimeout);
  triggerTimers = messages.value
    .filter(m => m.trigger?.itemId === id)
    .map(m => setTimeout(showMessage, (m.trigger?.delay ?? 0) * 1000, m.id));
});
onBeforeUnmount(() => {
  hideMessage();
  triggerTimers.forEach(clearTimeout);
});

const MESSAGE_ICONS: Record<MessageKind, string> = {
  alert: "i-tabler-alert-triangle",
  notice: "i-tabler-speakerphone",
  notification: "i-tabler-bell",
  congrats: "i-tabler-confetti",
  welcome: "i-tabler-heart-handshake",
  prayer: "i-tabler-pray",
  countdown: "i-tabler-clock",
  ticker: "i-tabler-news",
};
function messageLabel(m: ScreenMessage) {
  return m.kind === "countdown"
    ? `${m.title || MESSAGE_KIND_LABELS.countdown} · ${Math.round(m.duration / 60)} min`
    : [m.title, m.text].filter(Boolean).join(" · ") || MESSAGE_KIND_LABELS[m.kind];
}
function triggerLabel(m: ScreenMessage) {
  const entry = m.trigger && entries.value.find(e => e.item.id === m.trigger!.itemId);
  if (!entry)
    return "";
  return m.trigger!.delay
    ? `Con «${entry.label}», a los ${m.trigger!.delay} s`
    : `Con «${entry.label}»`;
}

const showMessageDialog = ref(false);
const editingMessage = ref<ScreenMessage | null>(null);
function newMessage() {
  editingMessage.value = null;
  showMessageDialog.value = true;
}
function editMessage(m: ScreenMessage) {
  editingMessage.value = m;
  showMessageDialog.value = true;
}
function saveMessage(m: ScreenMessage, show: boolean) {
  if (!liveCulto.value)
    return;
  culto.saveMessage(m, liveCulto.value.id);
  if (show)
    showMessage(m.id);
}
function removeMessage(id: string) {
  if (!liveCulto.value)
    return;
  if (onAirMessage.value?.id === id)
    hideMessage();
  const cultoId = liveCulto.value.id;
  const removed = culto.removeMessage(id, cultoId);
  if (removed) {
    toast("Se eliminó el mensaje.", {
      label: "Deshacer",
      run: () => culto.saveMessage(removed, cultoId),
    });
  }
}
const messageItems = computed(() => entries.value.map(e => ({ id: e.item.id, label: e.label })));

// ------------------------------------------------------------ correcting live
// Any element (a passage, a hymn, a screen's texts and look) is corrected
// right here (C, or the pencil in the order), over a copy until applied.
// On air, «Aplicar y mostrar» shows its first corrected screen at once;
// «Aplicar al pasar» keeps the screen the congregation sees until → (which
// then shows the corrected element from its start).
const fixingId = ref<string | null>(null);
const showFix = computed({
  get: () => !!fixingId.value,
  set: (value: boolean) => {
    if (!value)
      fixingId.value = null;
  },
});
const fixEntry = computed(() => entries.value.find(e => e.item.id === fixingId.value) ?? null);
/** Every element can be edited live, all that the editor has for it. */
function canFix(item: CultoItem | undefined) {
  return !!item;
}
const FIX_LABELS: Record<CultoItem["kind"], string> = {
  reading: "Corregir la cita",
  hymn: "Editar el himno",
  slides: "Editar las diapositivas",
  markdown: "Editar las diapositivas",
  screen: "Editar la pantalla",
};
/** What its pencil does: a passage is corrected, the rest edited. */
function fixLabel(item: CultoItem | undefined) {
  return FIX_LABELS[item?.kind ?? "screen"];
}
function fix(itemId: string | undefined) {
  if (itemId && canFix(entries.value.find(e => e.item.id === itemId)?.item))
    fixingId.value = itemId;
}
function applyFix(changes: Partial<CultoItem>, show: "now" | "later" | "none") {
  const item = fixEntry.value?.item;
  if (!item)
    return;
  const before = Object.fromEntries(Object.keys(changes).map(k => [k, (item as Record<string, unknown>)[k]])) as Partial<CultoItem>;
  if (show === "later")
    frozen.value = { itemId: item.id, screen: onAir.value, key: onAirKey.value };
  culto.updateItem(item.id, changes, liveCulto.value?.id);
  if (show === "now")
    position.value = { itemId: item.id, key: "" };
  const done = ({
    reading: "Se corrigió la cita",
    hymn: "Se cambió el himno",
    slides: "Se cambiaron las diapositivas",
    markdown: "Se cambiaron las diapositivas",
    screen: "Se actualizó la pantalla",
  } as const)[item.kind];
  toast(show === "later"
    ? `${done}: se verá al pasar.`
    : `${done}.`, {
    label: "Deshacer",
    run: () => culto.updateItem(item.id, before, liveCulto.value?.id),
  });
}

// ------------------------------------------------------------ phones
// The congregation's phones follow the service through its room on the
// relay: the program (again when it changes) and what is on air. Only a
// prepared service that was shared, or whose QR was shown, has a room.
const share = useProgramShare();
const roomCode = ref<string | null>(null);
/** Phones following, as the relay last said; null: not connected to it. */
const phones = ref<number | null>(null);
const showQr = ref(false);
/** The service's link to pass on (WhatsApp, copied, its QR). */
const showShare = ref(false);
/** A smart TV as the projector, following the room (/tv). */
const showTv = ref(false);
function openTv() {
  const c = liveCulto.value;
  if (!c || quick.value)
    return;
  if (!roomCode.value) {
    share.roomFor(c.id);
    syncRoom();
    publishProgramToRoom();
  }
  showTv.value = true;
}

function syncRoom() {
  const c = liveCulto.value;
  roomCode.value = c && !quick.value && share.hasRoom(c.id)
    ? share.roomFor(c.id).code
    : null;
}

/** Once ended, nothing more goes out (a late send would start it again). */
let serviceEnded = false;
async function publishProgramToRoom() {
  const c = liveCulto.value;
  if (!c || !roomCode.value || serviceEnded)
    return;
  try {
    const { encoded } = await share.build(c);
    const { room, listeners } = await share.publish(c.id, encoded, c.updatedAt);
    roomCode.value = room.code;
    phones.value = listeners;
    publishOnAir();
  }
  catch {
    phones.value = null;
  }
}

let onAirTimer: ReturnType<typeof setTimeout> | null = null;
function publishOnAir() {
  const c = liveCulto.value;
  if (!c || !roomCode.value || serviceEnded)
    return;
  if (onAirTimer)
    clearTimeout(onAirTimer);
  // A burst of → → → sends only where it stops.
  onAirTimer = setTimeout(() => {
    const shown = liveMessage.value;
    publishNow(share.roomFor(c.id), {
      itemId: showLogo.value
        ? ""
        : live.value?.itemId ?? "",
      key: onAirKey.value,
      index: live.value?.index ?? 0,
      black: black.value,
      qr: showQr.value,
      // The message over the screen reaches the phones too, while shown.
      ...(shown && !black.value
        ? {
            message: {
              kind: shown.message.kind,
              title: shown.message.title,
              text: shown.message.text,
              position: shown.message.position,
              size: shown.message.size,
              font: shown.message.font,
              animation: shown.message.animation,
              duration: shown.message.duration,
              key: shown.key,
              elapsed: Date.now() - shown.startedAt,
            },
          }
        : {}),
    })
      .then(n => (phones.value = n))
      .catch(() => (phones.value = null));
    publishRemoteState();
  }, 150);
}

watch([onAirKey, black, showQr], publishOnAir);
// A message shown, taken off or edited while on screen.
watch(() => JSON.stringify(liveMessage.value?.message ?? null) + (liveMessage.value?.key ?? ""), publishOnAir);
// The order changed during the service: the phones get it again.
watchDebounced(() => liveCulto.value?.updatedAt, publishProgramToRoom, { debounce: 1500 });
// Someone else's changes are seen on the next contact; keep the count fresh.
useIntervalFn(() => {
  if (roomCode.value)
    publishOnAir();
}, 30000);

function toggleQr() {
  const c = liveCulto.value;
  if (!c || quick.value)
    return;
  if (!showQr.value && !roomCode.value) {
    share.roomFor(c.id);
    syncRoom();
    publishProgramToRoom();
  }
  showQr.value = !showQr.value;
}
const qr = computed(() => showQr.value && roomCode.value
  ? {
      svg: qrSvg(roomUrl(roomCode.value)),
      url: roomUrl(roomCode.value).replace(/^https?:\/\//, ""),
    }
  : null);

// ------------------------------------------------------------ the remote
// The presenter's phone as a remote control («Mando»): paired with a key
// (a QR in a dialog here, never on the screen), it sends next, back, black,
// logo, QR or an element; it reads the notes of what is on air, encrypted.
const showRemote = ref(false);
const remoteKey = ref<string | null>(null);
const remoteSeenAt = ref(0);
const remoteFailed = ref(false);
const remoteClock = useNow({
  scheduler: cb => useIntervalFn(cb, 5000),
});
const remoteConnected = computed(() => remoteClock.value.getTime() - remoteSeenAt.value < 45000);
const remoteLink = computed(() => roomCode.value && remoteKey.value
  ? remoteUrl(roomCode.value, remoteKey.value)
  : "");

let stopRemote: (() => void) | null = null;
function listenRemote() {
  stopRemote?.();
  stopRemote = null;
  if (!roomCode.value || !remoteKey.value)
    return;
  stopRemote = followRemote(roomCode.value, {
    cmd: (cmd, itemId) => {
      remoteSeenAt.value = Date.now();
      if (cmd === "next")
        next();
      else if (cmd === "prev")
        prev();
      else if (cmd === "black")
        projectorMode.value = black.value ? "content" : "black";
      else if (cmd === "logo")
        projectorMode.value = showLogo.value ? "content" : "logo";
      else if (cmd === "content")
        projectorMode.value = "content";
      else if (cmd === "goto" && itemId)
        goToItem(itemId);
      else if (cmd === "qr")
        toggleQr();
      else if (cmd === "hello")
        publishRemoteState();
    },
  });
}
onBeforeUnmount(() => stopRemote?.());

/** Pairs the phone (again after the relay restarted) and listens to it. */
async function pairRemoteNow() {
  const c = liveCulto.value;
  if (!c || !remoteKey.value)
    return;
  try {
    await pairRemote(share.roomFor(c.id), remoteKey.value);
    remoteFailed.value = false;
    listenRemote();
    publishRemoteState();
  }
  catch {
    remoteFailed.value = true;
  }
}

async function openRemote(fresh = false) {
  const c = liveCulto.value;
  if (!c || quick.value)
    return;
  showRemote.value = true;
  if (!roomCode.value) {
    share.roomFor(c.id);
    syncRoom();
  }
  if (fresh || !share.roomFor(c.id).control)
    share.newControl(c.id);
  remoteKey.value = share.roomFor(c.id).control ?? null;
  remoteSeenAt.value = 0;
  await publishProgramToRoom();
  await pairRemoteNow();
}

function publishRemoteState() {
  const c = liveCulto.value;
  if (!c || !roomCode.value || !remoteKey.value)
    return;
  const itemId = live.value?.itemId ?? "";
  const item = entries.value.find(e => e.item.id === itemId)?.item;
  publishPrivate(share.roomFor(c.id), remoteKey.value, {
    itemId,
    notes: item?.id === live.value?.itemId
      ? liveNotes.value
      : item?.notes?.trim() ?? "",
    logo: showLogo.value,
    qr: showQr.value,
  }).catch(() => {});
}
watch([showLogo, showQr], publishRemoteState);

// ------------------------------------------------------------ the lectern
// SúperBiblia presenting the sermon: it shows screens of the «Sermón»
// section (see use-atril.ts).
const atril = useAtril({
  culto: () => liveCulto.value ?? null,
  enabled: () => !quick.value,
  entries,
  flat,
  roomCode,
  ensureRoom: async () => {
    const c = liveCulto.value;
    if (!c)
      return;
    if (!roomCode.value) {
      share.roomFor(c.id);
      syncRoom();
    }
    await publishProgramToRoom();
  },
  show: goTo,
});
const { connected: atrilConnected, paused: atrilPaused } = atril;

const liveState = computed<ProjectorState>(() => ({
  screen: onAir.value,
  black: black.value,
  key: onAirKey.value,
  transition: onAirTransition.value,
  motion: onAirMotion.value,
  message: liveMessage.value,
  qr: qr.value,
}));
const { connected, close: closeProjector } = useProjectorSender(liveState);

// In the Android app: the TV linked to the phone (Miracast, Smart View, HDMI)
// is a second screen with its own content; the projector goes there.
const secondScreen = useSecondScreen();
const isLarge = useMediaQuery("(min-width: 1024px)");
/** Wide enough (a tablet too) for the time and the order beside «Al aire»: the
 * page's `md:` classes and .live-fit change at the same width. */
const beside = useMediaQuery("(min-width: 768px)");

// From a tablet up, the order of the service beside the screen on air, with a
// line between them dragged to give one more room (as in the editor); kept
// on this device. The screen keeps the least its controls need.
const ASIDE_WIDTH = 320;
const ASIDE_MIN = 260;
const STAGE_MIN = 640;
const HANDLE = 20;
const vivoLayout = useLocalStorage("culto-vivo-layout", { asideWidth: ASIDE_WIDTH }, { mergeDefaults: true });
const vivoGrid = useTemplateRef<HTMLElement>("vivoGrid");
const { width: vivoWidth } = useElementSize(vivoGrid);
const asideMax = computed(() => Math.max(ASIDE_MIN, vivoWidth.value - 24 - HANDLE - STAGE_MIN));
const vivoColumns = computed(() => beside.value
  ? {
      gridTemplateColumns: `minmax(0,1fr) ${HANDLE}px ${Math.min(asideMax.value, Math.max(ASIDE_MIN, vivoLayout.value.asideWidth))}px`,
      columnGap: 0,
    }
  : undefined);
/** The projector's state, read aloud (the button shows it). */
const projectorStatus = computed(() => secondScreen.native
  ? (secondScreen.status.value.showing ? "Proyectando en el televisor" : "Sin televisor")
  : (connected.value ? "Proyector conectado" : "Sin proyector"));

/** The projector's button: opens it and, once connected, closes it. */
async function toggleProjector() {
  if (secondScreen.native) {
    if (secondScreen.status.value.showing) {
      await secondScreen.hide();
      return;
    }
    if (!secondScreen.status.value.available) {
      toast("No hay un televisor conectado. Conecta el teléfono al televisor con «Smart View», «Transmitir» o un cable HDMI y vuelve a intentarlo.", undefined, 8000);
      return;
    }
    try {
      await secondScreen.show();
    }
    catch {
      toast("No se pudo abrir el proyector en el televisor.", undefined, 6000);
    }
    return;
  }
  if (connected.value) {
    closeProjector();
    return;
  }
  const win = window.open("/projector", PROJECTOR_WINDOW_NAME, "popup,width=1280,height=720");
  if (!win)
    toast("El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio y vuelve a intentarlo.", undefined, 8000);
  else
    win.focus();
}

const liveWrapRef = shallowRef<HTMLElement | null>(null);
const { isFullscreen, toggle: toggleFullscreen, exit: exitFullscreen } = useFullscreen(liveWrapRef);
// The strip of the element's screens takes the whole width of the panel, and
// the one on air always stands right where the preview starts: the ones shown
// leave to the left and fade out at the edge, the next ones wait at the right.
const { width: liveWidth } = useElementSize(liveWrapRef);
const stripRef = useTemplateRef<HTMLElement>("stripRef");
// Room before the first and after the last (w-28), so each can stand there.
const stripRoom = computed(() => liveWidth.value
  ? {
      "paddingInlineStart": `calc((100% - ${liveWidth.value}px) / 2)`,
      "paddingInlineEnd": `calc((100% + ${liveWidth.value}px) / 2 - 7rem)`,
      // The fade ends before the one on air, however little room there is.
      "--fade-start": `min(2rem, calc((100% - ${liveWidth.value}px) / 2 - 4px))`,
    }
  : undefined);
const titlePlace = computed(() => beside.value && liveWidth.value
  ? { marginInlineStart: `calc((100% - ${liveWidth.value}px) / 2)`, width: `max(${liveWidth.value}px, 18rem)` }
  : undefined);
function followStrip(glide: boolean) {
  const box = stripRef.value;
  const on = box?.querySelector<HTMLElement>("[data-live-strip=on]");
  if (!box || !on || !stripRoom.value)
    return;
  const b = box.getBoundingClientRect();
  const r = on.getBoundingClientRect();
  const start = Number.parseFloat(getComputedStyle(box).paddingInlineStart);
  // It glides one step the same way forward and back; a longer way only
  // while the one on air shows whole, so it is never left out of sight.
  const left = r.left - b.left - start;
  const near = Math.abs(left) <= r.width * 1.5 || (r.left >= b.left && r.right <= b.right);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollBy({
    left,
    behavior: glide && near && !still
      ? "smooth"
      : "instant",
  });
}
watch([
  () => live.value?.itemId,
  liveIndex,
  () => liveStrip.value.length,
  stripRoom,
], (now, before) => {
  followStrip(now[0] === before[0] && now[3] === before[3]);
}, { flush: "post" });
useResizeObserver(stripRef, () => followStrip(false), { box: "border-box" });

// «Presentar aquí» on a phone or a tablet, with nothing over the screen: a
// tap on its right half goes on, on its left half goes back; a swipe to the
// left goes on, to the right back; a swipe down leaves. On entering, the
// phone turns to landscape where it can, and a line says how, for a moment.
const fullscreenHint = ref(false);
let hintTimer: ReturnType<typeof setTimeout> | undefined;
watch(isFullscreen, async (on) => {
  clearTimeout(hintTimer);
  fullscreenHint.value = on;
  if (on) {
    hintTimer = setTimeout(() => {
      fullscreenHint.value = false;
    }, 3500);
    // Not every browser lets a page turn the screen: then it stays as it is.
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape").catch(() => {});
  }
  else {
    screen.orientation?.unlock?.();
  }
});
onBeforeUnmount(() => clearTimeout(hintTimer));

const SWIPE_PX = 60;
let press: { x: number; y: number; id: number } | null = null;
/** «Resaltar»: the word touched on the screen on air, marked or unmarked. */
function onLiveClick(e: MouseEvent) {
  if (!highlighting.value || isFullscreen.value || black.value)
    return;
  const word = wordAtPoint(e.clientX, e.clientY);
  if (word)
    toggleMark(word);
}
function onLiveDown(e: PointerEvent) {
  if (!isFullscreen.value || !e.isPrimary)
    return;
  press = { x: e.clientX, y: e.clientY, id: e.pointerId };
}
function onLiveUp(e: PointerEvent) {
  const start = press;
  press = null;
  if (!isFullscreen.value || !start || start.id !== e.pointerId)
    return;
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  fullscreenHint.value = false;
  // Down, more than sideways: out of «Presentar aquí».
  if (dy > SWIPE_PX * 1.5 && dy > Math.abs(dx)) {
    exitFullscreen();
    return;
  }
  if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
    if (dx < 0)
      next();
    else
      prev();
    return;
  }
  // A tap: which half of the screen.
  if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
    const box = liveWrapRef.value?.getBoundingClientRect();
    if (box && e.clientX < box.left + box.width / 2)
      prev();
    else
      next();
  }
}

// ------------------------------------------------------------ clock

const now = useNow({
  scheduler: cb => useIntervalFn(cb, 1000),
});
const serviceStartedAt = useSessionStorage<number>("cultoLiveStartedAt", 0);
const quickStartedAt = useSessionStorage<number>("cultoLiveStartedAtLibre", 0);
const startedAt = computed<number>({
  get: () => (quick.value
    ? quickStartedAt
    : serviceStartedAt).value,
  set: (value) => {
    (quick.value
      ? quickStartedAt
      : serviceStartedAt).value = value;
  },
});
/** How long the message on air has left, for the operator. */
const messageLeft = computed(() => {
  const on = liveMessage.value;
  if (!on)
    return "";
  if (!on.message.duration)
    return "en pantalla";
  const left = Math.max(0, on.message.duration - Math.floor((now.value.getTime() - on.startedAt) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
});
const clock = computed(() => now.value.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }));
/** Time since the service started, as a stopwatch: 1:05:09, 05:09 under an hour. */
const elapsed = computed(() => {
  if (!startedAt.value)
    return "00:00";
  const total = Math.max(0, Math.floor((now.value.getTime() - startedAt.value) / 1000));
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor(total / 60) % 60).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return h
    ? `${h}:${mm}:${ss}`
    : `${mm}:${ss}`;
});
/**
 * The stopwatch from zero (opened early to test, the service starts now).
 * Putting the stopwatch back to zero is out of reach until the time is
 * touched (or pointed at, or reached with the keyboard): nobody does it by
 * accident in the middle of the service. The times move aside for it, and
 * back once it is done, the pointer leaves or, after a touch, by itself.
 */
const resetShown = ref(false);
const hideReset = useTimeoutFn(() => (resetShown.value = false), 5000, { immediate: false });
/** With a mouse, only while it is over the time. */
function pointAtTime(e: PointerEvent) {
  if (e.pointerType !== "mouse")
    return;
  hideReset.stop();
  resetShown.value = e.type === "pointerenter";
}
/** With a finger there is no pointing: a tap, and it hides by itself. */
function touchTime(e: MouseEvent) {
  if ((e as PointerEvent).pointerType === "mouse")
    return;
  resetShown.value = true;
  hideReset.start();
}
/** Reached with the keyboard; a press leaves the focus there too, and that is not it. */
function focusReset(e: FocusEvent) {
  if ((e.target as HTMLElement).matches(":focus-visible"))
    resetShown.value = true;
}
function restartElapsed() {
  hideReset.stop();
  resetShown.value = false;
  startedAt.value = Date.now();
}

/** The name of what is on air; a hymn's number is already on its tile. */
const onAirName = computed(() => {
  const entry = liveEntry.value;
  return entry && plainCase(rowTitle(entry));
});
const airFixLabel = computed(() => liveEntry.value?.item.kind === "reading"
  ? "Corregir cita"
  : "Editar");
/** «EN VIVO» and how many follow it: in the header and in the bar on a phone. */
const [DefineStatus, Status] = createReusableTemplate();
const [DefineOrder, Order] = createReusableTemplate();
const [DefineEndService, EndService] = createReusableTemplate();
/** On a phone, the order in its drawer. */
const orderOpen = ref(false);
watch(orderOpen, async (isOpen) => {
  if (!isOpen)
    return;
  await nextTick();
  requestAnimationFrame(() => keepInView(false));
});
const orderTitle = computed(() => quick.value
  ? "Proyectados"
  : "Orden del culto");
const orderPlace = computed(() => `${(live.value?.itemIndex ?? 0) + 1} de ${entries.value.length}`);
const followers = computed(() => phones.value === 1
  ? "1 teléfono siguiendo el culto"
  : `${phones.value} teléfonos siguiendo el culto`);
/** «Opciones»: in the header and in that bar. */
/** The time of day and the stopwatch, shared by a computer and a phone. */
const [DefineTimes, Times] = createReusableTemplate();
const [DefineOptions, Options] = createReusableTemplate();

// ------------------------------------------------------------ keyboard

const dialogOpen = computed(() => showInsert.value || showGoTo.value || showHelp.value || showFix.value || showMessageDialog.value || showRemote.value || atril.open.value || showShare.value || showTv.value || messagesOpen.value);
function blocked(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
  return typing || dialogOpen.value || e.ctrlKey || e.metaKey || e.altKey;
}
function keys(list: string[], run: () => void) {
  onKeyStroke(list, (e) => {
    if (blocked(e))
      return;
    e.preventDefault();
    run();
  }, { dedupe: true });
}

keys([
  "ArrowRight",
  "ArrowDown",
  "PageDown",
  " ",
], next);
keys(["ArrowLeft", "ArrowUp", "PageUp"], prev);
keys(["Home"], () => goTo(0));
// 1 to 9: that screen of the element on air (a hymn's third stanza, a
// sermon's fifth slide), without going through the others.
for (let n = 1; n <= 9; n++) {
  keys([
    String(n),
  ], () => goToScreenOfLive(n));
}
keys(["End"], () => goTo(flat.value.length - 1));
keys(["b", "B", "."], () => (projectorMode.value = black.value
  ? "content"
  : "black"));
keys(["i", "I"], () => (showInsert.value = true));
keys(["l", "L"], () => (projectorMode.value = showLogo.value
  ? "content"
  : "logo"));
keys(["g", "G"], () => (showGoTo.value = true));
keys(["n", "N"], () => stepHymn(1));
keys(["p", "P"], () => stepHymn(-1));
keys(["+", "="], () => changeScale(SCALE_STEP));
keys(["-", "_"], () => changeScale(-SCALE_STEP));
keys(["f", "F"], () => toggleFullscreen());
keys(["?"], () => (showHelp.value = true));

// A control with a state says it with its icon first (another drawing, not
// only another colour) and its text; no dot apart (NN/g, «State-Switch
// Controls»).
const projectorIcon = computed(() => secondScreen.native
  ? "i-tabler-cast"
  : (connected.value ? "i-tabler-device-desktop-check" : "i-tabler-device-desktop-share"));
const remoteIcon = computed(() => remoteConnected.value ? "i-tabler-device-mobile-check" : "i-tabler-device-mobile-cog");

// The header keeps what the service needs at hand (the projector, inserting);
// the rest is in «Opciones», in groups, the same on a phone.
/** A smart TV following the room, on the web: the app already sends the projector to the TV. */
const offersTv = computed(() => !quick.value && !secondScreen.native);
/** Not a computer: its shortcuts are not offered (as .kbd-hint does). */
const touch = useMediaQuery("(hover: none) and (pointer: coarse), not all and (min-width: 64rem)");
const optionItems = computed<DropdownMenuItem[][]>(() => {
  const project: DropdownMenuItem[] = [
    {
      "label": "Presentar aquí",
      "icon": "i-tabler-maximize",
      "kbds": ["F"],
      "data-present-here": "",
      "onSelect": () => toggleFullscreen(),
    },
  ];
  if (offersTv.value) {
    project.unshift({
      "label": "En un televisor",
      "icon": "i-tabler-device-tv",
      "data-tv-button": "",
      "onSelect": () => openTv(),
    });
  }

  project.push({
    "label": messages.value.length
      ? `Mensajes (${messages.value.length})`
      : "Mensajes",
    "icon": "i-tabler-message-2",
    "data-messages-button": "",
    "onSelect": () => (messagesOpen.value = true),
  });

  const congregation: DropdownMenuItem[] = [];
  const leading: DropdownMenuItem[] = [];
  if (!quick.value) {
    congregation.push(
      {
        label: showQr.value ? "Quitar el código QR" : "Mostrar el código QR",
        icon: "i-tabler-qrcode",
        kbds: ["Q"],
        onSelect: () => toggleQr(),
      },
      {
        "label": "Compartir el enlace",
        "icon": "i-tabler-share",
        "data-share-button": "",
        "onSelect": () => (showShare.value = true),
      },
    );
    leading.push(
      {
        "label": remoteConnected.value ? "Mando conectado" : "Mando en el teléfono",
        "icon": remoteIcon.value,
        "data-remote-button": "",
        "onSelect": () => openRemote(),
      },
      {
        "label": atrilConnected.value
          ? (atrilPaused.value ? "SúperBiblia, en pausa" : "SúperBiblia conectado")
          : "Conectar con SúperBiblia",
        "icon": "i-tabler-presentation",
        "data-atril-button": "",
        "onSelect": () => atril.openAtril(),
      },
    );
  }
  // Said here, next to what it affects: without the room server the phones
  // follow the service, but not what is on air.
  if (roomCode.value && phones.value === null)
    congregation.push({ label: "Teléfonos sin conexión", icon: "i-tabler-wifi-off", disabled: true });
  if (listening.supported) {
    leading.push({
      "label": listenStatus.value === "off"
        ? "Escuchar las citas"
        : "Dejar de escuchar",
      "icon": "i-tabler-ear",
      "kbds": ["E"],
      "data-listen-button": "",
      "onSelect": () => toggleListening(),
    });
  }
  return [
    project,
    congregation,
    leading,
    touch.value
      ? []
      : [
          {
            label: "Atajos de teclado",
            icon: "i-tabler-keyboard",
            kbds: ["?"],
            onSelect: () => (showHelp.value = true),
          },
        ],
  ].filter(group => group.length);
});
keys(["c", "C"], () => fix(live.value?.itemId));
keys(["m", "M"], newMessage);
keys(["x", "X"], hideMessage);
keys(["q", "Q"], toggleQr);
if (listening.supported) {
  keys(["e", "E"], toggleListening);
  keys(["v", "V"], () => {
    const first = listenOffers.value[0];
    if (first)
      listening.show(first);
  });
}
if (OFFERS_HIGHLIGHT)
  keys(["h", "H"], () => (highlighting.value = !highlighting.value));
onKeyStroke("Escape", () => {
  highlighting.value = false;
});
// Another screen comes clean (another click of the same slide does not).
watch(() => onAirKey.value.replace(/@\d+$/, ""), () => {
  marks.value = [];
});

const serviceShortcuts: ShortcutGroup[] = [
  {
    title: "Avanzar",
    items: [
      {
        keys: ["→", "Espacio"],
        label: "Siguiente pantalla (también el control remoto)",
      },
      {
        keys: ["←"],
        label: "Pantalla anterior",
      },
      {
        keys: ["Inicio", "Fin"],
        label: "Primera / última pantalla del culto",
      },
      {
        keys: ["1…9"],
        label: "Esa pantalla de lo que está al aire (la estrofa, la diapositiva)",
      },
    ],
  },
  {
    title: "Insertar",
    items: [
      {
        keys: ["I"],
        label: "Insertar un himno, una cita o un texto",
      },
      {
        keys: ["G"],
        label: "Proyectar ahora un himno por número",
      },
      {
        keys: ["C"],
        label: "Editar lo que está en el proyector (la cita, el himno, la pantalla…)",
      },
      ...(listening.supported
        ? [
            {
              keys: ["E"],
              label: "Escuchar las citas que se anuncian / dejar de escuchar",
            },
            {
              keys: ["V"],
              label: "Mostrar la cita que se acaba de escuchar",
            },
          ]
        : []),
    ],
  },
  {
    title: "Pantalla",
    items: [
      ...(OFFERS_HIGHLIGHT
        ? [
            {
              keys: ["H"],
              label: "Resaltar: tocar una palabra de lo que está al aire la marca en la pantalla",
            },
          ]
        : []),
      {
        keys: ["B"],
        label: "Pantalla en negro / volver",
      },
      {
        keys: ["L"],
        label: "Logo de la iglesia / volver",
      },
      {
        keys: ["M"],
        label: "Escribir un mensaje sobre la pantalla",
      },
      {
        keys: ["X"],
        label: "Quitar el mensaje que está en pantalla",
      },
      {
        keys: ["Q"],
        label: "Código QR para seguir el culto en el teléfono / quitarlo",
      },
      {
        keys: ["+", "−"],
        label: "Agrandar / achicar el texto de este elemento",
      },
      {
        keys: ["F"],
        label: "Presentar en esta pantalla",
      },
      {
        keys: ["?"],
        label: "Ver estos atajos",
      },
    ],
  },
];
const shortcutGroups = computed<ShortcutGroup[]>(() => (quick.value
  ? [
      serviceShortcuts[0]!,
      {
        title: "Himnos",
        items: [
          {
            keys: ["N", "P"],
            label: "Himno siguiente / anterior",
          },
          {
            keys: ["G"],
            label: "Proyectar un himno por número",
          },
          {
            keys: ["I"],
            label: "Insertar un himno, una cita o un texto",
          },
        ],
      },
      serviceShortcuts[2]!,
    ]
  : serviceShortcuts));

// The first time here, how to lead the service live (see
// utils/guide-tours.ts). While it is on, its keys are the only ones: ← →
// move the tour, not the screens (see use-guide.ts).
onMounted(() => useGuide().autoStart("vivo"));

onMounted(() => {
  songStore.getSongs();
  if (!bible.loaded)
    bible.refresh();
  // Warm up the Bible (the worker, the book index, the open version) while
  // nothing is happening, so the first reading inserted live, typed or
  // picked, does not pay for it on a slow phone.
  const warm = () => {
    bible.predict("jn").catch(() => {});
    bible.passage("Juan 1:1").catch(() => {});
  };
  if ("requestIdleCallback" in window)
    requestIdleCallback(warm, { timeout: 3000 });
  else
    setTimeout(warm, 1500);
  if (!startedAt.value)
    startedAt.value = Date.now();
  syncRoom();
  publishProgramToRoom();
  // A phone paired before (this service, this computer) keeps working.
  const c = liveCulto.value;
  if (c && !quick.value && share.hasRoom(c.id) && share.roomFor(c.id).control) {
    remoteKey.value = share.roomFor(c.id).control ?? null;
    pairRemoteNow();
  }
  atril.resume();
});

function leave() {
  if (window.history.state?.back)
    router.back();
  else
    navigateTo("/cantar");
}

function endService() {
  const wasQuick = quick.value;
  // The phones following it and the remote are told: they show the end.
  const c = liveCulto.value;
  if (c && roomCode.value && !wasQuick) {
    serviceEnded = true;
    if (onAirTimer)
      clearTimeout(onAirTimer);
    endRoom(share.roomFor(c.id)).catch(() => {});
  }
  // Launched again, it listens again.
  listenStoppedIn.value = "";
  position.value = null;
  startedAt.value = 0;
  returnTo.value = null;
  if (wasQuick)
    leave();
  else
    navigateTo("/culto");
}

/** The free projection becomes a service and the console stays on it. */
function saveAsService() {
  const at = quickPosition.value;
  const since = quickStartedAt.value;
  const saved = culto.saveQuick();
  if (!saved)
    return;
  servicePosition.value = at;
  serviceStartedAt.value = since || Date.now();
  quickPosition.value = null;
  quickStartedAt.value = 0;
  router.replace({ path: "/culto/vivo" });
  toast(`Guardado como el culto «${saved.title}». Puedes editarlo en Culto.`);
}
</script>

<template>
  <div class="relative min-h-dvh md:h-dvh md:overflow-hidden flex flex-col bg-muted text-default">
    <DefineStatus>
      <!-- One tag: red is «on air» here, as the edge of what is projected;
        green is left to what is connected (the projector). -->
      <UBadge
        color="error"
        variant="soft"
        size="sm"
        class="h-5.5 shrink-0 gap-1.5 whitespace-nowrap rounded-full px-2 text-[0.6875rem] font-semibold tracking-wide"
        :title="phones ? `En vivo · ${followers}` : undefined"
      >
        <span class="size-1.5 rounded-full bg-error animate-pulse" aria-hidden="true" />
        <!-- Capitals sit high in their line: a pixel down centres them. -->
        <span class="relative top-px">EN VIVO</span>
        <span
          v-if="phones"
          class="relative top-px tabular-nums tracking-normal text-highlighted"
          role="status"
          data-phones
        >
          <span aria-hidden="true">· {{ phones }}</span>
          <span class="sr-only">{{ followers }}</span>
        </span>
      </UBadge>
    </DefineStatus>
    <!-- The time of day and how long the service has gone on: in its panel on
      a computer, in a card over «Al aire» on a phone. -->
    <DefineTimes>
      <!-- The stopwatch takes what the time leaves: past the hour it has
        three parts, and they fit at the panel's narrowest too. -->
      <!-- On a phone, one short line: each time beside its label. -->
      <div
        class="flex items-center"
        data-times
        @click="touchTime"
        @pointerenter="pointAtTime"
        @pointerleave="pointAtTime"
      >
        <div class="flex min-w-0 flex-1 divide-x divide-muted">
          <div class="flex min-w-0 grow flex-col gap-1 px-3 max-md:flex-row max-md:items-center max-md:justify-center max-md:gap-2 @min-[18rem]:px-4">
            <span class="text-[0.7rem] font-bold uppercase tracking-wider text-muted max-md:text-[0.65rem] max-md:leading-none">Ahora</span>
            <span class="text-base font-semibold md:text-2xl md:@min-[18rem]:text-[1.75rem] tabular-nums leading-none">{{ clock }}</span>
          </div>
          <div class="flex min-w-0 grow flex-col gap-1 px-3 max-md:flex-row max-md:items-center max-md:justify-center max-md:gap-2 @min-[18rem]:px-4">
            <span class="text-[0.7rem] font-bold uppercase tracking-wider text-muted max-md:text-[0.65rem] max-md:leading-none">Transcurrido</span>
            <span class="text-base font-semibold md:text-2xl md:@min-[18rem]:text-[1.75rem] tabular-nums leading-none" role="timer" aria-label="Tiempo transcurrido del culto">{{ elapsed }}</span>
          </div>
        </div>
        <!-- Its room opens from nothing, and the times give way to it. A
          circle; on a phone the finger has more than what is drawn. -->
        <div
          class="-my-3.5 flex shrink-0 items-center overflow-hidden py-2 transition-[width,opacity] duration-300 ease-out motion-reduce:transition-none"
          :class="resetShown ? 'w-10 opacity-100' : 'pointer-events-none w-0 opacity-0'"
        >
          <UButton
            color="neutral"
            variant="soft"
            size="xs"
            square
            icon="i-tabler-restore"
            class="relative size-7 shrink-0 justify-center rounded-full p-0 after:absolute after:-inset-2"
            aria-label="Poner el cronómetro en cero"
            title="Poner el cronómetro en cero"
            data-reset-time
            @focus="focusReset"
            @blur="resetShown = false"
            @click.stop="restartElapsed"
          />
        </div>
      </div>
    </DefineTimes>
    <!-- The order of the service: a panel beside «Al aire», or on a phone a
      drawer from its button. -->
    <DefineOrder>
      <nav
        ref="orderNav"
        v-scroll-fade.parent
        aria-label="Orden del culto"
        class="flex flex-col gap-1"
      >
        <template v-for="block in orderBlocks" :key="block.kind === 'item' ? block.item.id : `s:${block.section.id}`">
          <!-- A section: a band in its colour, as in the editor, with its
               name inside. It adds no indent, so numbers, tiles and titles
               stay aligned with the rest of the order. -->
          <div :class="block.kind === 'section' ? ['order-band my-0.5 flex flex-col gap-1 rounded-item py-1', `moment--${momentTone(block.section.moment)}`] : 'contents'">
            <p v-if="block.kind === 'section'" class="px-2.5 pt-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-(--m-label)">
              {{ block.section.title }}
            </p>
            <CultoSwipeRow
              v-for="{ entry, index: i } in (block.kind === 'item' ? [block.item] : block.items)"
              :key="entry.item.id"
              class="order-fix-row group"
              :label="plainCase(rowTitle(entry))"
              :disabled="beside || entry.item.id === live?.itemId"
              @remove="removeFromOrder(entry.item.id)"
            >
              <button
                type="button"
                class="w-full flex items-start gap-2 rounded-item px-2.5 py-2 text-start text-sm"
                :class="[
                  entry.item.id === live?.itemId ? 'bg-primary/15 font-semibold' : 'hover:bg-elevated',
                  i < (live?.itemIndex ?? 0) ? 'opacity-55' : '',
                  canFix(entry.item) ? 'pe-9' : '',
                ]"
                :aria-current="entry.item.id === live?.itemId ? 'step' : undefined"
                :data-order-item="entry.item.id"
                :disabled="!entry.screens.length"
                @click="orderOpen = false; goToItem(entry.item.id)"
              >
                <!-- As wide as the longest number of this order, no more. -->
                <span class="shrink-0 text-end text-xs leading-10 tabular-nums opacity-60" :style="{ width: `${String(entries.length).length}ch` }">{{ i + 1 }}</span>
                <CultoMomentTile :item="entry.item" />
                <!-- Its title, cut to one line, and below how many slides it
                  has: two lines as tall as the tile. What was added during
                  the service says so there too. -->
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate leading-5" :title="plainCase(rowTitle(entry))" data-order-title>{{ plainCase(rowTitle(entry)) }}</span>
                  <span class="flex flex-wrap items-center gap-x-2 text-xs font-normal leading-5 tabular-nums text-muted">
                    <span
                      v-if="entry.status === 'error'"
                      class="flex items-center gap-1 text-warning"
                      :title="entry.error"
                      data-order-count
                    >
                      <UIcon name="i-tabler-alert-triangle" class="size-4 shrink-0" aria-hidden="true" />
                      No disponible
                    </span>
                    <span v-else data-order-count>{{ entry.screens.length === 1 ? '1 diapositiva' : `${entry.screens.length} diapositivas` }}</span>
                    <UBadge
                      v-if="entry.item.inserted && !quick"
                      color="primary"
                      variant="soft"
                      size="sm"
                      class="py-0 leading-4"
                      title="Se agregó durante el culto"
                      data-order-added
                    >
                      Agregado
                    </UBadge>
                  </span>
                </span>
              </button>
              <UButton
                v-if="canFix(entry.item)"
                color="neutral"
                variant="soft"
                size="xs"
                square
                icon="i-tabler-pencil"
                class="order-fix absolute end-1.5 top-4"
                :aria-label="`${fixLabel(entry.item)}: ${entry.label}`"
                :title="fixLabel(entry.item)"
                @click="orderOpen = false; fix(entry.item.id)"
              />
            </CultoSwipeRow>
          </div>
        </template>
      </nav>
    </DefineOrder>
    <DefineEndService>
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-tabler-player-stop"
        :label="quick ? 'Terminar la proyección' : 'Terminar el culto'"
        class="-mx-2"
        @click="orderOpen = false; endService()"
      />
    </DefineEndService>
    <DefineOptions>
      <UDropdownMenu
        :items="optionItems"
        :ui="{ itemTrailingKbds: 'kbd-hint' }"
        :content="{ align: 'end', sideOffset: 6 }"
      >
        <UButton
          color="neutral"
          variant="outline"
          size="lg"
          icon="i-tabler-dots"
          class="shrink-0 max-lg:size-9 max-lg:justify-center max-lg:p-0"
          aria-label="Opciones"
          data-options-button
          data-guia="vivo-opciones"
        >
          <span class="max-lg:hidden">Opciones</span>
        </UButton>
      </UDropdownMenu>
    </DefineOptions>
    <!-- The header in groups (NN/g: proximity and common region; visibility
      of system status next to the control it belongs to):
      1. in the free projection, the way back;
      2. what is projected: the service's name and date, with its state (EN
         VIVO and how many follow it);
      3. the projection: the projector or TV, with its state on the button;
      4. on a computer, what is connected: the remote and SúperBiblia;
      5. the actions: editing the service, «Insertar», and the rest in
         «Opciones».
      A service has it all on one line, its name at the start and the actions
      at the end: on a tablet all but «Insertar» are icons, on a phone all are.
      On a computer the groups flow in one bar; from 1440 px, always one
      line: a long name or date is cut before a button goes to another.
      It stays at the top, whole, while the page scrolls under it: this
      console is used live. -->
    <header class="sticky top-0 z-40 md:static flex flex-wrap items-center gap-2 max-sm:gap-x-1.5 ps-3 pe-[max(0px,calc(0.75rem-(100vw-100%)))] pb-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] bg-default border-b border-default min-[90rem]:flex-nowrap min-[90rem]:whitespace-nowrap">
      <!-- The way back, on its own line but on a computer. A service has
        none: its editor is a function, with the others on the right. -->
      <div v-if="quick" class="flex w-full items-center lg:contents">
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          icon="i-tabler-arrow-left"
          label="Volver"
          @click="leave"
        />
      </div>
      <!-- What is being projected, in words: the service or the free projection. -->
      <div class="flex min-w-0 items-start gap-2 lg:contents" :class="quick ? 'w-full' : 'flex-1'">
        <div class="min-w-0 flex-1 flex flex-col leading-tight lg:flex-none min-[90rem]:shrink">
          <!-- Its state, over its name: the name has the whole line. -->
          <div class="flex pb-1">
            <Status />
          </div>
          <h1 class="text-lg font-bold truncate" :class="{ 'max-sm:text-base': !quick }">
            {{ quick ? 'Proyección libre' : (liveCulto?.title ?? 'Culto') }}
          </h1>
          <span class="text-xs text-muted truncate">
            {{ quick ? 'Himnos sueltos, sin culto preparado' : (liveCulto ? cultoWhen(liveCulto) : 'Culto preparado') }}
          </span>
        </div>
        <UButton
          v-if="quick && items.length"
          color="neutral"
          variant="soft"
          size="lg"
          icon="i-tabler-device-floppy"
          aria-label="Guardar como culto"
          @click="saveAsService"
        >
          <span class="max-sm:hidden">Guardar como culto</span>
        </UButton>
      </div>
      <span class="hidden flex-1 lg:block" />
      <!-- The projection: the button says its state (its icon, its
        colour and its text), so state and control are one thing. In the Android app the
        projector is the TV linked to the phone; taking it away is in a menu,
        never one tap away in the middle of the service. -->
      <div
        class="flex min-w-0 items-center gap-2 max-sm:gap-1.5"
        :class="quick ? 'max-lg:w-full' : 'max-lg:shrink-0'"
        role="group"
        aria-label="Proyección"
      >
        <span class="sr-only" role="status">{{ projectorStatus }}</span>
        <UDropdownMenu
          v-if="secondScreen.native && secondScreen.status.value.showing"
          :items="[[{ label: 'Quitar del televisor', icon: 'i-tabler-cast-off', color: 'error', onSelect: () => secondScreen.hide() }]]"
        >
          <UButton
            color="success"
            variant="soft"
            size="lg"
            icon="i-tabler-cast"
            trailing-icon="i-tabler-chevron-down"
            class="min-w-0 text-highlighted"
            :ui="{ leadingIcon: 'text-success' }"
            data-guia="vivo-proyector"
          >
            <span :class="{ 'max-lg:sr-only': !quick }">En el televisor</span>
          </UButton>
        </UDropdownMenu>
        <UButton
          v-else
          :color="connected ? 'success' : 'neutral'"
          :variant="connected ? 'soft' : 'outline'"
          size="lg"
          :icon="projectorIcon"
          class="min-w-0"
          :class="[connected ? 'text-highlighted' : '', quick ? 'max-sm:px-2.5' : 'max-lg:size-9 max-lg:justify-center max-lg:p-0']"
          :ui="{ leadingIcon: connected ? 'text-success' : '' }"
          :title="secondScreen.native
            ? (secondScreen.status.value.available ? `Proyectar en ${secondScreen.status.value.name}` : 'Conecta el teléfono a un televisor')
            : (connected ? 'Proyector conectado: tócalo para cerrar su ventana' : 'Abrir la ventana del proyector')"
          data-guia="vivo-proyector"
          @click="toggleProjector"
        >
          <!-- But on a computer, its icon and its colour say it. -->
          <span class="truncate" :class="{ 'max-lg:sr-only': !quick }">
            <template v-if="secondScreen.native">Al televisor</template>
            <template v-else-if="connected">Proyector<span class="max-sm:sr-only"> conectado</span></template>
            <template v-else>Abrir proyector</template>
          </span>
        </UButton>
        <template v-if="quick && !isLarge">
          <span class="flex-1" />
          <Options />
        </template>
      </div>
      <!-- On a computer, who else is in the service: shown once they are. -->
      <div
        v-if="isLarge && !quick"
        class="flex items-center gap-2 empty:hidden"
        role="group"
        aria-label="Conectados"
      >
        <UButton
          v-if="remoteConnected"
          color="success"
          variant="soft"
          size="lg"
          :icon="remoteIcon"
          label="Mando"
          class="text-highlighted"
          :ui="{ leadingIcon: 'text-success' }"
          title="Mando conectado: el teléfono de quien dirige pasa las pantallas"
          data-remote-on
          @click="openRemote()"
        />
        <UButton
          v-if="atrilConnected"
          :color="atrilPaused ? 'warning' : 'success'"
          variant="soft"
          size="lg"
          :icon="atrilPaused ? 'i-tabler-player-pause' : 'i-tabler-presentation'"
          label="SúperBiblia"
          class="text-highlighted"
          :ui="{ leadingIcon: atrilPaused ? 'text-warning' : 'text-success' }"
          :title="atrilPaused ? 'SúperBiblia conectado: tomaste el control del sermón' : 'SúperBiblia lleva el sermón: quien predica pasa las diapositivas'"
          data-atril-on
          @click="atril.openAtril()"
        />
      </div>
      <!-- The actions: going to a hymn (free projection) or editing the
        service, and inserting. -->
      <div class="flex items-center gap-2 max-sm:gap-1.5 lg:contents" :class="quick ? 'max-lg:w-full' : 'max-lg:shrink-0'">
        <!-- Free projection: going to a hymn is the usual step, as it was in
          the old hymn console. -->
        <UButton
          v-if="quick"
          size="lg"
          icon="i-tabler-hash"
          class="max-lg:flex-1 max-lg:justify-center"
          @click="showGoTo = true"
        >
          Ir al himno <UKbd value="G" class="kbd-hint" />
        </UButton>
        <!-- The whole service, in its editor; but on a computer, only the pencil. -->
        <UButton
          v-else
          to="/culto"
          color="neutral"
          variant="outline"
          size="lg"
          icon="i-tabler-pencil"
          class="shrink-0 max-lg:size-9 max-lg:justify-center max-lg:p-0"
          aria-label="Editar el culto"
          title="Editar el culto"
          data-edit-service
        >
          <span class="max-lg:hidden">Editar<span class="max-xl:hidden"> el culto</span></span>
        </UButton>
        <UButton
          size="lg"
          icon="i-tabler-plus"
          :color="quick ? 'neutral' : 'primary'"
          :variant="quick ? 'outline' : 'solid'"
          :class="quick ? 'max-lg:flex-1 max-lg:justify-center max-sm:px-2.5' : 'max-sm:size-9 max-sm:justify-center max-sm:p-0'"
          :ui="{ leadingIcon: quick ? 'max-[24rem]:hidden' : '' }"
          data-guia="vivo-insertar"
          @click="showInsert = true"
        >
          <span :class="{ 'max-sm:sr-only': !quick }">Insertar</span> <UKbd value="I" class="kbd-hint" />
        </UButton>
        <Options v-if="isLarge || !quick" />
      </div>
    </header>

    <CultoListenBar
      v-if="listenStatus !== 'off'"
      v-model:follow="listenSettings.follow"
      v-model:paint="listenSettings.paint"
      v-model:auto="listenSettings.auto"
      :device-id="listenSettings.deviceId"
      :status="listenStatus"
      :error="listenError"
      :heard="listenHeard"
      :offers="listenOffers"
      :versions="bible.versions"
      :version-id="bible.currentId"
      :devices="listenDevices"
      @show="listening.show"
      @dismiss="listening.dismiss"
      @version="listening.choose"
      @device="listening.setDevice"
      @retry="startListening"
      @stop="askToStop"
    />

    <div v-if="!flat.length" class="flex-1 grid place-items-center p-6 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon
          v-if="entries.some(e => e.status === 'loading')"
          name="i-tabler-loader-2"
          class="size-10 animate-spin text-primary"
          aria-label="Preparando"
        />
        <template v-else-if="quick">
          <p class="font-semibold">
            Elige un himno para proyectar.
          </p>
          <UButton icon="i-tabler-hash" @click="showGoTo = true">
            Ir al himno <UKbd value="G" class="kbd-hint" />
          </UButton>
        </template>
        <template v-else>
          <p class="font-semibold">
            Este culto todavía no tiene pantallas.
          </p>
          <UButton to="/culto" label="Prepararlo" />
        </template>
      </div>
    </div>

    <!-- In a narrow window of a computer the scrollbar takes its width from the
      right margin (100vw - 100%), so both sides look the same. -->
    <main
      v-else
      ref="vivoGrid"
      class="flex-1 grid gap-4 py-3 ps-3 pe-[max(0px,calc(0.75rem-(100vw-100%)))] min-h-0 md:overflow-hidden"
      :style="vivoColumns"
    >
      <!-- On a computer this column scrolls when it does not fit, beside the
        time and the order, which stay. -->
      <div v-scroll-fade class="flex flex-col gap-3 min-w-0 min-h-0 md:overflow-y-auto soft-scrollbar" data-air-column>
        <!-- On a phone, the same card as a computer's, across the page; its
          two labels say what it is, so it has no heading. -->
        <section
          v-if="!beside"
          class="culto-panel @container rounded-panel bg-default py-2.5 shadow-card"
          aria-label="Hora"
          data-time-card
        >
          <Times />
        </section>
        <!-- On air (NN/g: one primary action, related controls together, the
          occasional ones one level down): the screen with the element's
          screens under it, and one bar with what the congregation sees and
          «Siguiente», which shows what comes next large enough to read. -->
        <CultoPanel
          title="Al aire"
          icon="i-tabler-broadcast"
          class="md:flex-[1_0_auto]"
          body-class="flex flex-col gap-3 px-4 py-3 md:flex-1"
        >
          <template #actions>
            <!-- While one shows, taking it off is one click from the heading. -->
            <UButton
              v-if="onAirMessage"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-tabler-x"
              class="tabular-nums text-error"
              :aria-label="`Quitar mensaje, ${messageLeft}`"
              @click="hideMessage"
            >
              <span :class="{ 'max-sm:hidden': frozen }"><span class="max-lg:hidden">Quitar mensaje · </span>{{ messageLeft }}</span>
            </UButton>
            <UBadge
              v-if="frozen"
              color="warning"
              variant="soft"
              icon="i-tabler-clock-pause"
              title="Cambiado: se verá al pasar"
            >
              <span :class="{ 'max-sm:sr-only': onAirMessage }">Cambiado</span><span class="max-sm:hidden">: se verá al pasar</span>
            </UBadge>
            <!-- Text size: now and then, so behind «Aa». -->
            <UPopover :content="{ align: 'end', sideOffset: 6 }">
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                class="tabular-nums max-lg:size-9 max-lg:justify-center max-lg:p-0"
                :aria-label="`Tamaño del texto: ${Math.round(liveScale * 100)} %`"
              >
                <span class="font-bold">Aa</span> <span class="max-lg:hidden">{{ Math.round(liveScale * 100) }} %</span>
              </UButton>
              <template #content>
                <div class="flex items-center gap-1.5 p-2" role="group" aria-label="Tamaño del texto de este elemento">
                  <span class="px-1.5 text-sm text-muted">Tamaño del texto</span>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="lg"
                    square
                    icon="i-tabler-minus"
                    aria-label="Achicar texto"
                    @click="changeScale(-SCALE_STEP)"
                  />
                  <span class="w-14 text-center text-sm font-semibold tabular-nums">{{ Math.round(liveScale * 100) }} %</span>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="lg"
                    square
                    icon="i-tabler-plus"
                    aria-label="Agrandar texto"
                    @click="changeScale(SCALE_STEP)"
                  />
                </div>
              </template>
            </UPopover>
            <UButton
              v-if="OFFERS_HIGHLIGHT"
              :color="highlighting ? 'primary' : 'neutral'"
              :variant="highlighting ? 'soft' : 'outline'"
              size="sm"
              icon="i-tabler-highlight"
              :aria-pressed="highlighting"
              title="Tocar una palabra de la pantalla la resalta para todos"
              data-live-highlight
              @click="highlighting = !highlighting"
            >
              Resaltar <UKbd value="H" size="sm" class="kbd-hint" />
            </UButton>
            <UButton
              v-if="marks.length"
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-tabler-eraser"
              :aria-label="`Quitar ${marks.length === 1 ? 'el resaltado' : `los ${marks.length} resaltados`}`"
              title="Quitar lo resaltado"
              data-live-unmark
              @click="marks = []"
            />
            <UButton
              v-if="canFix(liveEntry?.item)"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-tabler-pencil"
              class="max-lg:size-9 max-lg:justify-center max-lg:p-0"
              :aria-label="airFixLabel"
              :title="airFixLabel"
              data-air-edit
              @click="fix(liveEntry?.item.id)"
            >
              <!-- But on a computer, the pencil alone. -->
              <span class="max-lg:hidden">{{ airFixLabel }}</span>
              <UKbd value="C" size="sm" class="kbd-hint" />
            </UButton>
            <UButton
              v-if="!beside"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-tabler-list-numbers"
              class="size-9 justify-center p-0"
              :aria-label="orderTitle"
              :title="orderTitle"
              aria-haspopup="dialog"
              data-guia="vivo-orden"
              data-order-open
              @click="orderOpen = true"
            />
          </template>
          <!-- What is on air, by name, over its picture and as wide. -->
          <div
            v-if="liveEntry"
            id="v-live"
            class="flex min-w-0 shrink-0 items-center gap-2 text-sm"
            :style="titlePlace"
            data-on-air-title
          >
            <CultoMomentTile :item="liveEntry.item" size="sm" />
            <span class="min-w-0 flex-1 truncate font-semibold">{{ onAirName }}</span>
            <span v-if="liveEntry.screens.length > 1" class="shrink-0 text-xs text-muted tabular-nums">
              Diapositiva {{ (live?.index ?? 0) + 1 }} de {{ liveEntry.screens.length }}
            </span>
          </div>
          <!-- Always 16:9, and never small: see .live-fit. -->
          <div class="flex items-center justify-center">
            <div
              ref="liveWrapRef"
              data-guia="vivo-al-aire"
              class="live-wrap live-fit rounded-item overflow-hidden ring-2"
              :class="[black ? 'ring-inverted/40' : 'ring-error', { 'live-wrap--present': isFullscreen }]"
              data-live-present
              :data-highlighting="highlighting ? '' : undefined"
              @pointerdown="onLiveDown"
              @pointerup="onLiveUp"
              @pointercancel="press = null"
              @click="onLiveClick"
            >
              <CultoLiveScreen
                :screen="onAir"
                :black="black"
                :screen-key="onAirKey"
                :transition="onAirTransition"
                :motion="onAirMotion"
                :animate="reducedMotion !== 'reduce'"
                :message="liveMessage"
                :qr="qr"
              />
              <p
                v-if="highlighting && !isFullscreen && !black"
                class="pointer-events-none absolute inset-x-0 top-2 mx-auto w-max max-w-[90%] rounded-full bg-black/75 px-3 py-1.5 text-center text-xs font-semibold text-white"
                role="status"
              >
                Toca una palabra para resaltarla · H o Esc para terminar
              </p>
              <div v-if="black && !isFullscreen" class="absolute inset-0 grid place-items-center text-white/80 text-sm font-semibold pointer-events-none">
                Pantalla en negro · B para volver
              </div>
              <!-- On entering «Presentar aquí»: how it is led, in words, for a moment. -->
              <Transition name="present-hint">
                <p
                  v-if="isFullscreen && fullscreenHint"
                  class="pointer-events-none absolute inset-x-0 bottom-6 mx-auto w-max max-w-[90%] rounded-full bg-black/75 px-4 py-2 text-center text-sm font-semibold text-white"
                  role="status"
                >
                  Toca a la derecha para avanzar y a la izquierda para volver · desliza hacia abajo para salir
                </p>
              </Transition>
            </div>
          </div>

          <!-- The element's screens, right under the one on air (on air in
            red, the next one dashed, the ones shown dimmed). Also for an
            element of one screen: without the strip the preview grew and
            moved each time such an element went on air. -->
          <div v-if="liveStrip.length" class="flex items-center gap-3 min-w-0 -mx-4">
            <ol
              ref="stripRef"
              v-scroll-fade-x
              class="flex-1 min-w-0 flex gap-2 overflow-x-auto py-1.5 [scrollbar-width:none]"
              :style="stripRoom"
              aria-label="Diapositivas del elemento al aire"
              data-guia="vivo-pantallas"
            >
              <li v-for="{ s, at } in liveStrip" :key="s.key" class="shrink-0">
                <button
                  type="button"
                  class="relative block w-28 rounded-tile overflow-hidden transition-opacity"
                  :class="at === liveIndex ? 'ring-2 ring-error' : at === nextAt ? 'outline-2 outline-dashed outline-offset-1 outline-primary' : at < liveIndex ? 'opacity-45 hover:opacity-80' : 'opacity-80 hover:opacity-100'"
                  :data-live-strip="at === liveIndex ? 'on' : undefined"
                  :aria-current="at === liveIndex ? 'true' : undefined"
                  :aria-label="`Proyectar la diapositiva ${s.index + 1}`"
                  @click="goTo(at)"
                >
                  <span class="pointer-events-none block"><CultoScreen :screen="s.screen" /></span>
                  <span
                    class="absolute bottom-1 left-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.68rem] font-bold tabular-nums"
                    :class="at === liveIndex ? 'bg-error text-white' : 'bg-black/70 text-white'"
                    aria-hidden="true"
                  >{{ s.index + 1 }}</span>
                </button>
              </li>
            </ol>
            <span class="sr-only" aria-live="polite">
              {{ (live?.index ?? 0) + 1 }} / {{ liveEntry?.screens.length ?? 0 }}
            </span>
          </div>

          <template #footer>
            <!-- Moving on has its line to itself; what the congregation sees
              goes under it, at every width. But on a phone, the two cards are
              halves of the line, so neither moves from one screen to the next. -->
            <div class="flex flex-col gap-3">
              <!-- Back and forward together, back on the left (where it
                points), «Siguiente» under the thumb (NN/g: Fitts's law). -->
              <div class="flex min-w-0 items-stretch gap-3">
                <!-- The same card as «Siguiente», but plain, so the two do not
                    compete; on a phone, only an arrow and its name. When they
                    are narrow, the picture goes under the text. At either
                    end of the service both keep every part, with an empty
                    picture, so nothing jumps under the finger. -->
                <div class="@container flex min-w-0 flex-1 max-sm:w-20 max-sm:flex-none">
                  <button
                    type="button"
                    class="flex min-h-20 w-full min-w-0 items-center justify-center gap-4 overflow-hidden rounded-item bg-default text-toned ring-1 ring-default transition-colors hover:bg-elevated hover:text-highlighted disabled:opacity-45 disabled:hover:bg-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    :disabled="!prevCard"
                    :aria-label="prevCard ? `Anterior: ${prevCard.title}, ${prevCard.place}` : 'Anterior: es la primera diapositiva'"
                    data-live-prev
                    @click="prev"
                  >
                    <span class="flex flex-col items-center gap-1.5 text-sm font-semibold @min-[12rem]:hidden">
                      <UKbd value="←" size="lg" class="kbd-hint" />
                      <UIcon name="i-tabler-arrow-left" class="touch-hint size-6" aria-hidden="true" />
                      Anterior
                    </span>
                    <span class="hidden min-w-0 flex-1 items-center self-stretch gap-3 py-2 ps-4 pe-2 @min-[25rem]:gap-4 @min-[25rem]:ps-5 text-start @min-[12rem]:flex @max-[17rem]:flex-col @max-[17rem]:items-stretch @max-[17rem]:p-3" data-prev-card>
                      <span class="flex min-w-0 flex-1 flex-col justify-between gap-2 self-stretch py-1.5 max-md:gap-1 max-md:py-0.5">
                        <span class="flex shrink-0 items-center gap-2 text-lg font-bold max-md:text-sm sm:@max-[25rem]:gap-1.5 sm:@max-[25rem]:text-base">
                          <UIcon name="i-tabler-arrow-left" class="touch-hint size-6" aria-hidden="true" />
                          Anterior <UKbd value="←" size="md" class="kbd-hint ms-1" />
                        </span>
                        <span class="flex min-w-0 items-center gap-3 sm:@max-[25rem]:gap-2">
                          <CultoMomentTile v-if="prevCard" :item="prevCard.item" class="shrink-0 sm:@max-[25rem]:size-7! sm:@max-[25rem]:text-xs!" />
                          <span v-else class="grid size-10 shrink-0 place-items-center rounded-item bg-elevated sm:@max-[25rem]:size-7" aria-hidden="true">
                            <UIcon name="i-tabler-flag" class="size-5 sm:@max-[25rem]:size-4" />
                          </span>
                          <span class="flex min-w-0 flex-1 flex-col">
                            <span class="truncate text-base font-semibold leading-snug sm:@max-[25rem]:text-[0.8125rem]" :title="prevCard?.title">{{ prevCard?.title ?? (quick ? 'Inicio' : 'Inicio del culto') }}</span>
                            <span class="truncate text-sm tabular-nums text-muted sm:@max-[25rem]:text-xs">{{ prevCard?.place ?? 'Primera diapositiva' }}</span>
                          </span>
                        </span>
                      </span>
                      <span class="w-[48%] max-w-56 shrink-0 max-md:hidden sm:@min-[17rem]:@max-[21rem]:w-[40%] overflow-hidden rounded-tile @max-[17rem]:w-full @max-[17rem]:max-w-none" :class="{ 'opacity-80 ring-1 ring-default': prevCard }">
                        <CultoScreen v-if="prevCard" :screen="prevCard.screen" />
                        <span v-else class="grid aspect-video place-items-center rounded-tile border border-dashed border-accented bg-elevated/50" aria-hidden="true">
                          <UIcon name="i-tabler-arrow-bar-to-left" class="size-6" />
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
                <!-- The primary action, with what comes next large enough to
                  read from where the operator sits. On a phone the picture
                  is left out: the card is as low as its two lines. -->
                <div class="@container flex min-w-0 flex-1">
                  <button
                    type="button"
                    class="flex w-full min-w-0 items-center overflow-hidden rounded-item gap-3 py-2 ps-4 pe-2 @min-[25rem]:gap-4 @min-[25rem]:ps-5 text-start transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:min-h-32 xl:min-h-[8.5rem] max-md:px-3 @max-[17rem]:flex-col @max-[17rem]:items-stretch @max-[17rem]:p-3"
                    :class="nextUp ? 'bg-primary text-inverted shadow-sm hover:bg-primary/90' : 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/25'"
                    :disabled="!upcoming.length"
                    data-guia="vivo-siguiente"
                    :aria-label="nextUp ? `Siguiente: ${nextUp.s.itemId !== live?.itemId ? nextCard?.title : `diapositiva ${nextUp.s.index + 1} de ${entries[nextUp.s.itemIndex]?.screens.length}`}` : 'Siguiente: es la última diapositiva'"
                    @click="next"
                  >
                    <span class="flex min-w-0 flex-1 flex-col justify-between gap-2 self-stretch py-1.5 max-md:gap-1 max-md:py-0.5">
                      <span class="flex shrink-0 items-center gap-2 text-lg font-bold max-md:text-sm sm:@max-[25rem]:gap-1.5 sm:@max-[25rem]:text-base">
                        <!-- One arrow: the key's, which also says how to do it. -->
                        Siguiente <UKbd value="→" size="md" class="kbd-hint ms-1" />
                        <UIcon name="i-tabler-arrow-right" class="touch-hint ms-auto size-5 md:size-6" aria-hidden="true" />
                      </span>
                      <!-- What comes: the same tile as in the order (a hymn's
                        number, the reading's book, the supper's cup…), its
                        name and how many screens. -->
                      <span class="flex min-w-0 items-center gap-3 sm:@max-[25rem]:gap-2">
                        <CultoMomentTile v-if="nextCard" :item="nextCard.item" class="shrink-0 ring-2 ring-white/80 sm:@max-[25rem]:size-7! sm:@max-[25rem]:text-xs!" />
                        <span v-else class="grid size-10 shrink-0 place-items-center rounded-item bg-primary/15 sm:@max-[25rem]:size-7" aria-hidden="true">
                          <UIcon name="i-tabler-flag-check" class="size-5 sm:@max-[25rem]:size-4" />
                        </span>
                        <span class="flex min-w-0 flex-1 flex-col">
                          <span class="truncate text-base font-semibold leading-snug sm:@max-[25rem]:text-[0.8125rem]" :title="nextCard?.title">{{ nextCard?.title ?? (quick ? 'Fin' : 'Fin del culto') }}</span>
                          <span class="truncate text-sm tabular-nums opacity-85 sm:@max-[25rem]:text-xs" data-next-count>
                            <template v-if="!nextCard">Última diapositiva</template>
                            <template v-else-if="nextCard.same">Diapositiva {{ nextCard.at }} de {{ nextCard.count }}</template>
                            <template v-else>{{ nextCard.count === 1 ? '1 diapositiva' : `${nextCard.count} diapositivas` }}</template>
                          </span>
                        </span>
                      </span>
                    </span>
                    <span class="w-[48%] max-w-56 shrink-0 max-md:hidden sm:@min-[17rem]:@max-[21rem]:w-[40%] overflow-hidden rounded-tile @max-[17rem]:w-full @max-[17rem]:max-w-none" :class="{ 'ring-2 ring-white/70': nextUp }">
                      <CultoScreen v-if="nextUp" :screen="nextUp.s.screen" />
                      <span v-else class="grid aspect-video place-items-center rounded-tile border border-dashed border-primary/35 bg-primary/5" aria-hidden="true">
                        <UIcon name="i-tabler-arrow-bar-to-right" class="size-6" />
                      </span>
                    </span>
                  </button>
                </div>
              </div>
              <!-- What the congregation sees: one of three, of one size and with no
                  box around them, so they weigh less than moving on. -->
              <div class="flex min-w-0 flex-col gap-1.5 sm:self-start" data-guia="vivo-congregacion">
                <span id="v-projector" class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">En pantalla</span>
                <div role="radiogroup" aria-labelledby="v-projector" class="flex flex-1 gap-2">
                  <button
                    v-for="m in projectorModes"
                    :key="m.value"
                    type="button"
                    role="radio"
                    :aria-checked="projectorMode === m.value"
                    class="relative flex min-h-20 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-item text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-24 sm:flex-none"
                    :class="projectorMode === m.value
                      ? (m.value === 'content' ? 'bg-primary/10 font-semibold text-primary ring-primary/40' : 'bg-inverted font-semibold text-inverted ring-transparent')
                      : 'bg-default text-toned ring-default hover:bg-elevated hover:text-highlighted'"
                    @click="projectorMode = m.value"
                  >
                    <UIcon :name="m.icon" class="size-6" />
                    {{ m.label }}
                    <UKbd
                      v-if="m.key"
                      :value="m.key"
                      size="sm"
                      class="kbd-hint absolute end-1.5 top-1.5"
                    />
                  </button>
                </div>
              </div>
            </div>
            <!-- On a phone the order is in its drawer: ending is here, last. -->
            <div v-if="!beside" class="mt-3 border-t border-muted pt-2">
              <EndService />
            </div>
          </template>
        </CultoPanel>
      </div>

      <CultoResizeHandle
        v-if="beside && asideMax > ASIDE_MIN"
        v-model="vivoLayout.asideWidth"
        label="Ancho del orden del culto"
        :min="ASIDE_MIN"
        :max="asideMax"
        :initial="ASIDE_WIDTH"
        reverse
      />
      <!-- No room to give: only the space between the two. -->
      <span v-else-if="beside" aria-hidden="true" />

      <aside
        v-if="beside || liveNotes"
        v-scroll-fade
        class="flex flex-col gap-3 min-w-0 min-h-0 md:overflow-y-auto soft-scrollbar"
        aria-label="Culto"
      >
        <!-- The time of day and, beside it, how long the service has gone on,
          as a stopwatch to the second. -->
        <CultoPanel
          v-if="beside"
          title="Hora"
          icon="i-tabler-clock"
          body-class="@container py-3"
        >
          <Times />
        </CultoPanel>

        <CultoPanel
          v-if="liveNotes"
          title="Notas para quien dirige"
          icon="i-tabler-notes"
          body-class="px-4 py-3"
        >
          <p class="border-s-2 border-primary ps-3 text-lg leading-snug whitespace-pre-line">
            {{ liveNotes }}
          </p>
        </CultoPanel>

        <CultoPanel
          v-if="beside"
          :title="orderTitle"
          data-guia="vivo-orden"
          icon="i-tabler-list-numbers"
          class="md:flex-1 md:min-h-72"
          body-class="p-2 md:flex-1 md:min-h-0 md:overflow-y-auto soft-scrollbar"
        >
          <template #meta>
            {{ orderPlace }}
          </template>
          <Order />
          <template #footer>
            <EndService />
          </template>
        </CultoPanel>
      </aside>
    </main>

    <!-- Not the whole height: what is on air stays in sight above it. -->
    <UDrawer
      v-if="!beside"
      v-model:open="orderOpen"
      :title="orderTitle"
      :description="orderPlace"
      :content="{ onInteractOutside: keepForUndo }"
      :ui="{
        content: 'max-h-[70dvh]',
        container: 'min-h-0 gap-3 overflow-hidden',
        wrapper: 'flex items-baseline gap-2',
        description: 'mt-0 tabular-nums',
        body: '-mx-2 min-h-0 overflow-y-auto pb-[env(safe-area-inset-bottom,0px)]',
      }"
      close
    >
      <template #body>
        <Order />
        <p v-if="entries.length > 1" class="px-2.5 pt-3 text-xs text-muted">
          Desliza un elemento hacia la izquierda para quitarlo.
        </p>
      </template>
    </UDrawer>
    <UModal
      v-model:open="confirmingStop"
      title="¿Dejar de escuchar?"
      :content="{ onOpenAutoFocus: focusKeepListening }"
    >
      <template #body>
        <AppDialogAbout>
          Ya no se reconocerán las citas que se digan, ni las pantallas seguirán la lectura. Puedes volver a activarlo en «Opciones».
        </AppDialogAbout>
      </template>
      <template #footer>
        <div class="flex w-full flex-wrap justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="lg"
            label="Seguir escuchando"
            data-listen-keep
            @click="confirmingStop = false"
          />
          <UButton
            color="error"
            size="lg"
            label="Dejar de escuchar"
            data-listen-stop
            @click="stopListening"
          />
        </div>
      </template>
    </UModal>
    <CultoInsertDialog v-model:open="showInsert" @insert="insert" />
    <!-- The messages of the service, from «Opciones». -->
    <UModal
      v-model:open="messagesOpen"
      title="Mensajes"
    >
      <template #body>
        <AppDialogAbout>
          Alertas, avisos o felicitaciones encima de la pantalla, sin cambiarla.
        </AppDialogAbout>
        <div class="flex flex-col gap-1" data-messages-list>
          <p v-if="!messages.length" class="px-2 py-1.5 text-sm text-muted">
            Todavía no hay ninguno en este culto.
          </p>
          <div
            v-for="m in messages"
            :key="m.id"
            class="flex items-center gap-2 rounded-item px-2 py-1.5"
            :class="onAirMessage?.id === m.id ? 'bg-error/10 ring-1 ring-error/40' : 'hover:bg-elevated'"
          >
            <UIcon :name="MESSAGE_ICONS[m.kind]" class="size-5 shrink-0 text-primary" />
            <button
              type="button"
              class="flex min-w-0 flex-1 flex-col text-start"
              :aria-label="`Editar: ${messageLabel(m)}`"
              @click="messagesOpen = false; editMessage(m)"
            >
              <span class="truncate text-sm font-semibold">{{ messageLabel(m) }}</span>
              <span class="truncate text-xs text-muted">
                {{ MESSAGE_KIND_LABELS[m.kind] }}<template v-if="triggerLabel(m)"> · {{ triggerLabel(m) }}</template>
              </span>
            </button>
            <template v-if="onAirMessage?.id === m.id">
              <span class="text-xs font-bold tabular-nums text-error" role="status">{{ messageLeft }}</span>
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                label="Quitar"
                @click="hideMessage"
              />
            </template>
            <UButton
              v-else
              size="sm"
              icon="i-tabler-player-play-filled"
              label="Mostrar"
              :aria-label="`Mostrar: ${messageLabel(m)}`"
              @click="messagesOpen = false; showMessage(m.id)"
            />
          </div>
        </div>
      </template>
      <template #footer>
        <UButton
          icon="i-tabler-plus"
          label="Nuevo mensaje"
          color="neutral"
          variant="outline"
          @click="messagesOpen = false; newMessage()"
        />
      </template>
    </UModal>
    <CultoShareDialog v-if="!quick" v-model:open="showShare" />
    <CultoTvDialog v-if="!quick" v-model:open="showTv" :code="roomCode" />
    <CultoFixReference
      v-model:open="showFix"
      :entry="fixEntry"
      :on-air="!!fixEntry && fixEntry.item.id === live?.itemId && !showLogo"
      @apply="applyFix"
    />
    <AppGoToHymn
      v-model:open="showGoTo"
      :heading="quick ? 'Proyectar un himno' : 'Proyectar un himno ahora'"
      action-label="Proyectar"
      short-action-label="Proyectar"
      @go="insertHymn"
    />
    <AppShortcutsHelp v-model:open="showHelp" :groups="shortcutGroups" />
    <CultoRemoteDialog
      v-model:open="showRemote"
      :url="remoteLink"
      :connected="remoteConnected"
      :failed="remoteFailed"
      @rotate="openRemote(true)"
    />
    <CultoAtrilDialog
      v-model:open="atril.open.value"
      :url="atril.link.value"
      :connected="atrilConnected"
      :failed="atril.failed.value"
      :paused="atrilPaused"
      :items="atril.scopeItems.value"
      :screens="atril.screenCount.value"
      @rotate="atril.openAtril(true)"
      @toggle-paused="atril.togglePaused()"
    />
    <CultoMessageDialog
      v-model:open="showMessageDialog"
      :message="editingMessage"
      :items="quick ? undefined : messageItems"
      :screen="onAir"
      live
      @save="saveMessage"
      @remove="removeMessage"
    />
  </div>
</template>

<style>
/* A section in the order: the editor's tint (.section-box), full width. */
.order-band {
  background: color-mix(in oklab, var(--m-seg) 12%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--m-seg) 30%, transparent);
}
/* Keyboard hints, only on a computer; on touch or in the phone's and tablet's
   layout, arrows instead. */
.touch-hint {
  display: none;
}
@media (hover: none) and (pointer: coarse), not all and (min-width: 64rem) {
  .kbd-hint {
    display: none !important;
  }
  .touch-hint {
    display: inline-block;
  }
}
/* The pencil of a row in the order: shown on hover or focus, always on touch
   (the row keeps room for it, so it never covers the row's end). */
@media (hover: hover) {
  .order-fix-row .order-fix {
    opacity: 0;
  }
  .order-fix-row:hover .order-fix,
  .order-fix-row:focus-within .order-fix {
    opacity: 1;
  }
}
.live-wrap {
  position: relative;
}
/* The live screen: as wide as its panel on a phone. On a computer, of a good
   size whatever the window's height (40rem), and larger when there is room
   for it over its strip and the two cards (what they and the headers take:
   28.5rem). What does not fit, «En pantalla» first, scrolls. */
.live-fit {
  width: 100%;
}
@media (min-width: 768px) {
  .live-fit {
    width: min(100%, max(40rem, (100dvh - 28.5rem) * 16 / 9));
  }
}
.live-wrap:fullscreen {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  border-radius: 0;
  cursor: none;
}
.live-wrap:fullscreen .projection-frame {
  width: min(100vw, calc(100vh * 16 / 9));
}
/* Presenting: the gestures are the page's (no scroll, zoom or text selection). */
.live-wrap--present {
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.present-hint-enter-active,
.present-hint-leave-active {
  transition: opacity 400ms ease;
}
.present-hint-enter-from,
.present-hint-leave-to {
  opacity: 0;
}
</style>
