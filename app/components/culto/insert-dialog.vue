<script setup lang="ts">
import type { CultoItem } from "~~/lib/culto";

import { SCREEN_TEMPLATES } from "~/stores/culto";
import { MARKDOWN_TEMPLATE } from "~/utils/culto/markdown";
import { itemLook, MOMENT_TINTS } from "~/utils/culto/moment";

// Live insertion during the service, in two ways:
// - quick: type a hymn number, a Bible reference or any text, Enter.
//   Whatever is typed is understood in every way it can be (12 → hymn 12,
//   or the text "12"), the likeliest first.
// - with every tool: a hymn, a reading, a screen (blank or a ready-made
//   one) or slides, or any quick suggestion («Ajustar»), opened in the same
//   editor as the service's right panel (the passage picker, the version,
//   how a reading is split, a screen's design, texts, styles, background…),
//   with the screens it will give, before it is inserted.
export type InsertWhere = "now" | "next" | "end";

const emit = defineEmits<{ (e: "insert", item: CultoItem, where: InsertWhere): void }>();
const open = defineModel<boolean>("open", { required: true });
const culto = useCultoStore();
const bible = useBibleStore();
const songbook = useSongbookStore();
const { songs } = storeToRefs(useSongStore());

const text = ref("");
const where = ref<InsertWhere>("now");
const choice = ref(0);

type Option = { kind: string; label: string; detail: string; make: () => CultoItem };
const readingOptions = ref<Option[]>([]);

// The Bible readings of what is typed (async: the book index is in the
// worker), as SúperBiblia's "Ir a": every valid passage it can be, the
// likeliest first ("jn123" → Juan 1:23, Juan 12:3).
watchDebounced(text, async (value) => {
  readingOptions.value = [];
  const typed = value.trim();
  if (!typed || /^\d+$/.test(typed) || typed.includes("\n") || typed.length > 40)
    return;
  try {
    const list = await bible.predict(typed);
    if (typed !== text.value.trim())
      return;
    const version = bible.versions.find(v => v.id === bible.currentId)?.label ?? "";
    readingOptions.value = list.filter(s => !s.isBook).slice(0, 3).map(s => ({
      kind: "Lectura",
      label: s.label,
      detail: version,
      make: () => culto.newReading(s.label, bible.currentId, { inserted: true }),
    }));
  }
  catch {
    // No Bibles on this site: only hymns and text.
  }
}, { debounce: 150 });

const options = computed<Option[]>(() => {
  const typed = text.value.trim();
  if (!typed)
    return [];
  const list: Option[] = [];
  if (/^\d+$/.test(typed)) {
    const n = Number(typed);
    const song = songs.value[n - 1];
    if (song) {
      list.push({
        kind: "Himno",
        label: `${n} · ${song.title}`,
        detail: songbook.currentSongbook?.name ?? "",
        make: () => culto.newHymn(songbook.currentId, n, { inserted: true }),
      });
    }
  }
  list.push(...readingOptions.value);
  const lines = typed.split("\n");
  list.push({
    kind: "Texto",
    label: lines[0]!.length > 60
      ? `${lines[0]!.slice(0, 60)}…`
      : lines[0]!,
    detail: "Se reparte en las diapositivas que haga falta",
    make: () => culto.newScreen(undefined, { body: typed, inserted: true }),
  });
  return list;
});

watch(options, () => {
  if (choice.value >= options.value.length)
    choice.value = 0;
});

// ------------------------------------------------------------ with every tool

/** The quick field, to come back to it. */
const quickField = ref<{ $el?: HTMLElement } | null>(null);
// Its ✕ centred while it is one line; by the first line once it grows.
const quickMultiline = ref(false);
watch(text, async () => {
  await nextTick();
  const area = quickField.value?.$el?.querySelector("textarea");
  quickMultiline.value = !!area && area.offsetHeight > 52;
});
/** The element being prepared in the editor; none: the quick way. */
const draft = ref<CultoItem | null>(null);
const { entries } = useCultoScreens(() => draft.value
  ? [draft.value]
  : []);
const draftEntry = computed(() => entries.value[0] ?? null);
const ready = computed(() => draftEntry.value?.status === "ready" && draftEntry.value.screens.length > 0);

const KIND_TITLES: Record<CultoItem["kind"], string> = {
  hymn: "Insertar un himno",
  reading: "Insertar una lectura",
  screen: "Insertar una pantalla",
  slides: "Insertar diapositivas",
  markdown: "Insertar diapositivas en Markdown",
};
const dialogTitle = computed(() => draft.value
  ? KIND_TITLES[draft.value.kind]
  : "Insertar");

function edit(item: CultoItem) {
  draft.value = item;
  focusFirstField();
}
function propose(changes: Partial<CultoItem>) {
  if (draft.value) {
    draft.value = {
      ...draft.value,
      ...changes,
    } as CultoItem;
  }
}
function back() {
  draft.value = null;
  nextTick(() => quickField.value?.$el?.querySelector("textarea")?.focus());
}

/** A quick suggestion, opened in the editor to adjust it first. */
function adjust(i = choice.value) {
  const option = options.value[i];
  if (option)
    edit(option.make());
}

const typedHymn = computed(() => /^\d+$/.test(text.value.trim())
  ? Number(text.value.trim())
  : 0);
// None yet (0): it is found by number, title or lyric in the editor.
const newHymn = () => edit(culto.newHymn(songbook.currentId, typedHymn.value || 0, { inserted: true }));
/** A hymn not chosen yet: no screens to show, nor a problem. */
const choosingHymn = computed(() => draft.value?.kind === "hymn" && !draft.value.songId);
const newReading = () => edit(culto.newReading("", bible.currentId, { inserted: true }));
const newSlides = () => edit(culto.newSlides("", [], { inserted: true }));
const newMarkdown = () => edit(culto.newMarkdown("", MARKDOWN_TEMPLATE, { inserted: true }));
const screenMenu = computed(() => [
  SCREEN_TEMPLATES.map(t => ({
    label: t.label,
    icon: itemLook({ ...t.item, id: "" }).icon,
    tint: MOMENT_TINTS[t.item.moment ?? "other"] ?? "gray",
    onSelect: () => edit(culto.newScreen(t.item, { inserted: true })),
  })),
  [
    {
      label: "En blanco",
      icon: "i-tabler-file",
      tint: "gray",
      description: "Una pantalla en blanco",
      onSelect: () => edit(culto.newScreen(undefined, { inserted: true })),
    },
  ],
]);

// Opens in the first field, with what it holds selected: ready to type over.
const form = useTemplateRef<HTMLElement>("form");
function focusFirstField() {
  setTimeout(() => {
    const fields = form.value?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), textarea");
    const first = [
      ...fields ?? [],
    ].find(el => el.offsetParent !== null);
    first?.focus();
    first?.select();
  }, 80);
}

// Enter in a field (the passage, the hymn's number…) takes it; the next
// Enter inserts: the button is focused once its screens are ready.
const wantCta = ref(false);
const cta = useTemplateRef<HTMLElement>("cta");
function onFormKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement;
  if (event.key === "Enter" && !event.shiftKey && target.tagName === "INPUT")
    wantCta.value = true;
  else if (event.key.length === 1 || event.key === "Backspace" || event.key === "Delete")
    wantCta.value = false;
}
watch([ready, wantCta], async () => {
  if (!ready.value || !wantCta.value)
    return;
  wantCta.value = false;
  await nextTick();
  cta.value?.querySelector<HTMLElement>("[data-cta]")?.focus();
});

// ------------------------------------------------------------ open, insert

watch(open, (isOpen) => {
  if (isOpen) {
    text.value = "";
    choice.value = 0;
    where.value = "now";
    draft.value = null;
    wantCta.value = false;
    if (!bible.loaded)
      bible.refresh();
  }
});

function submit() {
  if (draft.value) {
    if (!ready.value)
      return;
    // A plain copy: the store keeps it, not this dialog's reactive draft.
    emit("insert", JSON.parse(JSON.stringify(draft.value)) as CultoItem, where.value);
  }
  else {
    const option = options.value[choice.value];
    if (!option)
      return;
    emit("insert", option.make(), where.value);
  }
  open.value = false;
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    adjust();
  }
  else if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submit();
  }
  else if (e.key === "ArrowDown" && options.value.length) {
    e.preventDefault();
    choice.value = (choice.value + 1) % options.value.length;
  }
  else if (e.key === "ArrowUp" && options.value.length) {
    e.preventDefault();
    choice.value = (choice.value - 1 + options.value.length) % options.value.length;
  }
}

const whereItems: { label: string; description: string; value: InsertWhere }[] = [
  { label: "Ahora", description: "y volver aquí", value: "now" },
  { label: "Después de este elemento", description: "sin mostrarlo todavía", value: "next" },
  { label: "Al final", description: "del culto", value: "end" },
];
</script>

<template>
  <UModal
    v-model:open="open"
    :title="dialogTitle"
    :ui="{ content: draft ? 'sm:max-w-3xl' : 'sm:max-w-2xl' }"
  >
    <template #body>
      <AppDialogAbout>
        {{ draft ? 'Las mismas herramientas que en el panel del culto. Así quedará:' : 'Un número de himno, una cita (Jn 3:16, Sal 46:1-7) o cualquier texto; o elige qué agregar.' }}
      </AppDialogAbout>
      <!-- With every tool: the screens it will give, then the editor. -->
      <div
        v-if="draft && draftEntry"
        v-scroll-fade.parent
        class="flex flex-col gap-5"
        data-insert-editor
      >
        <section class="flex flex-col gap-2" aria-label="Cómo quedará">
          <h3 class="text-xs font-bold uppercase tracking-wider text-muted">
            Cómo quedará
            <template v-if="draftEntry.status === 'ready'">
              · {{ draftEntry.screens.length }} {{ draftEntry.screens.length === 1 ? 'diapositiva' : 'diapositivas' }}
            </template>
          </h3>
          <p v-if="choosingHymn" class="rounded-item bg-muted px-3 py-2 text-sm text-muted">
            Busca el himno abajo: por número, título o una frase de la letra.
          </p>
          <p v-else-if="draftEntry.status === 'error'" class="rounded-item bg-warning/10 px-3 py-2 text-sm font-medium text-warning" data-insert-problem>
            {{ draftEntry.error }}
          </p>
          <div v-else-if="draftEntry.status === 'loading' && !draftEntry.screens.length" class="grid aspect-video max-h-40 place-items-center rounded-item bg-muted">
            <UIcon name="i-tabler-loader-2" class="size-6 animate-spin opacity-60" aria-label="Preparando" />
          </div>
          <p v-else-if="!draftEntry.screens.length" class="rounded-item bg-muted px-3 py-2 text-sm text-muted">
            Todavía no tiene diapositivas.
          </p>
          <ol
            v-else
            v-scroll-fade
            class="soft-scrollbar grid max-h-56 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4"
            data-insert-preview
          >
            <li v-for="(s, i) in draftEntry.screens" :key="i" class="relative overflow-hidden rounded-tile ring-1 ring-default">
              <CultoScreen :screen="s" />
              <span class="absolute bottom-1 left-1 grid h-5 min-w-5 place-items-center rounded-full bg-black/70 px-1 text-[0.68rem] font-bold text-white tabular-nums">{{ i + 1 }}</span>
            </li>
          </ol>
        </section>

        <div ref="form" @keydown="onFormKeydown">
          <CultoItemEditor
            :entry="draftEntry"
            live
            @change="propose"
            @reference-done="wantCta = true"
          />
        </div>

        <URadioGroup
          v-model="where"
          :items="whereItems"
          legend="Dónde"
          orientation="horizontal"
          variant="card"
        />
      </div>

      <!-- The quick way. -->
      <div v-else v-scroll-fade.parent class="flex flex-col gap-4">
        <UTextarea
          ref="quickField"
          v-model="text"
          :rows="1"
          autoresize
          :maxrows="6"
          size="xl"
          autofocus
          placeholder="12, jn 3:16, Oremos por…"
          class="w-full"
          aria-label="Qué insertar"
          :ui="{ base: 'pe-10', trailing: quickMultiline ? 'items-start pt-0' : 'items-center' }"
          @keydown="onKeydown"
        >
          <template v-if="text" #trailing>
            <AppClearButton label="Borrar" @clear="text = ''" />
          </template>
        </UTextarea>

        <ul
          v-if="options.length"
          class="flex flex-col gap-1"
          role="listbox"
          aria-label="Qué es"
        >
          <li
            v-for="(o, i) in options"
            :key="o.kind + o.label"
            role="option"
            :aria-selected="i === choice"
            class="flex items-center gap-3 rounded-item py-2 ps-3 pe-2 cursor-pointer"
            :class="i === choice ? 'bg-primary/10 ring-1 ring-primary' : 'hover:bg-muted'"
            @click="choice = i"
          >
            <UBadge color="neutral" variant="soft" :label="o.kind" />
            <span class="flex-1 min-w-0 flex flex-col">
              <span class="font-semibold truncate">{{ o.label }}</span>
              <span v-if="o.detail" class="text-xs opacity-70 truncate">{{ o.detail }}</span>
            </span>
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-tabler-adjustments"
              label="Ajustar"
              :aria-label="`Ajustar antes de insertar: ${o.label}`"
              data-insert-adjust
              @click.stop="adjust(i)"
            />
          </li>
        </ul>

        <div class="flex flex-col gap-2">
          <span class="text-xs font-bold text-muted">O elige qué agregar, con todas las herramientas</span>
          <div class="flex flex-wrap gap-2">
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-music"
              label="Himno"
              data-insert-kind="hymn"
              @click="newHymn"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-book"
              label="Lectura"
              data-insert-kind="reading"
              @click="newReading"
            />
            <CultoAddGrid :items="screenMenu" label="Insertar una pantalla" :content="{ align: 'start' }">
              <UButton
                color="neutral"
                variant="outline"
                icon="i-tabler-presentation"
                label="Pantalla"
                trailing-icon="i-tabler-chevron-down"
                data-insert-kind="screen"
              />
            </CultoAddGrid>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-slideshow"
              label="Diapositivas (PDF o imágenes)"
              data-insert-kind="slides"
              @click="newSlides"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-tabler-markdown"
              label="Markdown"
              data-insert-kind="markdown"
              @click="newMarkdown"
            />
          </div>
        </div>

        <URadioGroup
          v-model="where"
          :items="whereItems"
          legend="Dónde"
          orientation="horizontal"
          variant="card"
        />
      </div>
    </template>
    <template #footer>
      <div ref="cta" class="w-full flex items-center justify-between gap-3">
        <UButton
          v-if="draft"
          color="neutral"
          variant="ghost"
          icon="i-tabler-arrow-left"
          label="Volver"
          @click="back"
        />
        <span v-else class="text-xs opacity-70 hidden sm:inline">
          <UKbd value="↵" /> insertar · <UKbd value="ctrl" /><UKbd value="↵" /> ajustar · <UKbd value="↑" /> <UKbd value="↓" /> elegir · <UKbd value="⇧" /><UKbd value="↵" /> nueva línea
        </span>
        <UButton
          data-cta
          size="lg"
          icon="i-tabler-plus"
          label="Insertar"
          :disabled="draft ? !ready : !options.length"
          @click="submit"
        />
      </div>
    </template>
  </UModal>
</template>
