<script setup lang="ts">
import type { EmblaCarouselType } from "embla-carousel";

import EmblaCarousel from "embla-carousel";

// Song store
const songStore = useSongStore();
const { songs, songId } = storeToRefs(songStore);

// Worker state (single source of truth for the songbook loading state)
const { status } = useSongbookWorker();

// Font store
const fontStore = useFontStore();
const { fontSize } = storeToRefs(fontStore);

// "Ir al himno" (one dialog for the app, hosted by the bottom navigation)
// and keyboard help
const { open: goToOpen, show: showGoTo } = useGoToHymn();
const showHelp = ref(false);

const total = computed(() => songs.value.length);
const current = computed(() => Number(songId.value) || 1);
const hasPrev = computed(() => current.value > 1);
const hasNext = computed(() => current.value < total.value);

// The hymns side by side, passed with the finger (Embla). The finger drags
// the next one in and can take it back before letting go; a flick passes
// one hymn. Every hymn has its slide, but only the open one, its two
// neighbours and whatever the finger brings into view carry their lyrics:
// a songbook has up to 380 hymns, and drawing them all made the reader slow
// to open and to resize.
const viewport = useTemplateRef<HTMLElement>("viewport");
const embla = shallowRef<EmblaCarouselType>();
const inView = shallowRef(new Set<number>());

function drawn(index: number) {
  return Math.abs(index - (current.value - 1)) <= 1 || inView.value.has(index);
}

watch(viewport, (el) => {
  embla.value?.destroy();
  embla.value = undefined;
  if (!el)
    return;
  const api = EmblaCarousel(el, {
    startIndex: current.value - 1,
    duration: 20,
    dragThreshold: 12,
  });
  // Out of sight (no width) its index means nothing: it would open hymn 1.
  const measured = () => api.rootNode().clientWidth > 0;
  api.on("select", () => {
    if (measured())
      songId.value = api.selectedScrollSnap() + 1;
  });
  // Coming from another page (Buscar, a favourite), Nuxt builds this one
  // out of sight first: Embla measures no width, every hymn on the same
  // spot, and keeps the first. Measured again once it is on screen (or after
  // a rotation, or another songbook), it goes back to the open hymn.
  api.on("reInit", () => {
    if (measured() && api.selectedScrollSnap() !== current.value - 1)
      api.scrollTo(current.value - 1, true);
  });
  api.on("slidesInView", () => {
    inView.value = new Set(api.slidesInView());
  });
  embla.value = api;
}, { flush: "post" });
onBeforeUnmount(() => embla.value?.destroy());

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function goToSong(id: number) {
  embla.value?.scrollTo(id - 1, true);
}

// The hymn capsule (‹ ›), "Ir al himno" and the side list change songId;
// keep the carousel on that hymn.
watch(current, (id) => {
  const api = embla.value;
  if (api && api.selectedScrollSnap() !== id - 1)
    api.scrollTo(id - 1, true);
});

function goPrev() {
  if (hasPrev.value)
    embla.value?.scrollPrev(reducedMotion());
}

function goNext() {
  if (hasNext.value)
    embla.value?.scrollNext(reducedMotion());
}

// Remember opened hymns (Buscar shows them as "Recientes").
watch(
  () => [songId.value, songs.value.length] as const,
  ([id, len]) => {
    if (len > 0)
      songStore.pushRecent(Number(id));
  },
  { immediate: true },
);

// Opening a hymn from a lyric search hit: bring that stanza into view and
// mark it briefly so the eye lands on it.
const { pendingBlock } = storeToRefs(songStore);
async function revealPendingBlock() {
  const target = pendingBlock.value;
  if (!target || target.songId !== current.value || status.value === "loading")
    return;
  pendingBlock.value = null;
  await nextTick();
  await new Promise(r => setTimeout(r, 120));
  const el = document.querySelector<HTMLElement>(`article[data-song="${target.songId}"] [data-block="${target.blockIndex}"]`);
  if (!el)
    return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({
    block: "center",
    behavior: reduce ? "auto" : "smooth",
  });
  el.classList.add("hymn-block--found");
  setTimeout(() => el.classList.remove("hymn-block--found"), 2200);
}
watch([pendingBlock, current, status], revealPendingBlock);
onMounted(revealPendingBlock);

// Keyboard (computers): ← → change hymn, G jumps to a number, ? shows help.
function keyBlocked(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
  return typing || goToOpen.value || showHelp.value || e.ctrlKey || e.metaKey || e.altKey;
}
function readerKey(keys: string[], run: () => void) {
  onKeyStroke(keys, (e) => {
    if (keyBlocked(e))
      return;
    e.preventDefault();
    run();
  }, { dedupe: true });
}
readerKey(["ArrowLeft"], goPrev);
readerKey(["ArrowRight"], goNext);
readerKey(["g", "G"], showGoTo);
readerKey(["?"], () => (showHelp.value = true));

const shortcutGroups = [
  {
    title: "Lectura",
    items: [
      {
        keys: ["←", "→"],
        label: "Himno anterior / siguiente",
      },
      {
        keys: ["G"],
        label: "Ir a un himno por número",
      },
      {
        keys: ["?"],
        label: "Ver estos atajos",
      },
    ],
  },
];

onMounted(async () => {
  // Only fetch songs if:
  // 1. Songs are not yet loaded (empty array)
  // 2. Arriving via page refresh (no navigation state)
  // 3. Not coming from internal search pages
  const router = useRouter();
  const fromInternalPage = router.options.history.state.back;
  const fromPath = typeof fromInternalPage === "string"
    ? fromInternalPage
    : "";
  const isFromSearchPages = fromPath
    && (fromPath.includes("/search") || fromPath.includes("/fully-search"));

  // Fetch songs only if they're empty OR if we're NOT coming from search pages
  if (songs.value.length === 0 || !isFromSearchPages) {
    await songStore.getSongs();
  }
});

// The first time here, the reading's tour (see utils/guide-tours.ts).
onMounted(() => useGuide().autoStart("cantar"));
</script>

<template>
  <div class="flex-1 flex min-h-0 w-full lg:max-w-7xl lg:mx-auto lg:px-4 lg:gap-4">
    <ReaderAside
      class="hidden lg:flex"
      :current="current"
      data-guia="lista-himnos"
      @go="goToSong"
    />
    <div class="flex-1 flex flex-col justify-center items-center relative min-w-0">
      <div v-if="status === 'loading'">
        <UIcon name="i-tabler-loader-2" class="size-10 animate-spin text-primary" aria-label="Cargando" />
      </div>
      <div v-else class="w-full">
        <div ref="viewport" class="reader-viewport">
          <div class="reader-track">
            <div
              v-for="(song, si) in songs"
              :key="song.id"
              class="reader-slide"
            >
              <article
                v-if="song && drawn(si)"
                class="hymn reader-scroll pad-reading-bottom flex flex-col w-full overflow-y-auto"
                :data-song="song.songId"
                :aria-labelledby="`hymn-title-${song.songId}`"
              >
                <header
                  class="pt-2"
                  data-guia="himno"
                >
                  <!-- Same width and grid as the stanzas: the title starts where the
                  lyric does, its number where the stanza numbers do. -->
                  <div class="hymn-head mx-auto w-full max-w-[40rem]" :style="{ '--lyric-size': `${fontSize}px`, 'paddingInline': 'var(--reading-margin)' }">
                    <h2
                      :id="`hymn-title-${song.songId}`"
                      class="hymn-title font-lyric font-semibold"
                      :style="{ fontSize: `${Math.round(fontSize * 1.25)}px`, lineHeight: 1.25 }"
                    >
                      <span class="hymn-title__no text-primary tabular-nums">{{ song.songId }}.</span>
                      <span class="min-w-0 text-balance">{{ song.title }}</span>
                    </h2>
                    <p
                      v-for="(cite, ci) in song.blocks.filter(b => b.kind === 'citation')"
                      :key="`cite-${ci}`"
                      class="hymn-head__sub text-sm opacity-70 mt-0.5"
                    >
                      {{ cite.text.join(" ") }}
                    </p>
                  </div>
                </header>
                <div
                  class="mx-auto w-full max-w-[40rem] font-lyric pt-4 flex flex-col gap-5"
                  :style="{ fontSize: `${fontSize}px`, lineHeight: 'var(--reading-line-height)', paddingInline: 'var(--reading-margin)' }"
                >
                  <template v-for="(block, bi) in song.blocks" :key="`b-${song.songId}-${bi}`">
                    <section
                      v-if="block.kind !== 'citation'"
                      class="hymn-block"
                      :class="block.kind === 'chorus' ? 'hymn-block--chorus' : 'hymn-block--stanza'"
                      :data-block="bi"
                      :aria-label="blockLabel(block) || undefined"
                    >
                      <span class="hymn-block__label" aria-hidden="true">
                        {{ block.kind === 'chorus' ? 'Coro' : block.number }}
                      </span>
                      <div class="hymn-block__text min-w-0" v-html="block.html" />
                    </section>
                  </template>
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>

      <AppShortcutsHelp v-model:open="showHelp" :groups="shortcutGroups" />
    </div>
  </div>
</template>

<style>
/* Each hymn scrolls under the floating capsules and navigation. */
.reader-scroll {
  height: 100dvh;
  padding-top: var(--bar-top);
}

.reader-viewport {
  width: 100%;
  overflow: hidden;
}

/* Sideways the finger belongs to Embla; up and down, to the hymn's own
   scroll, and a pinch still zooms. */
.reader-track {
  display: flex;
  touch-action: pan-y pinch-zoom;
}

.reader-slide {
  flex: 0 0 100%;
  min-width: 0;
  height: 100dvh;
}
</style>
