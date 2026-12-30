<script lang="ts" setup>
import type { DropdownMenuItem } from "@nuxt/ui";

import { createReusableTemplate, StorageSerializers } from "@vueuse/core";

import type { ShortcutGroup } from "~/components/app/shortcuts-help.vue";
import type { InsertWhere } from "~/components/culto/insert-dialog.vue";
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { ProjectorMessage, ProjectorState } from "~/composables/use-projector-channel";
import type { Screen } from "~/utils/culto/screens";
import type { CultoItem, MessageKind, ScreenMessage, ScreenTransition } from "~~/lib/culto";

import { QUICK_POSITION_KEY } from "~/composables/use-project-hymn";
import { PROJECTOR_WINDOW_NAME } from "~/composables/use-projector-channel";
import { cultoWhen } from "~/stores/culto";
import { SCALE_MAX, SCALE_MIN, SCALE_STEP } from "~/stores/presentation";
import { resolveLook } from "~/utils/culto/look";
import { kindLabel, plainCase, rowTitle } from "~/utils/culto/moment";
import { endRoom, followRemote, pairRemote, publishNow, publishPrivate, qrSvg, readPassagePlace, remoteUrl, roomUrl } from "~/utils/culto/relay";
import { withMarks, wordAtPoint } from "~/utils/culto/screens";
import { blocksOf } from "~/utils/culto/sections";
import { kbdsOf, kbdText, LIVE_KEYS } from "~/utils/culto/shortcuts";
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
  {
    value: "content",
    label: "Contenido",
    icon: "i-tabler-device-tv",
    key: "D",
  },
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
/** «Anterior»: the slide ← goes back to. */
const prevCard = computed(() => {
  const s = flat.value[liveIndex.value - 1];
  const entry = s && entries.value[s.itemIndex];
  if (!s || !entry)
    return null;
  return {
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
/**
 * Off the service, from the console: a slide, or a whole element. If it was
 * on air, what came next takes its place (or what came before, at the end),
 * so the projector never stays with something that is gone. «Deshacer» puts
 * it back, on air too if nothing else was chosen meanwhile.
 */
function takeOut(itemId: string, screenKey: string | null) {
  const cultoId = liveCulto.value?.id;
  const at = items.value.findIndex(i => i.id === itemId);
  const item = items.value[at];
  const entry = entries.value.find(e => e.item.id === itemId);
  if (!item || !entry)
    return;
  const whole = !screenKey || entry.screens.length <= 1;
  const goes = (s: (typeof flat.value)[number]) => s.itemId === itemId && (whole || s.screenKey === screenKey);
  if (flat.value.every(goes)) {
    toast("Es lo único que queda en el culto. Inserta otra cosa antes de quitarlo.");
    return;
  }
  const was = live.value;
  const onAir = !!was && goes(was);
  let next = was;
  if (onAir) {
    let i = nextIndexOf(liveIndex.value);
    while (flat.value[i] && goes(flat.value[i]!))
      i++;
    next = flat.value[i] ?? flat.value.slice(0, liveIndex.value).reverse().find(s => !goes(s)) ?? null;
    frozen.value = null;
  }
  // Said with its key: the places of the others change.
  if (next)
    position.value = { itemId: next.itemId, key: next.screenKey };

  const before = item.hidden;
  if (whole) {
    culto.removeItem(itemId, cultoId);
  }
  else {
    culto.updateItem(itemId, {
      hidden: [
        ...before ?? [],
        screenKey!,
      ],
    }, cultoId);
  }
  const name = plainCase(rowTitle(entry));
  toast(whole
    ? `Se quitó «${name}».`
    : `Se quitó una diapositiva de «${name}».`, {
    label: "Deshacer",
    run: () => {
      if (whole)
        culto.addItem(item, at, cultoId);
      else
        culto.updateItem(itemId, { hidden: before }, cultoId);
      if (onAir && was && next && position.value?.itemId === next.itemId && position.value.key === next.screenKey)
        position.value = { itemId: was.itemId, key: was.screenKey };
    },
  }, 8000);
}
function takeOutAt(index: number) {
  const s = flat.value[index];
  if (s)
    takeOut(s.itemId, s.screenKey);
}
/** «Quitar» of «Al aire» open (Supr). */
const airRemoveOpen = ref(false);
/** And the one of «Siguiente» (Alt+Supr). */
const nextRemoveOpen = ref(false);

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
/** In the order, a pencil only where something is not ready: what is on air
 * has its own, and the rest is edited in the editor. */
function needsFix(entry: ItemScreens) {
  return entry.status === "error";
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
  if (itemId && entries.value.some(e => e.item.id === itemId))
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

/** The phone showed or put aside the passage it was offered. */
function answerPassage({ show, id }: { show: boolean; id: string }) {
  // Said longer meanwhile («Juan 3:1» → «Juan 3:16»): its phrase goes first in the id.
  const passage = listenOffers.value.find(p => p.key === id)
    ?? listenOffers.value.find(p => p.segment === Number(id.split("|")[0]));
  if (!passage)
    publishRemoteState();
  else if (show)
    listening.show(passage);
  else
    listening.dismiss(passage);
}

let stopRemote: (() => void) | null = null;
function listenRemote() {
  stopRemote?.();
  stopRemote = null;
  if (!roomCode.value || !remoteKey.value)
    return;
  stopRemote = followRemote(roomCode.value, {
    cmd: (cmd, itemId) => {
      remoteSeenAt.value = Date.now();
      if (cmd === "next") {
        next();
      }
      else if (cmd === "prev") {
        prev();
      }
      else if (cmd === "black") {
        projectorMode.value = black.value ? "content" : "black";
      }
      else if (cmd === "logo") {
        projectorMode.value = showLogo.value ? "content" : "logo";
      }
      else if (cmd === "content") {
        projectorMode.value = "content";
      }
      else if (cmd === "goto" && itemId) {
        const answer = readPassagePlace(itemId);
        if (answer)
          answerPassage(answer);
        else
          goToItem(itemId);
      }
      else if (cmd === "qr") {
        toggleQr();
      }
      else if (cmd === "hello") {
        publishRemoteState();
      }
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

/** One, the last: on a phone, whoever preaches reads it at a glance. */
const heardForRemote = computed(() => {
  const passage = listenOffers.value[0];
  return passage
    ? { id: passage.key, label: passage.label, text: passage.text }
    : null;
});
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
    heard: heardForRemote.value,
    at: Date.now(),
  }).catch(() => {});
}
watch([showLogo, showQr], publishRemoteState);
watchDebounced(() => JSON.stringify(heardForRemote.value), publishRemoteState, { debounce: 150 });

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
const STAGE_MIN = 460;
const HANDLE = 20;
const vivoLayout = useLocalStorage("culto-vivo-layout", { asideWidth: ASIDE_WIDTH }, { mergeDefaults: true });
const vivoGrid = useTemplateRef<HTMLElement>("vivoGrid");
const { width: vivoWidth } = useElementSize(vivoGrid);
const asideMax = computed(() => Math.max(ASIDE_MIN, vivoWidth.value - 24 - HANDLE - STAGE_MIN));
const vivoColumns = computed(() => beside.value
  ? {
      gridTemplateColumns: `${Math.min(asideMax.value, Math.max(ASIDE_MIN, vivoLayout.value.asideWidth))}px ${HANDLE}px minmax(0,1fr)`,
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
// The strip of the element's slides keeps the one on air in sight, with its
// neighbours, when they do not all fit.
const stripRef = useTemplateRef<HTMLElement>("stripRef");
let stripSettle: ReturnType<typeof setTimeout> | undefined;
function followStrip(glide: boolean) {
  clearTimeout(stripSettle);
  const box = stripRef.value;
  const on = box?.querySelector<HTMLElement>("[data-live-strip=on]");
  if (!box || !on)
    return;
  const b = box.getBoundingClientRect();
  const r = on.getBoundingClientRect();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // To a place, not by a distance: a distance would add to a glide still on
  // its way when the slides go by fast, and miss the one on air.
  box.scrollTo({
    left: box.scrollLeft + r.left + r.width / 2 - b.left - b.width / 2,
    behavior: glide && !still
      ? "smooth"
      : "instant",
  });
  // A busy computer can leave a glide half way: then, straight there.
  if (glide && !still)
    stripSettle = setTimeout(followStrip, 700, false);
}
onBeforeUnmount(() => clearTimeout(stripSettle));
watch([
  () => live.value?.itemId,
  liveIndex,
  () => liveStrip.value.length,
], (now, before) => {
  followStrip(now[0] === before[0]);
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
/** The stopwatch from zero: opened early to test, the service starts now. */
function restartElapsed() {
  const before = startedAt.value;
  startedAt.value = Date.now();
  toast("El cronómetro empieza de cero.", {
    label: "Deshacer",
    run: () => (startedAt.value = before),
  });
}

/** The name of what is on air; a hymn's number is already on its tile. */
const onAirName = computed(() => {
  const entry = liveEntry.value;
  return entry && plainCase(rowTitle(entry));
});
const airFixLabel = computed(() => liveEntry.value?.item.kind === "reading"
  ? "Corregir cita"
  : "Editar");
const [DefineOrder, Order] = createReusableTemplate();
const [DefineAllSlides, AllSlides] = createReusableTemplate();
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
const slidesTotal = computed(() => flat.value.length === 1
  ? "1 diapositiva"
  : `${flat.value.length} diapositivas`);

// Two views grow out of their panel and go back to it, with the View
// Transition API: «Ver todas», every slide, out of the order (on a phone, its
// drawer), and «Maximizar», out of «Al aire». The transition's name goes from
// the panel to the dialog, so only one of them has it at a time.
const slidesOpen = ref(false);
const focusOpen = ref(false);
const MORPHS = import.meta.client && "startViewTransition" in document;
let lastMorph: ViewTransition | null = null;
function nameMorph(el: HTMLElement | null, name = "") {
  document.querySelectorAll<HTMLElement>("[data-morph]").forEach((old) => {
    old.style.viewTransitionName = "";
    delete old.dataset.morph;
  });
  if (el) {
    el.style.viewTransitionName = name;
    el.dataset.morph = "";
  }
}
function morphDialog(open: boolean, view: {
  /** The transition's name, for its CSS. */
  name: string;
  state: Ref<boolean>;
  /** Something only the dialog has. */
  inside: string;
  /** Where it comes out of, and where it goes back to. */
  from?: HTMLElement | null;
  to: string;
}) {
  if (open === view.state.value)
    return;
  const dialog = () => document.querySelector(view.inside)?.closest<HTMLElement>("[role=dialog]") ?? null;
  const panel = () => document.querySelector<HTMLElement>(view.to);
  const change = async () => {
    view.state.value = open;
    if (open)
      orderOpen.value = false;
    // The dialog mounts (or leaves) a few ticks later; there are no animation
    // frames to wait for in here.
    for (let i = 0; i < 10; i++) {
      await nextTick();
      if (!!dialog() === open)
        break;
    }
  };
  if (!MORPHS || reducedMotion.value === "reduce") {
    change();
    return;
  }
  nameMorph(open
    ? view.from ?? panel()
    : dialog(), view.name);
  const morph = document.startViewTransition(async () => {
    await change();
    nameMorph(open
      ? dialog()
      : panel(), view.name);
  });
  lastMorph = morph;
  // Skipped (another one started, a hidden tab): the change is made anyway.
  morph.ready.catch(() => {});
  morph.finished.catch(() => {}).finally(() => {
    if (lastMorph !== morph)
      return;
    lastMorph = null;
    nameMorph(null);
  });
}
function setSlides(open: boolean, from?: HTMLElement | null) {
  morphDialog(open, {
    name: "culto-slides",
    state: slidesOpen,
    inside: "[data-live-slides]",
    from,
    to: "[data-guia=vivo-orden]",
  });
}
function setFocus(open: boolean) {
  morphDialog(open, {
    name: "culto-focus",
    state: focusOpen,
    inside: "[data-live-focus]",
    to: "[data-air-panel]",
  });
}
/** What is on air and what comes, with their names and places. */
const focusNow = computed(() => {
  const entry = liveEntry.value;
  return entry && {
    item: entry.item,
    title: onAirName.value ?? "",
    place: entry.screens.length === 1
      ? "1 diapositiva"
      : `Diapositiva ${(live.value?.index ?? 0) + 1} de ${entry.screens.length}`,
  };
});
const focusNext = computed(() => {
  const card = nextCard.value;
  const up = nextUp.value;
  return card && up && {
    item: card.item,
    title: card.title,
    screen: up.s.screen,
    changes: !card.same,
    place: card.same
      ? `Diapositiva ${card.at} de ${card.count}`
      : card.count === 1
        ? "1 diapositiva"
        : `${card.count} diapositivas`,
  };
});
/** What «Anterior» and «Siguiente» bring, as read aloud. */
const beforeLabel = computed(() => prevCard.value
  ? `${prevCard.value.title}, ${prevCard.value.place}`
  : "");
const afterLabel = computed(() => focusNext.value
  ? `${focusNext.value.title}, ${focusNext.value.place}`
  : "");
const endLabel = computed(() => quick.value
  ? "Fin"
  : "Fin del culto");
const focusSteps = computed(() => liveStrip.value.map(({ s, at }) => ({ n: s.index + 1, at })));
function openSlides(e: MouseEvent) {
  setSlides(true, (e.currentTarget as HTMLElement).closest<HTMLElement>("[role=dialog], .culto-panel"));
}
/** On the projector at once; the dialog leaves after. */
function chooseSlide(index: number) {
  goTo(index);
  setSlides(false);
}

const followers = computed(() => phones.value === 1
  ? "1 teléfono siguiendo el culto"
  : `${phones.value} teléfonos siguiendo el culto`);
/** «Opciones»: at the end of the header, or by the projector in the free projection on a phone. */
const [DefineOptions, Options] = createReusableTemplate();

/** A smart TV following the room, on the web: the app already sends the projector to the TV. */
const offersTv = computed(() => !quick.value && !secondScreen.native);

// ------------------------------------------------------------ keyboard

const dialogOpen = computed(() => showInsert.value || showGoTo.value || showHelp.value || showFix.value || showMessageDialog.value || showRemote.value || atril.open.value || showShare.value || showTv.value || messagesOpen.value || slidesOpen.value);
/** «Opciones» open: its entries' keys choose them. */
const optionsOpen = ref(false);
const { bind: keys, twice } = useKeyShortcuts({
  blocked: () => dialogOpen.value,
  menu: optionsOpen,
});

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
keys(["b", "."], () => (projectorMode.value = black.value
  ? "content"
  : "black"));
keys([LIVE_KEYS.content], () => (projectorMode.value = "content"));
keys(["i"], () => (showInsert.value = true));
keys(["l"], () => (projectorMode.value = showLogo.value
  ? "content"
  : "logo"));
keys(["g"], () => (showGoTo.value = true));
keys(["n"], () => stepHymn(1));
keys(["p"], () => stepHymn(-1));
keys(["+", "="], () => changeScale(SCALE_STEP));
keys(["-", "_"], () => changeScale(-SCALE_STEP));
keys([LIVE_KEYS.present], () => toggleFullscreen());
keys(["z"], () => setFocus(!focusOpen.value));
keys([LIVE_KEYS.help], () => (showHelp.value = true));
keys([LIVE_KEYS.options], () => {
  if (!focusOpen.value)
    optionsOpen.value = true;
}, { inMenu: false });
keys([LIVE_KEYS.allSlides], () => setSlides(true));
// It opens the choice, never takes anything off by itself.
keys([LIVE_KEYS.removeSlide], () => {
  if (!focusOpen.value)
    airRemoveOpen.value = true;
}, { inMenu: false });
keys([LIVE_KEYS.removeNext], () => {
  if (!focusOpen.value && nextUp.value)
    nextRemoveOpen.value = true;
}, { inMenu: false });
keys([LIVE_KEYS.messages], () => (messagesOpen.value = true));
keys([LIVE_KEYS.resetTime], restartElapsed);
// Closing it leaves the congregation without a picture: asked first.
keys([LIVE_KEYS.projector], () => {
  if (connected.value)
    twice(`¿Cerrar el proyector? Pulsa ${kbdText(LIVE_KEYS.projector)} otra vez.`, "Cerrar", toggleProjector);
  else
    toggleProjector();
});
// What only a service has, not a free projection.
function serviceKey(combo: string, run: () => void) {
  keys([combo], () => {
    if (!quick.value)
      run();
  });
}
serviceKey(LIVE_KEYS.tv, () => {
  if (offersTv.value)
    openTv();
});
serviceKey(LIVE_KEYS.share, () => (showShare.value = true));
serviceKey(LIVE_KEYS.remote, () => openRemote());
serviceKey(LIVE_KEYS.atril, () => atril.openAtril());
// Out of here: to the editor or, from the free projection, where it came from.
keys([LIVE_KEYS.edit], () => (quick.value
  ? leave()
  : navigateTo("/culto")));
keys([LIVE_KEYS.saveQuick], () => {
  if (quick.value && items.value.length)
    saveAsService();
});
keys([LIVE_KEYS.remove], () => twice(
  `¿Terminar ${quick.value ? "la proyección" : "el culto"}? Pulsa ${kbdsOf(LIVE_KEYS.remove).join(" ")} otra vez.`,
  "Terminar",
  endService,
));

// A control with a state says it with its icon first (another drawing, not
// only another colour) and its text; no dot apart (NN/g, «State-Switch
// Controls»).
const projectorIcon = computed(() => secondScreen.native
  ? "i-tabler-cast"
  : (connected.value ? "i-tabler-device-desktop-check" : "i-tabler-device-desktop-share"));
const remoteIcon = computed(() => remoteConnected.value ? "i-tabler-device-mobile-check" : "i-tabler-device-mobile-cog");

// The header keeps what the service needs at hand (the projector, inserting);
// the rest is in «Opciones», in groups, the same on a phone.
/** Not a computer: its shortcuts are not offered (as .kbd-hint does). */
const touch = useMediaQuery("(hover: none) and (pointer: coarse), not all and (min-width: 64rem)");
const optionItems = computed<DropdownMenuItem[][]>(() => {
  const project: DropdownMenuItem[] = [
    {
      "label": "Presentar aquí",
      "icon": "i-tabler-maximize",
      "kbds": kbdsOf(LIVE_KEYS.present),
      "data-present-here": "",
      "onSelect": () => toggleFullscreen(),
    },
  ];
  if (offersTv.value) {
    project.unshift({
      "label": "En un televisor",
      "icon": "i-tabler-device-tv",
      "kbds": kbdsOf(LIVE_KEYS.tv),
      "data-tv-button": "",
      "onSelect": () => openTv(),
    });
  }

  project.push({
    "label": messages.value.length
      ? `Mensajes (${messages.value.length})`
      : "Mensajes",
    "icon": "i-tabler-message-2",
    "kbds": kbdsOf(LIVE_KEYS.messages),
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
        kbds: kbdsOf(LIVE_KEYS.qr),
        onSelect: () => toggleQr(),
      },
      {
        "label": "Compartir el enlace",
        "icon": "i-tabler-share",
        "kbds": kbdsOf(LIVE_KEYS.share),
        "data-share-button": "",
        "onSelect": () => (showShare.value = true),
      },
    );
    leading.push(
      {
        "label": remoteConnected.value ? "Mando conectado" : "Mando en el teléfono",
        "icon": remoteIcon.value,
        "kbds": kbdsOf(LIVE_KEYS.remote),
        "data-remote-button": "",
        "onSelect": () => openRemote(),
      },
      {
        "label": atrilConnected.value
          ? (atrilPaused.value ? "SúperBiblia, en pausa" : "SúperBiblia conectado")
          : "Conectar con SúperBiblia",
        "icon": "i-tabler-presentation",
        "kbds": kbdsOf(LIVE_KEYS.atril),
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
      "kbds": kbdsOf(LIVE_KEYS.listen),
      "data-listen-button": "",
      "onSelect": () => toggleListening(),
    });
  }
  // Once in a service: here, away from what is pressed all the time (NN/g:
  // consequential options apart from the benign ones).
  const service: DropdownMenuItem[] = [
    {
      "label": "Poner el cronómetro en cero",
      "icon": "i-tabler-restore",
      "kbds": kbdsOf(LIVE_KEYS.resetTime),
      "data-reset-time": "",
      "onSelect": () => restartElapsed(),
    },
  ];
  if (!quick.value) {
    service.unshift({
      "label": "Editar el culto",
      "icon": "i-tabler-pencil",
      "to": "/culto",
      "kbds": kbdsOf(LIVE_KEYS.edit),
      "data-edit-service": "",
    });
  }
  const ending: DropdownMenuItem[] = [
    {
      "label": quick.value ? "Terminar la proyección" : "Terminar el culto",
      "icon": "i-tabler-player-stop",
      "color": "error",
      "kbds": kbdsOf(LIVE_KEYS.remove),
      "data-end-service": "",
      "onSelect": () => endService(),
    },
  ];
  return [
    project,
    congregation,
    leading,
    service,
    touch.value
      ? []
      : [
          {
            label: "Atajos de teclado",
            icon: "i-tabler-keyboard",
            kbds: kbdsOf(LIVE_KEYS.help),
            onSelect: () => (showHelp.value = true),
          },
        ],
    ending,
  ].filter(group => group.length);
});
keys(["c"], () => fix(live.value?.itemId));
keys(["m"], newMessage);
keys([LIVE_KEYS.hideMessage], hideMessage);
keys(["q"], toggleQr);
/** The card goes with every passage in it: closing it never uncovers another. */
function closeOffers() {
  for (const passage of [...listenOffers.value])
    listening.dismiss(passage);
}
if (listening.supported) {
  keys(["e"], toggleListening);
  keys(["v"], () => {
    const first = listenOffers.value[0];
    if (first)
      listening.show(first);
  });
  keys([LIVE_KEYS.closePassage], closeOffers);
}
if (OFFERS_HIGHLIGHT)
  keys(["h"], () => (highlighting.value = !highlighting.value));
onKeyStroke("Escape", () => {
  highlighting.value = false;
});
// Another screen comes clean (another click of the same slide does not).
watch(() => onAirKey.value.replace(/@\d+$/, ""), () => {
  marks.value = [];
});

const serviceShortcuts = computed<ShortcutGroup[]>(() => [
  {
    title: "Avanzar",
    items: [
      {
        keys: ["→", "Espacio"],
        label: "Siguiente diapositiva (también el control remoto)",
      },
      {
        keys: ["←"],
        label: "Diapositiva anterior",
      },
      {
        keys: ["Inicio", "Fin"],
        label: "Primera / última diapositiva del culto",
      },
      {
        keys: ["1…9"],
        label: "Esa diapositiva de lo que está al aire",
      },
      {
        keys: kbdsOf(LIVE_KEYS.allSlides),
        label: "Ver todas las diapositivas",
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
      {
        keys: kbdsOf(LIVE_KEYS.removeSlide),
        label: "Quitar lo que está al aire: esa diapositiva o todo el elemento",
      },
      {
        keys: kbdsOf(LIVE_KEYS.removeNext),
        label: "Quitar lo siguiente, sin proyectarlo",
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
            {
              keys: kbdsOf(LIVE_KEYS.closePassage),
              label: "Cerrar esa cita sin mostrarla",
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
        keys: kbdsOf(LIVE_KEYS.content),
        label: "Contenido: la diapositiva, en vez del negro o el logo",
      },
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
        keys: ["Z"],
        label: "Maximizar: solo lo que está al aire y lo siguiente / volver",
      },
      {
        keys: kbdsOf(LIVE_KEYS.projector),
        label: "Abrir el proyector / cerrarlo (dos veces)",
      },
      {
        keys: ["F"],
        label: "Presentar en esta pantalla",
      },
    ],
  },
  {
    title: "Opciones",
    items: [
      {
        keys: kbdsOf(LIVE_KEYS.options),
        label: "Abrir «Opciones»",
      },
      ...(offersTv.value
        ? [
            {
              keys: kbdsOf(LIVE_KEYS.tv),
              label: "Proyectar en un televisor",
            },
          ]
        : []),
      {
        keys: kbdsOf(LIVE_KEYS.messages),
        label: "Todos los mensajes",
      },
      ...(quick.value
        ? []
        : [
            {
              keys: kbdsOf(LIVE_KEYS.share),
              label: "Compartir el enlace",
            },
            {
              keys: kbdsOf(LIVE_KEYS.remote),
              label: "Mando en el teléfono",
            },
            {
              keys: kbdsOf(LIVE_KEYS.atril),
              label: "Conectar con SúperBiblia",
            },
            {
              keys: kbdsOf(LIVE_KEYS.edit),
              label: "Editar el culto",
            },
          ]),
      {
        keys: kbdsOf(LIVE_KEYS.resetTime),
        label: "Poner el cronómetro en cero",
      },
      {
        keys: kbdsOf(LIVE_KEYS.remove),
        label: `${quick.value ? "Terminar la proyección" : "Terminar el culto"} (dos veces)`,
      },
      {
        keys: ["Ctrl", "Z"],
        label: "Deshacer, mientras se ve el aviso",
      },
      {
        keys: kbdsOf(LIVE_KEYS.help),
        label: "Ver estos atajos",
      },
    ],
  },
]);
const shortcutGroups = computed<ShortcutGroup[]>(() => (quick.value
  ? [
      serviceShortcuts.value[0]!,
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
            keys: kbdsOf(LIVE_KEYS.saveQuick),
            label: "Guardar como culto",
          },
          {
            keys: kbdsOf(LIVE_KEYS.edit),
            label: "Volver a donde estabas",
          },
          {
            keys: ["I"],
            label: "Insertar un himno, una cita o un texto",
          },
        ],
      },
      serviceShortcuts.value[2]!,
      serviceShortcuts.value[3]!,
    ]
  : serviceShortcuts.value));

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
  <div class="relative flex h-dvh flex-col overflow-hidden bg-muted text-default">
    <!-- The order of the service: a panel beside «Al aire», or on a phone a
      drawer from its button. -->
    <DefineOrder>
      <nav
        ref="orderNav"
        v-scroll-fade.parent
        aria-label="Orden del culto"
        class="@container flex flex-col gap-1"
      >
        <template v-for="block in orderBlocks" :key="block.kind === 'item' ? block.item.id : `s:${block.section.id}`">
          <!-- A section: its name over its elements, as in the editor. -->
          <div :class="block.kind === 'section' ? 'flex flex-col gap-1' : 'contents'">
            <p v-if="block.kind === 'section'" class="px-2 pt-2 text-[0.8125rem] font-semibold text-muted">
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
                class="flex w-full items-center gap-3 rounded-item p-2 text-start text-sm"
                :class="[
                  entry.item.id === live?.itemId ? 'bg-primary/12' : 'hover:bg-elevated',
                  i < (live?.itemIndex ?? 0) ? 'opacity-60' : '',
                  needsFix(entry) ? 'pe-11' : '',
                ]"
                :aria-current="entry.item.id === live?.itemId ? 'step' : undefined"
                :data-order-item="entry.item.id"
                :disabled="!entry.screens.length"
                @click="orderOpen = false; goToItem(entry.item.id)"
              >
                <CultoOrderThumb :entry="entry" class="w-21 @max-[16rem]:w-16" :ring="entry.item.id === live?.itemId ? 'on-air' : undefined" />
                <!-- Its title, cut to one line, and below what it is and how
                  many slides it has. What was added during
                  the service says so there too. -->
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-[0.9375rem] font-semibold leading-5 text-highlighted" :title="plainCase(rowTitle(entry))" data-order-title>{{ plainCase(rowTitle(entry)) }}</span>
                  <span class="flex flex-wrap items-center gap-x-2 text-xs leading-5 tabular-nums text-muted">
                    <span
                      v-if="entry.status === 'error'"
                      class="flex items-center gap-1 text-warning"
                      :title="entry.error"
                      data-order-count
                    >
                      <UIcon name="i-tabler-alert-triangle" class="size-4 shrink-0" aria-hidden="true" />
                      No disponible
                    </span>
                    <span v-else class="min-w-0 truncate" data-order-count>{{ kindLabel(entry.item) }} · {{ entry.screens.length === 1 ? '1 diapositiva' : `${entry.screens.length} diapositivas` }}</span>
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
                v-if="needsFix(entry)"
                color="neutral"
                variant="soft"
                size="sm"
                square
                icon="i-tabler-pencil"
                class="absolute end-1.5 top-1/2 -translate-y-1/2"
                :aria-label="`${fixLabel(entry.item)}: ${entry.label}`"
                :title="fixLabel(entry.item)"
                @click="orderOpen = false; fix(entry.item.id)"
              />
            </CultoSwipeRow>
          </div>
        </template>
      </nav>
    </DefineOrder>
    <DefineAllSlides>
      <UButton
        color="neutral"
        variant="outline"
        size="xs"
        icon="i-tabler-layout-grid"
        aria-label="Ver todas las diapositivas"
        :title="`Ver todas las diapositivas (${kbdText(LIVE_KEYS.allSlides)})`"
        aria-haspopup="dialog"
        class="shrink-0"
        data-all-slides
        @click="openSlides"
      >
        <!-- In the narrowest panel, its icon alone: the title stays whole. -->
        <span class="@max-[17.5rem]:hidden">Ver todas</span>
        <CultoKeys :combo="LIVE_KEYS.allSlides" class="@max-[17.5rem]:hidden" />
      </UButton>
    </DefineAllSlides>
    <DefineOptions>
      <UDropdownMenu
        v-model:open="optionsOpen"
        :items="optionItems"
        :ui="{ itemTrailingKbds: 'kbd-hint' }"
        :content="{ align: 'end', sideOffset: 6 }"
      >
        <UButton
          color="neutral"
          variant="outline"
          size="lg"
          icon="i-tabler-dots"
          class="shrink-0 max-lg:size-10 max-lg:justify-center max-lg:p-0"
          aria-label="Opciones"
          data-options-button
          data-guia="vivo-opciones"
        >
          <span class="max-lg:hidden">Opciones</span>
          <CultoKeys :combo="LIVE_KEYS.options" class="max-xl:hidden" />
        </UButton>
      </UDropdownMenu>
    </DefineOptions>
    <!-- The header, in one line on a computer (NN/g: visibility of system
      status next to the control it belongs to): that it is live, what, the
      time; what is connected, each with its state on its button; and the
      actions. On a phone the time takes the name's place, and the actions
      are icons. In the free projection, the way back goes first. -->
    <header class="z-40 flex shrink-0 flex-wrap items-center gap-2 border-b border-default bg-default px-3 pb-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] max-sm:gap-x-1.5 lg:flex-nowrap lg:gap-2">
      <div class="flex min-w-0 items-center gap-2" :class="quick ? 'max-lg:w-full lg:flex-1' : 'flex-1'">
        <UButton
          v-if="quick"
          color="neutral"
          variant="ghost"
          size="lg"
          icon="i-tabler-arrow-left"
          aria-label="Volver"
          class="shrink-0"
          @click="leave"
        >
          <span class="max-sm:hidden">Volver</span>
          <CultoKeys :combo="LIVE_KEYS.edit" class="max-xl:hidden" />
        </UButton>
        <div class="flex min-w-0 flex-1 items-center gap-x-3 gap-y-1 max-md:flex-col max-md:items-start">
          <!-- Red is «on air» here; green is left to what is connected. -->
          <span class="flex shrink-0 items-center gap-1.5 rounded-full bg-[#c9222e] px-2.5 py-1 text-[0.8125rem] font-bold leading-none text-white" data-live-tag>
            <span class="size-2 rounded-full bg-white" aria-hidden="true" />
            En vivo
            <!-- On a computer, a button of its own says it. -->
            <span
              v-if="phones && !isLarge"
              class="tabular-nums"
              role="status"
              data-phones
            >
              <span aria-hidden="true">· {{ phones }}</span>
              <span class="sr-only">{{ followers }}</span>
            </span>
          </span>
          <h1
            class="min-w-0 truncate text-lg font-bold text-highlighted"
            :class="quick ? 'max-md:max-w-full' : 'max-md:sr-only'"
            :title="!quick && liveCulto ? cultoWhen(liveCulto) : undefined"
          >
            {{ quick ? 'Proyección libre' : (liveCulto?.title ?? 'Culto') }}
          </h1>
          <span class="flex shrink-0 items-baseline gap-2 whitespace-nowrap tabular-nums leading-none md:gap-2.5" data-times>
            <span class="text-xl font-bold text-highlighted max-md:text-lg max-md:leading-none">{{ clock }}</span>
            <span class="text-sm text-muted"><span role="timer" aria-label="Tiempo transcurrido">{{ elapsed }}</span><span class="max-xl:hidden">{{ quick ? ' de proyección' : ' de culto' }}</span></span>
          </span>
        </div>
        <UButton
          v-if="quick && items.length"
          color="neutral"
          variant="soft"
          size="lg"
          icon="i-tabler-device-floppy"
          aria-label="Guardar como culto"
          class="shrink-0"
          @click="saveAsService"
        >
          <span class="max-sm:hidden">Guardar como culto</span>
          <CultoKeys :combo="LIVE_KEYS.saveQuick" class="max-xl:hidden" />
        </UButton>
      </div>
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
          :class="[connected ? 'text-highlighted' : '', quick ? 'max-sm:px-2.5' : 'max-lg:size-10 max-lg:justify-center max-lg:p-0']"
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
            <template v-else-if="connected">Proyector<span class="max-sm:sr-only xl:max-[90rem]:sr-only"> conectado</span></template>
            <template v-else>Abrir proyector</template>
          </span>
          <CultoKeys :combo="LIVE_KEYS.projector" class="max-xl:hidden" />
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
          v-if="phones"
          color="success"
          variant="soft"
          size="lg"
          icon="i-tabler-device-mobile"
          class="tabular-nums text-highlighted"
          :ui="{ leadingIcon: 'text-success' }"
          :title="`${followers}: compartir el enlace`"
          @click="showShare = true"
        >
          <span aria-hidden="true">{{ phones }}<span class="max-xl:hidden">{{ phones === 1 ? ' teléfono' : ' teléfonos' }}</span></span>
          <span class="sr-only" role="status" data-phones>{{ followers }}</span>
        </UButton>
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
      <CultoListenChip
        v-if="listening.supported && !quick"
        v-model:follow="listenSettings.follow"
        v-model:paint="listenSettings.paint"
        v-model:auto="listenSettings.auto"
        class="max-md:hidden"
        :device-id="listenSettings.deviceId"
        :status="listenStatus"
        :error="listenError"
        :heard="listenHeard"
        :devices="listenDevices"
        @device="listening.setDevice"
        @start="startListening"
        @retry="startListening"
        @stop="askToStop"
      />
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
        <UButton
          size="lg"
          icon="i-tabler-plus"
          color="neutral"
          variant="outline"
          :class="quick ? 'max-lg:flex-1 max-lg:justify-center max-sm:px-2.5' : 'max-lg:size-10 max-lg:justify-center max-lg:p-0'"
          aria-label="Insertar"
          :ui="{ leadingIcon: quick ? 'max-[24rem]:hidden' : '' }"
          data-guia="vivo-insertar"
          @click="showInsert = true"
        >
          <span :class="{ 'max-lg:sr-only': !quick }">Insertar</span> <UKbd value="I" class="kbd-hint" />
        </UButton>
        <UButton
          v-if="!beside && flat.length"
          color="neutral"
          variant="outline"
          size="lg"
          icon="i-tabler-list-numbers"
          class="size-10 shrink-0 justify-center p-0"
          :aria-label="orderTitle"
          :title="orderTitle"
          aria-haspopup="dialog"
          data-guia="vivo-orden"
          data-order-open
          @click="orderOpen = true"
        />
        <Options v-if="isLarge || !quick" />
      </div>
    </header>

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

    <!-- The same frame as the editor: the order on the left, the slide in the
      middle, what comes next on the right; the controls under it all. What
      is on air is as large as fits, so nothing needs scrolling. -->
    <template v-else>
      <main ref="vivoGrid" class="relative grid min-h-0 flex-1 p-3 md:p-4" :style="vivoColumns">
        <template v-if="beside">
          <CultoPanel
            :title="orderTitle"
            data-guia="vivo-orden"
            class="min-h-0"
            body-class="flex-1 min-h-0 overflow-y-auto p-2 soft-scrollbar"
          >
            <template #sub>
              <span data-slides-total>{{ slidesTotal }}</span>
            </template>
            <template #actions>
              <AllSlides />
            </template>
            <Order />
          </CultoPanel>
          <CultoResizeHandle
            v-if="asideMax > ASIDE_MIN"
            v-model="vivoLayout.asideWidth"
            label="Ancho del orden del culto"
            :min="ASIDE_MIN"
            :max="asideMax"
            :initial="ASIDE_WIDTH"
          />
          <!-- No room to give: only the space between the two. -->
          <span v-else aria-hidden="true" />
        </template>

        <div class="live-stage soft-scrollbar" data-air-column>
          <div class="live-stage__grid">
            <section class="live-stage__now" aria-label="Al aire" data-air-panel>
              <div class="live-stage__head">
                <h2
                  v-if="liveEntry"
                  id="v-live"
                  class="flex min-w-0 flex-1 items-center gap-2"
                  data-on-air-title
                >
                  <span class="shrink-0 font-bold text-[#c9222e] dark:text-[#ff8f92]">Al aire</span>
                  <CultoMomentTile :item="liveEntry.item" size="sm" />
                  <span class="min-w-0 truncate font-bold text-highlighted" :title="onAirName ?? undefined">{{ onAirName }}</span>
                  <span class="live-stage__place" :class="{ 'max-sm:hidden': onAirMessage || frozen }" data-on-air-place>{{ focusNow?.place }}</span>
                </h2>
                <div class="flex shrink-0 items-center gap-0.5">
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
                    <CultoKeys :combo="LIVE_KEYS.hideMessage" class="max-xl:hidden" />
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
                      variant="ghost"
                      size="sm"
                      class="tabular-nums max-xl:size-9 max-xl:justify-center max-xl:p-0"
                      :aria-label="`Tamaño del texto: ${Math.round(liveScale * 100)} %`"
                      title="Tamaño del texto (+ y −)"
                    >
                      <span class="font-bold">Aa</span>
                      <span class="kbd-hint flex gap-0.5 max-[90rem]:hidden" data-keys><UKbd value="+" size="sm" /><UKbd value="−" size="sm" /></span>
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
                    v-if="liveEntry"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    icon="i-tabler-pencil"
                    class="max-xl:size-9 max-xl:justify-center max-xl:p-0"
                    :aria-label="airFixLabel"
                    :title="airFixLabel"
                    data-air-edit
                    @click="fix(liveEntry?.item.id)"
                  >
                    <!-- But on a computer, the pencil alone. -->
                    <span class="max-xl:hidden">{{ airFixLabel }}</span>
                    <UKbd value="C" size="sm" class="kbd-hint max-xl:hidden" />
                  </UButton>
                  <CultoRemoveMenu
                    v-if="liveEntry && live"
                    v-model:open="airRemoveOpen"
                    :name="onAirName ?? ''"
                    :count="liveEntry.screens.length"
                    label="Quitar lo que está al aire"
                    @slide="takeOutAt(liveIndex)"
                    @item="takeOut(liveEntry.item.id, null)"
                  >
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      icon="i-tabler-trash"
                      class="max-xl:size-9 max-xl:justify-center max-xl:p-0"
                      aria-label="Quitar lo que está al aire"
                      :title="`Quitar la diapositiva o todo el elemento (${kbdText(LIVE_KEYS.removeSlide)})`"
                      data-air-remove
                    >
                      <span class="max-xl:hidden">Quitar</span>
                      <UKbd :value="kbdText(LIVE_KEYS.removeSlide)" size="sm" class="kbd-hint max-xl:hidden" />
                    </UButton>
                  </CultoRemoveMenu>
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    icon="i-tabler-arrows-maximize"
                    class="max-xl:size-9 max-xl:justify-center max-xl:p-0"
                    aria-label="Maximizar"
                    title="Solo lo que está al aire y lo siguiente"
                    aria-haspopup="dialog"
                    data-focus-open
                    @click="setFocus(true)"
                  >
                    <span class="max-2xl:sr-only">Maximizar</span>
                    <UKbd value="Z" size="sm" class="kbd-hint max-xl:hidden" />
                  </UButton>
                </div>
              </div>
              <div
                ref="liveWrapRef"
                data-guia="vivo-al-aire"
                class="live-wrap w-full overflow-hidden rounded-item ring-3"
                :class="[projectorMode === 'content' ? 'ring-error' : 'ring-warning', { 'live-wrap--present': isFullscreen }]"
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
              <!-- The element's slides (on air in red, the next one dashed, the
                ones shown dimmed). -->
              <ol
                ref="stripRef"
                v-scroll-fade-x
                class="live-stage__strip -mx-1 flex gap-2.5 overflow-x-auto p-1 [scrollbar-width:none]"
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
            </section>

            <!-- What comes: what leading a service looks out for. -->
            <section class="live-stage__next" aria-label="Siguiente" data-next-panel>
              <h2 class="live-stage__head">
                <span class="shrink-0 font-bold text-primary">Siguiente</span>
                <span v-if="focusNext" class="live-stage__place ms-auto" data-next-count>{{ focusNext.place }}</span>
                <CultoRemoveMenu
                  v-if="nextUp && nextCard"
                  v-model:open="nextRemoveOpen"
                  :name="nextCard.title"
                  :count="nextCard.count"
                  label="Quitar lo siguiente, sin proyectarlo"
                  @slide="takeOutAt(nextAt)"
                  @item="takeOut(nextUp.s.itemId, null)"
                >
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    icon="i-tabler-trash"
                    class="min-h-9 min-w-9 shrink-0 justify-center px-1.5"
                    aria-label="Quitar lo siguiente, sin proyectarlo"
                    :title="`Quitar lo siguiente, sin proyectarlo (${kbdText(LIVE_KEYS.removeNext)})`"
                    data-next-remove
                  >
                    <CultoKeys :combo="LIVE_KEYS.removeNext" class="max-xl:hidden" />
                  </UButton>
                </CultoRemoveMenu>
              </h2>
              <div class="live-stage__peek overflow-hidden rounded-item ring-2 ring-primary/60">
                <CultoScreen v-if="focusNext" :screen="focusNext.screen" />
                <div v-else class="grid aspect-video place-items-center bg-default text-lg font-semibold text-highlighted" data-next-end>
                  {{ endLabel }}
                </div>
              </div>
              <p v-if="focusNext?.changes" class="flex items-center gap-2.5 rounded-item bg-(--color-tangerine-300) px-3 py-2 font-semibold text-(--color-tangerine-950)" data-next-changes>
                <UIcon name="i-tabler-arrows-exchange" class="size-5 shrink-0" aria-hidden="true" />
                <span class="min-w-0 truncate" :title="focusNext.title">Cambia a: {{ focusNext.title }}</span>
              </p>
              <div v-if="liveNotes" class="rounded-item bg-default px-4 py-3 shadow-card" data-live-notes>
                <h3 class="text-sm text-muted">
                  Notas para quien dirige
                </h3>
                <p class="whitespace-pre-line text-lg leading-snug text-highlighted">
                  {{ liveNotes }}
                </p>
              </div>
            </section>
          </div>
        </div>

        <CultoListenOffers
          v-if="listenOffers.length"
          class="absolute inset-x-3 bottom-3 z-20 mx-auto w-max"
          :offers="listenOffers"
          :versions="bible.versions"
          :version-id="bible.currentId"
          @show="listening.show"
          @close="closeOffers"
          @version="listening.choose"
        />
      </main>
      <CultoLiveControls
        v-model:mode="projectorMode"
        :modes="projectorModes"
        :before="beforeLabel"
        :after="afterLabel"
        @next="next"
        @prev="prev"
      />
    </template>

    <!-- Not the whole height: what is on air stays in sight above it. -->
    <UDrawer
      v-if="!beside"
      v-model:open="orderOpen"
      :title="orderTitle"
      :description="slidesTotal"
      :content="{ onInteractOutside: keepForUndo }"
      :ui="{
        content: 'max-h-[70dvh]',
        container: 'min-h-0 gap-3 overflow-hidden',
        description: 'mt-0 tabular-nums',
        body: '-mx-2 min-h-0 overflow-y-auto pb-[env(safe-area-inset-bottom,0px)]',
      }"
      close
    >
      <template #actions>
        <AllSlides />
      </template>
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
          Ya no se reconocerán las citas que se digan, ni las diapositivas seguirán la lectura. Puedes volver a activarlo en «Opciones».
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
    <CultoLiveFocus
      :open="focusOpen && flat.length > 0"
      :transition="!MORPHS"
      :name="quick ? 'Proyección libre' : (liveCulto?.title ?? 'Culto')"
      :clock="clock"
      :elapsed="elapsed"
      :now="focusNow"
      :next="focusNext"
      :end="endLabel"
      :first="!prevCard"
      :steps="focusSteps"
      :live-index="liveIndex"
      :mode="projectorMode"
      :modes="projectorModes"
      :notes="liveNotes"
      :message-left="messageLeft"
      @update:open="setFocus($event)"
      @update:mode="projectorMode = $event"
      @next="next"
      @prev="prev"
      @go="goTo"
      @hide-message="hideMessage"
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
    </CultoLiveFocus>
    <CultoLiveSlides
      :open="slidesOpen"
      :transition="!MORPHS"
      :entries="entries"
      :flat="flat"
      :live-index="liveIndex"
      :next-index="nextAt"
      @update:open="setSlides($event)"
      @choose="chooseSlide"
      @remove="takeOutAt"
      @remove-item="id => takeOut(id, null)"
    />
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
/* «Ver todas» and «Maximizar»: the panel grows into the dialog and back. Each
   picture keeps its proportions from the top, cut to the box, instead of
   stretching. */
::view-transition-group(culto-slides),
::view-transition-group(culto-focus) {
  z-index: 1;
  overflow: clip;
  border-radius: var(--radius-panel, 1rem);
  background: var(--ui-bg);
  animation-duration: 380ms;
  animation-timing-function: cubic-bezier(0.3, 0.7, 0.1, 1);
}
::view-transition-image-pair(culto-slides),
::view-transition-image-pair(culto-focus) {
  overflow: clip;
}
::view-transition-old(culto-slides),
::view-transition-new(culto-slides),
::view-transition-old(culto-focus),
::view-transition-new(culto-focus) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: left top;
  animation-duration: 240ms;
}
.live-wrap {
  position: relative;
}
/* On air and next, sized by the room there is (container units), so both show
   whole with the controls under them. --w is the width of what is on air:
   what the height leaves once the lines around it have theirs (--rest).
   Beside each other; upright, one under the other. */
.live-stage {
  container: stage / size;
  min-width: 0;
  min-height: 0;
  /* Room for the rings, which the scroll would cut. */
  margin: -4px;
  padding: 4px;
  overflow-y: auto;
}
.live-stage__grid {
  --gap: 1.25rem;
  --rest: 8.75rem;
  --w: min(100cqw * 0.67, max((100cqh - var(--rest)) * 16 / 9, min(100cqw * 0.55, 30rem)));
  display: grid;
  grid-template-columns: var(--w) minmax(0, calc(var(--w) * 0.75));
  gap: 0.75rem var(--gap);
  justify-content: center;
}
.live-stage__now,
.live-stage__next {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
.live-stage__head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.25rem;
}
/* The name keeps its room: «Diapositiva 3 de 4» gives way when narrow. */
.live-stage__now,
.live-stage__next {
  container-type: inline-size;
}
.live-stage__place {
  flex: 0 1000 auto;
  min-width: 0;
  overflow: hidden;
  font-size: 0.875rem;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ui-text-muted);
}
@container (max-width: 43rem) {
  .live-stage__now .live-stage__place {
    display: none;
  }
}
/* On a small phone, the actions and the name matter more than the tile. */
@container (max-width: 24rem) {
  .live-stage__now .live-stage__head .moment-tile {
    display: none;
  }
}
.live-stage__strip {
  flex-shrink: 0;
}
@container stage (max-aspect-ratio: 11/10) {
  .live-stage__grid {
    --rest: 16.75rem;
    --w: min(100cqw, max((100cqh - var(--rest)) / 1.75 * 16 / 9, 15rem));
    grid-template-columns: var(--w);
  }
  .live-stage__peek {
    width: 75%;
  }
}
/* Little height: without the strip, the slides are larger. */
@container stage (max-height: 27rem) {
  .live-stage__grid {
    --rest: 3.5rem;
  }
  .live-stage__strip {
    display: none;
  }
}
@container stage (max-height: 27rem) and (max-aspect-ratio: 11/10) {
  .live-stage__grid {
    --rest: 10.75rem;
    --w: min(100cqw, max((100cqh - var(--rest)) / 1.75 * 16 / 9, 11rem));
  }
  /* The slides are narrower than the window: only they, not their headings. */
  .live-stage__grid {
    grid-template-columns: 100cqw;
  }
  .live-stage__now .live-wrap:not(:fullscreen) {
    width: var(--w);
    margin-inline: auto;
  }
  .live-stage__peek {
    width: calc(var(--w) * 0.75);
    margin-inline: auto;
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
