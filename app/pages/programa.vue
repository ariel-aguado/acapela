<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";
import type { Program } from "~/utils/culto/program";
import type { RelayNow } from "~/utils/culto/relay";
import type { Screen } from "~/utils/culto/screens";
import type { CultoItem } from "~~/lib/culto";

import { cultoWhen } from "~/stores/culto";
import { decodeProgram, encodeProgram, passageKey, programUrl } from "~/utils/culto/program";
import { fetchRoomProgram, followRoom, qrSvg, roomUrl, siteOrigin } from "~/utils/culto/relay";
import { blocksOf } from "~/utils/culto/sections";
import { DEFAULT_THEME } from "~~/lib/culto";

// A service's program, received as a link from the church's group: the
// order, and each element as text to read (the hymn's lyric, the reading,
// what the screens say) or as the screens themselves, as projected. Kept on
// the phone and readable offline; opening a newer link of the same service
// replaces it. With a room (?sala=…, from the link or the QR on the screen)
// it follows the service live: what is on air is marked and kept in view,
// and a change of the order arrives by itself.
useHead({ title: "Programa del culto" });

const route = useRoute();
const router = useRouter();
const programs = useProgramsStore();
const songStore = useSongStore();
const fontStore = useFontStore();
const { fontSize } = storeToRefs(fontStore);
const { show: toast } = useUndoToast();

const failed = ref(false);
const receiving = ref(false);

/** The program of a room, from the relay. */
async function fromRoom(code: string): Promise<Program | null> {
  try {
    const found = await fetchRoomProgram(code);
    return found
      ? await decodeProgram(`#${found.program}`)
      : null;
  }
  catch {
    return null;
  }
}

/** A link opened: its program (in the «#», or the room's), kept on the phone. */
async function receiveFromLink() {
  const hash = window.location.hash;
  const sala = typeof route.query.sala === "string" && /^[A-Z2-9]{6}$/.test(route.query.sala)
    ? route.query.sala
    : undefined;
  if (!hash.startsWith("#v") && !sala)
    return;
  receiving.value = true;
  let program = hash.startsWith("#v")
    ? await decodeProgram(hash)
    : null;
  if (!program && sala) {
    program = await fromRoom(sala)
      // Offline, a program already received from this room still opens.
      ?? programs.programs.find(p => p.sala === sala) ?? null;
  }
  receiving.value = false;
  if (!program) {
    failed.value = true;
    return;
  }
  const { program: kept, replaced, stale } = programs.receive(program, sala);
  // The program is kept: the link's data leaves the address bar.
  await router.replace({
    path: "/programa",
    query: { id: kept.id },
  });
  if (stale)
    toast("Ya tenías una versión más nueva de este programa.");
  else if (replaced)
    toast("Programa actualizado.");
}

const program = computed<Program | null>(() => {
  const id = typeof route.query.id === "string"
    ? route.query.id
    : "";
  return (id && programs.byId(id)) || programs.featured?.program || programs.sorted[0] || null;
});
const others = computed(() => programs.sorted.filter(p => p.id !== program.value?.id));

const items = computed(() => program.value?.items ?? []);
const { entries } = useCultoScreens(items, {
  theme: () => program.value?.theme ?? DEFAULT_THEME,
  passages: () => program.value?.passages ?? {},
});
const byId = computed(() => new Map(entries.value.map(e => [e.item.id, e])));

/** Text to read or the screens as projected; kept for next time. */
const view = useLocalStorage<"text" | "screens">("programView", "text");

// ------------------------------------------------------------ live

/** What is on air, while connected to this program's room. */
const onAir = ref<RelayNow | null>(null);
const connected = ref(false);
/**
 * The console ended the service: "shown" while this phone followed it (the
 * end screen comes up), "quiet" when it had ended before (only the badge
 * says so). On air again, it goes on.
 */
const ended = ref<"shown" | "quiet" | null>(null);
/** Keep what is on air in view; a scroll by hand stops it until asked again. */
const follow = ref(true);

let stop: (() => void) | null = null;
watch(() => program.value?.sala, (sala) => {
  stop?.();
  stop = null;
  onAir.value = null;
  connected.value = false;
  ended.value = null;
  if (!sala || !import.meta.client)
    return;
  stop = followRoom(sala, {
    status: value => (connected.value = value),
    now: (now) => {
      onAir.value = now;
      ended.value = null;
    },
    end: (fresh) => {
      onAir.value = null;
      if (ended.value !== "shown")
        ended.value = fresh ? "shown" : "quiet";
      if (fresh)
        closePresentation();
    },
    program: async (rev) => {
      const current = program.value;
      if (!current || rev <= current.rev)
        return;
      const newer = await fromRoom(sala);
      if (newer && newer.id === current.id && newer.rev > current.rev) {
        programs.receive(newer, sala);
        toast("El orden del culto se actualizó.");
      }
    },
  });
}, { immediate: true });
onBeforeUnmount(() => stop?.());

const live = computed(() => !!onAir.value && !onAir.value.black && !!onAir.value.itemId);
/** The message over the screen (an alert, a notice…), as projected now. */
const shownMessage = useRelayMessage(onAir, () => program.value?.theme);
const MESSAGE_ICONS: Record<string, string> = {
  alert: "i-tabler-alert-triangle",
  notice: "i-tabler-speakerphone",
  notification: "i-tabler-bell",
  congrats: "i-tabler-confetti",
  welcome: "i-tabler-heart-handshake",
  prayer: "i-tabler-pray",
  countdown: "i-tabler-clock",
  ticker: "i-tabler-news",
};
function isOnAir(itemId: string) {
  return live.value && onAir.value!.itemId === itemId;
}
function isScreenOnAir(itemId: string, key: string | undefined) {
  return live.value && onAir.value!.key === `${itemId}:${key}`;
}
/** In the text, the stanza on air (the chorus, wherever it is sung). */
function isPieceOnAir(entry: ItemScreens, screen: Screen) {
  if (!isOnAir(entry.item.id) || screen.type !== "lyric")
    return false;
  const at = entry.keys.findIndex(k => onAir.value!.key === `${entry.item.id}:${k}`);
  const shown = entry.screens[at];
  return shown?.type === "lyric" && shown.slide.html === screen.slide.html;
}

function scrollToOnAir() {
  if (!live.value)
    return;
  const target = document.querySelector("[data-on-air-screen]")
    ?? document.querySelector("[data-on-air-piece]")
    ?? document.getElementById(`p-${onAir.value!.itemId}`);
  target?.scrollIntoView({
    behavior: "smooth",
    block: target.hasAttribute("id")
      ? "start"
      : "center",
  });
}
watch(() => [onAir.value?.key, onAir.value?.black, view.value], async () => {
  if (!follow.value)
    return;
  await nextTick();
  // The row marks it at once; the page then scrolls to it.
  if (live.value)
    jump(onAir.value!.itemId!, true, false);
  scrollToOnAir();
});
function resumeFollow() {
  follow.value = true;
  scrollToOnAir();
}
/** A scroll by hand (a finger or the wheel) means: let me read. */
function scrolledByHand() {
  if (live.value)
    follow.value = false;
}
const blocks = computed(() => blocksOf(items.value, program.value?.sections ?? []));

/** A hymn's chorus is projected after every stanza: read once. */
function textScreens(entry: ItemScreens): Screen[] {
  const seen = new Set<string>();
  return entry.screens.filter((s) => {
    if (s.type !== "lyric")
      return true;
    if (seen.has(s.slide.html))
      return false;
    seen.add(s.slide.html);
    return true;
  });
}

/** A reading reads as one text, verse by verse, as it came with the program. */
function passageOf(item: CultoItem) {
  return item.kind === "reading"
    ? program.value?.passages[passageKey(item.reference, item.versionId || undefined)] ?? null
    : null;
}

// ------------------------------------------------------------ the map and the list
// The row of elements on top and the page under it move together: scrolling
// the page marks (and brings into the row) the element being read; sliding
// the row, once it stops, takes the page to the element in its middle.

const scroller = ref<HTMLElement | null>(null);
const stickyBar = ref<HTMLElement | null>(null);
const map = ref<HTMLElement | null>(null);
/** The element being read: the one across a line a third of the way down what is in sight. */
const reading = ref<string | null>(null);
/** Until then, a scroll is ours (a jump, centring the row), not a hand's. */
let listMovedByUs = 0;
let mapMovedByUs = 0;

function elementInView(): string | null {
  const root = scroller.value;
  if (!root)
    return null;
  const top = stickyBar.value?.getBoundingClientRect().bottom ?? 0;
  const line = top + (window.innerHeight - top) / 3;
  let found: string | null = null;
  for (const el of root.querySelectorAll<HTMLElement>("[data-program-item]")) {
    if (el.getBoundingClientRect().top > line)
      break;
    found = el.id.slice(2);
  }
  return found ?? entries.value[0]?.item.id ?? null;
}

/** Brings an element's chip to the middle of the row. */
function centreChip(id: string, smooth = true) {
  const row = map.value;
  const chip = row?.querySelector<HTMLElement>(`[data-map-item="${id}"]`);
  if (!row || !chip)
    return;
  const left = row.scrollLeft + chip.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - chip.offsetWidth) / 2;
  if (Math.abs(left - row.scrollLeft) < 2)
    return;
  mapMovedByUs = Date.now() + 700;
  row.scrollTo({
    left,
    behavior: smooth ? "smooth" : "auto",
  });
}

let listFrame = 0;
function onListScroll() {
  if (listFrame)
    return;
  listFrame = requestAnimationFrame(() => {
    listFrame = 0;
    // On the way to a chosen element, the row stays where it was.
    if (Date.now() < listMovedByUs)
      return;
    const id = elementInView();
    if (id && id !== reading.value) {
      reading.value = id;
      centreChip(id);
    }
  });
}

const onMapSettled = useDebounceFn(() => {
  const row = map.value;
  if (!row || Date.now() < mapMovedByUs)
    return;
  const middle = row.getBoundingClientRect().left + row.clientWidth / 2;
  let nearest: { id: string; distance: number } | null = null;
  for (const chip of row.querySelectorAll<HTMLElement>("[data-map-item]")) {
    const rect = chip.getBoundingClientRect();
    const distance = Math.abs(rect.left + rect.width / 2 - middle);
    if (!nearest || distance < nearest.distance)
      nearest = { id: chip.dataset.mapItem!, distance };
  }
  if (nearest && nearest.id !== reading.value)
    jump(nearest.id, false);
}, 300);
function onMapScroll() {
  if (Date.now() >= mapMovedByUs)
    onMapSettled();
}

/** Goes to an element (from its chip: the chip comes to the middle too). */
function jump(id: string, centre = true, scroll = true) {
  reading.value = id;
  listMovedByUs = Date.now() + 900;
  if (centre)
    centreChip(id);
  if (scroll)
    document.getElementById(`p-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ------------------------------------------------------------ full screen
// The screens one at a time, as large as the phone allows, as in the
// church: slid or tapped on the sides to pass them, and, live, following
// the screen by themselves. Over the whole app; the browser's full screen
// (and landscape) where it can.

/** Every screen of the service in order, each with its element. */
const allScreens = computed(() => entries.value.flatMap(entry => entry.screens.map((screen, i) => ({
  entry,
  screen,
  i,
  key: entry.keys[i],
}))));
const presenting = ref(false);
const at = ref(0);
const presenter = ref<HTMLElement | null>(null);
const shownScreen = computed(() => allScreens.value[Math.min(at.value, allScreens.value.length - 1)] ?? null);
/** Where the screen on air is in the list, while live. */
const onAirIndex = computed(() => live.value
  ? allScreens.value.findIndex(s => onAir.value!.key === `${s.entry.item.id}:${s.key}`)
  : -1);
const controlsShown = ref(true);
let wentFullscreen = false;

async function present(itemId?: string, i = 0) {
  let index = -1;
  if (itemId)
    index = allScreens.value.findIndex(s => s.entry.item.id === itemId && s.i === i);
  else if (follow.value && onAirIndex.value >= 0)
    index = onAirIndex.value;
  else if (reading.value)
    index = allScreens.value.findIndex(s => s.entry.item.id === reading.value);
  // A screen chosen by hand: the screen on air no longer leads.
  if (itemId && index !== onAirIndex.value && live.value)
    follow.value = false;
  at.value = Math.max(0, index);
  controlsShown.value = true;
  presenting.value = true;
  await nextTick();
  presenter.value?.focus();
  try {
    if (presenter.value?.requestFullscreen && !document.fullscreenElement) {
      await presenter.value.requestFullscreen({ navigationUI: "hide" });
      wentFullscreen = true;
      // Only some phones let a page turn itself; the others rotate by hand.
      await (window.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
    }
  }
  catch {}
}

function closePresentation() {
  if (!presenting.value)
    return;
  presenting.value = false;
  if (wentFullscreen && document.fullscreenElement)
    document.exitFullscreen().catch(() => {});
  wentFullscreen = false;
  // Back in the list, where the presentation was.
  const id = shownScreen.value?.entry.item.id;
  if (id) {
    nextTick(() => {
      if (follow.value && live.value)
        scrollToOnAir();
      else
        jump(id);
    });
  }
}

// Leaving the browser's full screen (the back gesture) closes it too.
useEventListener(document, "fullscreenchange", () => {
  if (!document.fullscreenElement && presenting.value && wentFullscreen) {
    wentFullscreen = false;
    closePresentation();
  }
});

function step(by: number) {
  const next = Math.min(allScreens.value.length - 1, Math.max(0, at.value + by));
  if (next === at.value)
    return;
  at.value = next;
  if (live.value)
    follow.value = next === onAirIndex.value;
}
function resumeFollowHere() {
  follow.value = true;
  if (onAirIndex.value >= 0)
    at.value = onAirIndex.value;
}
watch(onAirIndex, (index) => {
  if (presenting.value && follow.value && index >= 0)
    at.value = index;
});
/** The screen on air in black: black here too, while following it. */
const presentBlack = computed(() => follow.value && connected.value && !!onAir.value?.black);

onKeyStroke((e) => {
  if (!presenting.value)
    return;
  if ([
    "ArrowRight",
    "ArrowDown",
    "PageDown",
    " ",
  ].includes(e.key)) {
    e.preventDefault();
    step(1);
  }
  else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) {
    e.preventDefault();
    step(-1);
  }
  else if (e.key === "Escape") {
    closePresentation();
  }
});

// A slide to the side passes the screen; a tap on a side, too; in the
// middle, it shows or hides the controls.
let pointerStart: { x: number; y: number } | null = null;
function onPresenterDown(e: PointerEvent) {
  pointerStart = { x: e.clientX, y: e.clientY };
}
function onPresenterUp(e: PointerEvent) {
  const start = pointerStart;
  pointerStart = null;
  if (!start || (e.target as Element).closest("button"))
    return;
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    step(dx < 0
      ? 1
      : -1);
    return;
  }
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10)
    return;
  const third = window.innerWidth / 3;
  if (e.clientX < third)
    step(-1);
  else if (e.clientX > third * 2)
    step(1);
  else
    controlsShown.value = !controlsShown.value;
}
onBeforeUnmount(() => {
  if (wentFullscreen && document.fullscreenElement)
    document.exitFullscreen().catch(() => {});
});

// ------------------------------------------------------------ passing it on
// The same link the church shared, from this phone: to send it to someone
// (by WhatsApp…) who opens it without scanning the QR. It carries the
// program (and its room, to follow the service live).
const showShare = ref(false);
const shareUrl = ref("");
watch([
  showShare,
  () => program.value?.id,
  () => program.value?.rev,
], async () => {
  const p = program.value;
  if (!showShare.value || !p)
    return;
  shareUrl.value = "";
  const { sala, ...data } = JSON.parse(JSON.stringify(p)) as Program;
  const encoded = await encodeProgram(data as Program);
  shareUrl.value = sala
    ? `${roomUrl(sala)}#${encoded}`
    : programUrl(siteOrigin(), encoded);
});
const shareShort = computed(() => program.value?.sala
  ? roomUrl(program.value.sala)
  : "");
const shareQr = computed(() => showShare.value && shareShort.value
  ? qrSvg(shareShort.value)
  : "");
const shareMessage = computed(() => program.value
  ? `Programa del culto: ${program.value.title} · ${cultoWhen(program.value)}.\nÁbrelo en el teléfono para seguir el culto:\n${shareUrl.value}`
  : shareUrl.value);

function removeProgram(p: Program) {
  const copy = JSON.parse(JSON.stringify(p)) as Program;
  programs.remove(p.id);
  toast(`Se quitó «${p.title}».`, {
    label: "Deshacer",
    run: () => programs.receive(copy),
  });
}

onMounted(() => {
  songStore.getSongs();
  receiveFromLink();
});
// The element being read, once the page has its elements (and after a
// change of program).
watch(() => entries.value.map(e => e.item.id).join(), async () => {
  await nextTick();
  reading.value = null;
  onListScroll();
}, { immediate: true });

// The first time a program is opened, how to follow it (see
// utils/guide-tours.ts).
onMounted(() => useGuide().autoStart("programa"));
</script>

<template>
  <div
    ref="scroller"
    class="page-scroll"
    @wheel.passive="scrolledByHand"
    @touchmove.passive="scrolledByHand"
    @scroll.passive="onListScroll"
  >
    <div class="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-4">
      <div v-if="receiving" class="flex justify-center py-16">
        <UIcon name="i-tabler-loader-2" class="size-10 animate-spin text-primary" aria-label="Abriendo el programa" />
      </div>

      <div v-else-if="failed && !program" class="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <AppEmptyIllustration class="w-36" />
        <p class="text-lg font-bold">
          Este enlace no se pudo abrir
        </p>
        <p class="text-muted">
          Puede que se haya cortado al copiarlo. Pide que lo compartan de nuevo.
        </p>
      </div>

      <div v-else-if="!program" class="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <AppEmptyIllustration class="w-36" />
        <p class="text-lg font-bold">
          Aún no tienes el programa de un culto
        </p>
        <p class="max-w-md text-muted">
          Cuando tu iglesia comparta el enlace del programa en el grupo, ábrelo: aparecerá aquí y podrás seguir el culto desde el teléfono, también sin conexión.
        </p>
      </div>

      <template v-else>
        <header class="program-head relative rounded-panel px-5 py-5 pe-32 text-white">
          <p v-if="program.theme.churchName" class="text-sm font-semibold text-[#f4b740]">
            {{ program.theme.churchName }}
          </p>
          <h1 class="font-lyric text-[1.75rem] leading-tight font-bold">
            {{ program.title }}
          </h1>
          <p class="text-white/75 first-letter:uppercase">
            {{ cultoWhen(program) }}
          </p>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-tabler-share"
            label="Compartir"
            class="absolute end-3 top-3 rounded-full bg-white/12 text-white hover:bg-white/20"
            aria-label="Compartir el programa con otra persona"
            data-program-share
            data-guia="programa-compartir"
            @click="showShare = true"
          />
          <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/60">
            <span>{{ items.length }} {{ items.length === 1 ? "elemento" : "elementos" }}</span>
            <span
              v-if="program.sala"
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
              :class="live ? 'bg-[#f4b740] text-[#17142b]' : connected ? 'bg-white/15 text-white' : 'bg-white/10 text-white/60'"
              role="status"
              data-program-live
              data-guia="programa-ahora"
            >
              <span class="size-1.5 rounded-full" :class="live ? 'bg-[#17142b] animate-pulse' : connected ? 'bg-white' : 'bg-white/50'" />
              {{ ended ? "El culto terminó" : live ? "En vivo: siguiendo la pantalla" : connected ? (onAir?.black ? "En vivo: pantalla en negro" : "Conectado: esperando que empiece") : "Sin conexión en vivo" }}
            </span>
          </p>
        </header>

        <div ref="stickyBar" class="sticky top-0 z-10 -mx-4 flex flex-col gap-2 bg-(--app-canvas)/90 px-4 py-2 backdrop-blur">
          <div class="flex items-center gap-2">
            <div
              class="flex flex-1 rounded-full bg-elevated p-1"
              role="tablist"
              aria-label="Cómo verlo"
              data-guia="programa-vista"
            >
              <button
                v-for="v in [{ id: 'text', label: 'Texto', icon: 'i-tabler-align-left' }, { id: 'screens', label: 'Diapositivas', icon: 'i-tabler-presentation' }]"
                :key="v.id"
                type="button"
                role="tab"
                class="flex flex-1 items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition-colors"
                :class="view === v.id ? 'bg-default text-highlighted shadow-sm' : 'text-muted'"
                :aria-selected="view === v.id"
                @click="view = v.id as 'text' | 'screens'"
              >
                <UIcon :name="v.icon" class="size-4" />
                {{ v.label }}
              </button>
            </div>
            <UButton
              color="neutral"
              variant="soft"
              size="lg"
              square
              class="rounded-full"
              icon="i-tabler-arrows-maximize"
              aria-label="Ver las diapositivas a pantalla completa"
              title="Pantalla completa"
              :disabled="!allScreens.length"
              data-guia="programa-presentar"
              data-program-present
              @click="present()"
            />
          </div>
          <nav
            ref="map"
            class="program-map flex gap-1.5 overflow-x-auto pb-1"
            aria-label="Orden del culto"
            data-guia="programa-mapa"
            @scroll.passive="onMapScroll"
          >
            <button
              v-for="entry in entries"
              :key="`m-${entry.item.id}`"
              type="button"
              class="flex shrink-0 items-center gap-1.5 rounded-full py-1 ps-1 pe-3 text-sm font-medium transition-colors"
              :class="reading === entry.item.id ? 'bg-primary text-inverted' : 'bg-elevated'"
              :aria-current="reading === entry.item.id ? 'location' : undefined"
              :data-map-item="entry.item.id"
              @click="jump(entry.item.id)"
            >
              <CultoMomentTile :item="entry.item" size="sm" />
              <span class="max-w-40 truncate">{{ entry.item.kind === 'hymn' ? entry.item.songId : entry.label }}</span>
            </button>
          </nav>
        </div>

        <template v-for="block in blocks" :key="block.kind === 'section' ? block.section.id : block.item.id">
          <h2 v-if="block.kind === 'section'" class="-mb-2 px-1 text-sm font-bold text-muted">
            {{ block.section.title }}
          </h2>
          <template v-for="item in block.kind === 'section' ? block.items : [block.item]" :key="item.id">
            <article
              v-if="byId.get(item.id)"
              :id="`p-${item.id}`"
              class="program-item scroll-mt-28 rounded-panel bg-default p-4 shadow-card"
              :class="{ 'program-item--live': isOnAir(item.id) }"
              :data-program-item="item.kind"
              :data-on-air="isOnAir(item.id) || undefined"
            >
              <header class="mb-3 flex items-center gap-3">
                <CultoMomentTile :item="item" />
                <div class="min-w-0 flex-1">
                  <h3 class="truncate font-semibold text-highlighted">
                    {{ byId.get(item.id)!.label }}
                  </h3>
                  <p v-if="passageOf(item)?.version" class="text-xs text-muted">
                    {{ passageOf(item)!.version }}
                  </p>
                </div>
                <span v-if="isOnAir(item.id)" class="shrink-0 rounded-full bg-[#f4b740] px-2.5 py-0.5 text-xs font-bold text-[#17142b]">Ahora</span>
              </header>

              <div v-if="byId.get(item.id)!.status === 'loading' && !byId.get(item.id)!.screens.length" class="flex justify-center py-6">
                <UIcon name="i-tabler-loader-2" class="size-6 animate-spin text-primary" aria-label="Cargando" />
              </div>
              <p v-else-if="byId.get(item.id)!.status === 'error'" class="text-sm text-muted">
                {{ item.kind === 'reading' ? 'Búscalo en tu Biblia: el texto no vino con el programa.' : byId.get(item.id)!.error }}
              </p>

              <!-- As text -->
              <div
                v-else-if="view === 'text'"
                class="program-text font-lyric"
                :style="{ fontSize: `${Math.max(16, Math.round(fontSize * 0.9))}px` }"
              >
                <p v-if="passageOf(item)" class="program-verses">
                  <span v-for="v in passageOf(item)!.verses.filter(r => r.text.trim())" :key="`${v.chapter}:${v.verse}`">
                    <sup>{{ v.verseRangeEnd ? `${v.verse}-${v.verseRangeEnd}` : v.verse }}</sup>{{ v.text }}
                  </span>
                </p>
                <template v-else>
                  <div
                    v-for="(screen, i) in textScreens(byId.get(item.id)!)"
                    :key="i"
                    class="program-piece"
                    :class="{ 'program-piece--live': isPieceOnAir(byId.get(item.id)!, screen) }"
                    :data-on-air-piece="isPieceOnAir(byId.get(item.id)!, screen) || undefined"
                  >
                    <template v-if="screen.type === 'lyric'">
                      <p class="program-label">
                        {{ screen.slide.label }}
                      </p>
                      <div v-html="screen.slide.html" />
                    </template>
                    <template v-else-if="screen.type === 'page'">
                      <p v-if="screen.eyebrow" class="program-label">
                        {{ screen.eyebrow }}
                      </p>
                      <p v-if="screen.title" class="font-bold">
                        {{ screen.title }}
                      </p>
                      <div v-if="screen.html" class="program-verses" v-html="screen.html" />
                      <p v-if="screen.reference" class="program-label">
                        {{ screen.reference }}
                      </p>
                    </template>
                    <p v-else class="text-sm text-muted">
                      Diapositiva {{ i + 1 }}: se ve en la pantalla del templo.
                    </p>
                  </div>
                </template>
              </div>

              <!-- As projected -->
              <div v-else class="grid gap-2">
                <template v-for="(screen, i) in byId.get(item.id)!.screens" :key="i">
                  <div v-if="screen.type === 'image'" class="grid aspect-video place-items-center rounded-item bg-elevated text-center text-sm text-muted">
                    Diapositiva {{ i + 1 }}: se ve en la pantalla del templo.
                  </div>
                  <button
                    v-else
                    type="button"
                    class="relative block w-full overflow-hidden rounded-item text-start"
                    :class="{ 'program-screen--live': isScreenOnAir(item.id, byId.get(item.id)!.keys[i]) }"
                    :data-on-air-screen="isScreenOnAir(item.id, byId.get(item.id)!.keys[i]) || undefined"
                    :aria-label="`Ver a pantalla completa: ${byId.get(item.id)!.label}, diapositiva ${i + 1}`"
                    @click="present(item.id, i)"
                  >
                    <CultoScreen :screen="screen" />
                    <Transition name="cmsg">
                      <CultoScreenMessage
                        v-if="shownMessage && isScreenOnAir(item.id, byId.get(item.id)!.keys[i])"
                        :key="shownMessage.key"
                        :message="shownMessage.message"
                        :started-at="shownMessage.startedAt"
                        :theme-font="shownMessage.themeFont"
                        data-program-screen-message
                      />
                    </Transition>
                  </button>
                </template>
              </div>
            </article>
          </template>
        </template>

        <section v-if="others.length" class="flex flex-col gap-2 pt-4" aria-labelledby="p-others">
          <h2 id="p-others" class="px-1 text-sm font-bold text-muted">
            Otros programas
          </h2>
          <div
            v-for="p in others"
            :key="p.id"
            class="flex items-center gap-2 rounded-panel bg-default py-2 ps-4 pe-2 shadow-card"
          >
            <NuxtLink :to="{ path: '/programa', query: { id: p.id } }" class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ p.title }}</span>
              <span class="block truncate text-sm text-muted first-letter:uppercase">{{ cultoWhen(p) }}</span>
            </NuxtLink>
            <UButton
              color="neutral"
              variant="ghost"
              square
              icon="i-tabler-trash"
              :aria-label="`Quitar «${p.title}»`"
              @click="removeProgram(p)"
            />
          </div>
        </section>
        <p class="px-1 pb-2 text-center text-xs text-muted">
          Los programas se guardan en este teléfono y se borran solos dos semanas después del culto.
        </p>
        <!-- The message on the screen, where the screen is not in sight. -->
        <Transition name="program-message">
          <div
            v-if="shownMessage && (view === 'text' || !follow)"
            class="program-message fixed inset-x-3 z-20 mx-auto flex max-w-md items-start gap-3 rounded-panel bg-[#17142b] px-4 py-3 text-white shadow-lg"
            role="status"
            data-program-message
          >
            <UIcon :name="MESSAGE_ICONS[shownMessage.message.kind] ?? 'i-tabler-speakerphone'" class="mt-0.5 size-5 shrink-0 text-[#f4b740]" />
            <div class="min-w-0 flex-1">
              <p class="text-xs font-semibold text-[#f4b740]">
                {{ shownMessage.message.title || "En la pantalla" }}
              </p>
              <p v-if="shownMessage.message.kind !== 'countdown'" class="text-sm leading-snug">
                {{ shownMessage.message.text }}
              </p>
              <p v-else class="text-sm">
                <CultoCountdown :seconds="shownMessage.message.duration" :started-at="shownMessage.startedAt" />
                <template v-if="shownMessage.message.text">
                  · {{ shownMessage.message.text }}
                </template>
              </p>
            </div>
          </div>
        </Transition>
        <button
          v-if="live && !follow"
          type="button"
          class="program-resume fixed left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#17142b] px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
          @click="resumeFollow"
        >
          <UIcon name="i-tabler-player-play-filled" class="size-4 text-[#f4b740]" />
          Seguir la pantalla
        </button>
      </template>
    </div>

    <UModal
      v-model:open="showShare"
      title="Compartir el programa"
    >
      <template #body>
        <AppDialogAbout>
          Envíalo a otra persona: lo abre en su teléfono sin escanear el código, y sigue el culto igual que tú.
        </AppDialogAbout>
        <div v-if="!shareUrl" class="flex justify-center py-6">
          <UIcon name="i-tabler-loader-2" class="size-6 animate-spin text-primary" aria-label="Preparando el enlace" />
        </div>
        <CultoLinkShare
          v-else-if="program"
          :url="shareUrl"
          :message="shareMessage"
          :title="program.title"
          :qr="shareQr"
          :qr-url="shareShort"
        >
          <template #qr>
            <p class="font-semibold">
              O que lo escanee de tu pantalla
            </p>
          </template>
        </CultoLinkShare>
      </template>
    </UModal>

    <Teleport to="body">
      <Transition name="present-ui">
        <div
          v-if="ended === 'shown' && program"
          class="program-ended fixed inset-0 z-[80] flex flex-col items-center justify-center gap-4 px-8 text-center text-white"
          role="dialog"
          aria-modal="true"
          aria-labelledby="program-ended-title"
          data-program-ended
        >
          <AppBrandMark class="size-16 text-[#b9aeff]" />
          <p v-if="program.theme.churchName" class="text-sm font-semibold text-[#f4b740]">
            {{ program.theme.churchName }}
          </p>
          <h2 id="program-ended-title" class="font-lyric text-3xl leading-tight font-bold">
            El culto terminó
          </h2>
          <p class="max-w-sm text-white/75">
            Gracias por acompañarnos en «{{ program.title }}». El programa queda guardado en este teléfono para leerlo cuando quieras.
          </p>
          <div class="mt-2 flex w-full max-w-xs flex-col gap-2">
            <UButton
              block
              size="xl"
              color="neutral"
              class="rounded-full bg-white text-[#17142b] hover:bg-white/90"
              label="Ver el programa"
              @click="ended = 'quiet'"
            />
            <UButton
              block
              size="xl"
              color="neutral"
              variant="ghost"
              class="rounded-full text-white hover:bg-white/15"
              label="Ir al inicio"
              to="/"
            />
          </div>
        </div>
      </Transition>

      <div
        v-if="presenting && shownScreen"
        ref="presenter"
        class="program-present fixed inset-0 z-[70] flex items-center justify-center bg-black text-white outline-none select-none"
        role="dialog"
        aria-modal="true"
        aria-label="Diapositivas del culto a pantalla completa"
        tabindex="-1"
        data-program-presenting
        @pointerdown="onPresenterDown"
        @pointerup="onPresenterUp"
      >
        <div class="program-present__screen">
          <div v-if="shownScreen.screen.type === 'image'" class="grid aspect-video place-items-center text-center text-white/60">
            Diapositiva {{ shownScreen.i + 1 }}: se ve en la pantalla del templo.
          </div>
          <CultoScreen v-else :screen="shownScreen.screen" :black="presentBlack" />
          <Transition name="cmsg">
            <CultoScreenMessage
              v-if="shownMessage && at === onAirIndex"
              :key="shownMessage.key"
              :message="shownMessage.message"
              :started-at="shownMessage.startedAt"
              :theme-font="shownMessage.themeFont"
            />
          </Transition>
        </div>

        <p class="program-present__turn pointer-events-none absolute inset-x-0 bottom-28 flex items-center justify-center gap-2 text-sm text-white/60">
          <UIcon name="i-tabler-device-mobile-rotated" class="size-5" />
          Gira el teléfono para verla más grande
        </p>

        <Transition name="present-ui">
          <div v-if="controlsShown" class="pointer-events-none absolute inset-0 flex flex-col justify-between">
            <div class="program-present__top pointer-events-auto flex items-center gap-3 px-4 pt-3 pb-6">
              <div class="min-w-0 flex-1">
                <p class="truncate font-semibold" data-present-label>
                  {{ shownScreen.entry.label }}
                </p>
                <p class="text-xs text-white/70 tabular-nums" data-present-position>
                  {{ at + 1 }} de {{ allScreens.length }}
                </p>
              </div>
              <span
                v-if="at === onAirIndex"
                class="shrink-0 rounded-full bg-[#f4b740] px-2.5 py-0.5 text-xs font-bold text-[#17142b]"
              >Ahora</span>
              <UButton
                color="neutral"
                variant="ghost"
                class="text-white hover:bg-white/15"
                square
                size="lg"
                icon="i-tabler-x"
                aria-label="Salir de la pantalla completa"
                @click="closePresentation"
              />
            </div>
            <div class="program-present__bottom pointer-events-auto flex items-center justify-center gap-3 px-4 pt-6 pb-4">
              <UButton
                color="neutral"
                variant="ghost"
                class="rounded-full text-white hover:bg-white/15"
                square
                size="xl"
                icon="i-tabler-chevron-left"
                aria-label="Diapositiva anterior"
                :disabled="at === 0"
                @click="step(-1)"
              />
              <button
                v-if="live && !follow"
                type="button"
                class="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold"
                @click="resumeFollowHere"
              >
                <UIcon name="i-tabler-player-play-filled" class="size-4 text-[#f4b740]" />
                Seguir la pantalla
              </button>
              <span v-else-if="live" class="text-sm text-white/70">Siguiendo la pantalla</span>
              <UButton
                color="neutral"
                variant="ghost"
                class="rounded-full text-white hover:bg-white/15"
                square
                size="xl"
                icon="i-tabler-chevron-right"
                aria-label="Diapositiva siguiente"
                :disabled="at >= allScreens.length - 1"
                @click="step(1)"
              />
            </div>
          </div>
        </Transition>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.program-head {
  background: #17142b;
}
.program-map {
  scrollbar-width: none;
}
.program-item--live {
  outline: 3px solid #f4b740;
  outline-offset: 2px;
}
.program-piece--live {
  border-radius: 0.75rem;
  background: color-mix(in oklab, #f4b740 18%, transparent);
  margin-inline: -0.5rem;
  padding: 0.25rem 0.5rem;
}
.program-screen--live {
  outline: 3px solid #f4b740;
  outline-offset: 2px;
}
.program-message {
  top: calc(var(--bar-top) + 0.5rem);
}
.program-message-enter-active,
.program-message-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}
.program-message-enter-from,
.program-message-leave-to {
  opacity: 0;
  transform: translateY(-0.5rem);
}
.program-ended {
  background: #17142b;
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
.program-present__screen {
  /* As large as the phone allows, keeping the screen's 16:9. */
  width: min(100vw, calc(100dvh * 16 / 9));
  /* The message over it, as on the projector. */
  position: relative;
  overflow: hidden;
}
/* Lying down, the screen already fills it. */
@media (orientation: landscape) {
  .program-present__turn {
    display: none;
  }
}
.program-present__top {
  background: linear-gradient(to bottom, rgb(0 0 0 / 0.65), transparent);
  padding-top: max(0.75rem, env(safe-area-inset-top));
}
.program-present__bottom {
  background: linear-gradient(to top, rgb(0 0 0 / 0.65), transparent);
  padding-bottom: max(1rem, env(safe-area-inset-bottom));
}
.present-ui-enter-active,
.present-ui-leave-active {
  transition: opacity 0.2s ease;
}
.present-ui-enter-from,
.present-ui-leave-to {
  opacity: 0;
}
.program-resume {
  bottom: calc(var(--bar-bottom) + 0.75rem);
}
.program-text {
  line-height: var(--reading-line-height, 1.6);
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.program-label {
  font-family: var(--font-display, sans-serif);
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--ui-primary);
  margin-bottom: 0.15rem;
}
.program-verses :deep(sup) {
  font-family: var(--font-display, sans-serif);
  font-size: 0.65em;
  font-weight: 700;
  color: var(--ui-primary);
  margin-inline-end: 0.2em;
}
.program-verses :deep(p) + :deep(p) {
  margin-top: 0.5em;
}
</style>
