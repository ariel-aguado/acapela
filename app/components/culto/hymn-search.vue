<script setup lang="ts">
import type { Song } from "~~/lib/types";

import { songsOf } from "~/composables/use-other-songbooks";
import { blockLabel, lyricExcerpt, normalizeLyric } from "~/utils/lyric-match";

// Choosing a hymn of a songbook the way the hymnal's search finds it: by
// its number, a word of its title or a phrase of its lyric (accents and
// capitals aside), the likeliest first, in a list to go through with ↑↓
// and Enter. The chosen one stays shown above, with its first line.
const props = withDefaults(defineProps<{
  songbookId: string;
  placeholder?: string;
}>(), {
  placeholder: "Número, título o una frase de la letra",
});
const emit = defineEmits<{
  /** Enter (or a tap) on a hymn: chosen. */
  done: [];
}>();
const songId = defineModel<number>({ required: true });

const songbook = useSongbookStore();
const { songs: currentSongs } = storeToRefs(useSongStore());

/** The songbook's hymns: this device's songbook, or another one read once. */
const songs = computed<Song[] | null>(() => {
  if (props.songbookId === songbook.currentId)
    return currentSongs.value;
  const sb = songbook.manifest.find(s => s.id === props.songbookId);
  const found = songsOf(props.songbookId, sb?.file);
  return Array.isArray(found)
    ? found
    : null;
});

/** Each hymn's title and blocks, normalized once per songbook. */
const index = computed(() => (songs.value ?? []).map(song => ({
  song,
  title: normalizeLyric(song.title),
  blocks: song.blocks.map(b => b.kind === "citation"
    ? ""
    : normalizeLyric(b.text.join(" "))),
})));

const chosen = computed(() => songs.value?.find(s => s.songId === songId.value) ?? null);
function firstLine(song: Song) {
  return lyricExcerpt(song.blocks.find(b => b.kind !== "citation")?.text[0] ?? "");
}

const query = ref("");
const active = ref(0);
type Hit = { song: Song; line: string; tag: string; score: number };

const hits = computed<Hit[]>(() => {
  const q = normalizeLyric(query.value);
  if (!q)
    return [];
  const out: Hit[] = [];
  // A number: that hymn first, then the ones that start with it (1 → 10, 11…).
  if (/^\d+$/.test(q)) {
    for (const entry of index.value) {
      const n = String(entry.song.songId);
      if (n === q) {
        out.push({
          song: entry.song,
          line: firstLine(entry.song),
          tag: "",
          score: 0,
        });
      }
      else if (n.startsWith(q)) {
        out.push({
          song: entry.song,
          line: firstLine(entry.song),
          tag: "",
          score: 1 + n.length,
        });
      }
    }
  }
  else {
    const words = q.split(" ");
    for (const entry of index.value) {
      const { title, blocks, song } = entry;
      // The title: the whole phrase (from its start, best), or every word.
      let score = title.startsWith(q)
        ? 10
        : title.includes(q)
          ? 20
          : words.every(w => title.includes(w))
            ? 30
            : -1;
      let line = firstLine(song);
      let tag = "";
      if (score < 0) {
        // The lyric: the phrase in a stanza, or every word in one.
        let at = blocks.findIndex(b => b.includes(q));
        score = at >= 0
          ? 40
          : -1;
        if (at < 0) {
          at = blocks.findIndex(b => b && words.every(w => b.includes(w)));
          score = at >= 0
            ? 50
            : -1;
        }
        if (at >= 0) {
          const block = song.blocks[at]!;
          const first = words[0]!;
          line = lyricExcerpt(block.text.find(l => normalizeLyric(l).includes(q))
            ?? block.text.find(l => normalizeLyric(l).includes(first))
            ?? block.text[0]
            ?? "");
          tag = blockLabel(block);
        }
      }
      if (score >= 0) {
        out.push({
          song,
          line,
          tag,
          score: score + song.songId / 10000,
        });
      }
    }
  }
  return out.sort((a, b) => a.score - b.score).slice(0, 8);
});

watch(hits, () => (active.value = 0));

function choose(hit: Hit) {
  songId.value = hit.song.songId;
  query.value = "";
  emit("done");
}

function onKeydown(e: KeyboardEvent) {
  if (!hits.value.length)
    return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    active.value = (active.value + 1) % hits.value.length;
  }
  else if (e.key === "ArrowUp") {
    e.preventDefault();
    active.value = (active.value - 1 + hits.value.length) % hits.value.length;
  }
  else if (e.key === "Enter") {
    e.preventDefault();
    e.stopPropagation();
    choose(hits.value[active.value]!);
  }
}

const listId = useId();
</script>

<template>
  <div class="flex flex-col gap-2" data-hymn-search>
    <!-- The hymn chosen. -->
    <div v-if="chosen" class="flex items-center gap-3 rounded-item bg-elevated px-3 py-2" data-hymn-chosen>
      <span class="grid h-10 min-w-10 shrink-0 place-items-center rounded-tile bg-primary/10 px-1.5 font-bold text-primary tabular-nums">{{ chosen.songId }}</span>
      <span class="flex min-w-0 flex-col">
        <span class="truncate font-semibold">{{ chosen.title }}</span>
        <span class="truncate text-xs text-muted">{{ firstLine(chosen) }}</span>
      </span>
    </div>
    <p v-else-if="songId" class="text-sm text-muted">
      El himno {{ songId }}<template v-if="songs">
        no está en este himnario
      </template>.
    </p>

    <UInput
      v-model="query"
      size="lg"
      icon="i-tabler-search"
      :placeholder="chosen ? 'Cambiar: número, título o letra' : placeholder"
      class="w-full"
      autocomplete="off"
      role="combobox"
      :aria-expanded="hits.length > 0"
      :aria-controls="listId"
      :aria-activedescendant="hits.length ? `${listId}-${active}` : undefined"
      aria-label="Buscar el himno por número, título o letra"
      data-hymn-search-input
      @keydown="onKeydown"
    >
      <template v-if="query" #trailing>
        <AppClearButton label="Borrar la búsqueda" @clear="query = ''" />
      </template>
    </UInput>

    <ul
      v-if="hits.length"
      :id="listId"
      role="listbox"
      aria-label="Himnos encontrados"
      class="flex max-h-72 flex-col gap-0.5 overflow-y-auto rounded-item p-1 ring-1 ring-default"
    >
      <li
        v-for="(h, i) in hits"
        :id="`${listId}-${i}`"
        :key="h.song.songId"
        role="option"
        :aria-selected="i === active"
        class="flex cursor-pointer items-center gap-3 rounded-tile px-2 py-1.5"
        :class="i === active ? 'bg-primary/10' : 'hover:bg-muted'"
        data-hymn-hit
        @mousedown.prevent
        @click="choose(h)"
        @mousemove="active = i"
      >
        <span class="grid h-8 min-w-8 shrink-0 place-items-center rounded-tile bg-elevated px-1 text-sm font-bold tabular-nums">{{ h.song.songId }}</span>
        <span class="flex min-w-0 flex-col">
          <span class="truncate text-sm font-semibold">{{ h.song.title }}</span>
          <span class="truncate text-xs text-muted">
            <template v-if="h.tag">{{ h.tag }} · </template>{{ h.line }}
          </span>
        </span>
      </li>
    </ul>
    <p v-else-if="query.trim() && songs" class="text-sm text-muted">
      Ningún himno de este himnario tiene «{{ query.trim() }}».
    </p>
    <p v-else-if="query.trim()" class="flex items-center gap-2 text-sm text-muted">
      <UIcon name="i-tabler-loader-2" class="size-4 animate-spin" /> Leyendo el himnario…
    </p>
  </div>
</template>
