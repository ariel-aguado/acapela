<script setup lang="ts">
// «Cita bíblica» of the slide editor: the reference is typed («jn 3 16-18»),
// its text is seen in the Bible in use and inserted where the text's cursor
// is (or copied): as a quote (one or two verses) or as a reading (numbered
// verses). The same as SúperBiblia's audience editor (AudienceVersePicker).
const emit = defineEmits<{ insert: [markdown: string]; close: [] }>();

const bible = useBibleStore();
const input = useTemplateRef<HTMLInputElement>("input");
onMounted(() => input.value?.focus());

const raw = ref("");
const typed = refDebounced(raw, 250);
type Verse = { n: number; text: string };
const found = shallowRef<{ label: string; verses: Verse[] } | null>(null);
const loading = ref(false);
let asked = 0;
watch(typed, async (value) => {
  const mine = ++asked;
  if (!value.trim()) {
    found.value = null;
    return;
  }
  loading.value = true;
  try {
    const passage = await bible.passage(value);
    if (mine !== asked)
      return;
    found.value = passage
      ? {
          label: `${passage.label} (${passage.versionId.toUpperCase()})`,
          verses: passage.verses.filter(v => v.text !== "").map(v => ({ n: v.verse, text: v.text })),
        }
      : null;
  }
  catch {
    if (mine === asked)
      found.value = null;
  }
  finally {
    if (mine === asked)
      loading.value = false;
  }
});

/** Lines that Markdown would read as something else stay as text. */
function line(text: string): string {
  return text.replace(/^(\s*)([#>\-*+]|\d+\.)(\s)/, "$1\\$2$3").replace(/^---\s*$/, "—");
}
/** A quote for one or two verses; a reading for more (it can be changed). */
const chosenKind = ref<"cita" | "lectura" | null>(null);
const verses = computed(() => found.value?.verses ?? []);
const kind = computed(() => chosenKind.value ?? (verses.value.length > 2
  ? "lectura"
  : "cita"));
const markdown = computed(() => {
  if (!found.value || !verses.value.length)
    return "";
  const reference = line(found.value.label);
  if (kind.value === "lectura") {
    return [
      `## ${reference}`,
      ...verses.value.map(v => `**${v.n}** ${line(v.text)}`),
    ].join("\n\n");
  }
  return `> ${verses.value.map(v => v.text.trim()).join(" ").replace(/\s+/g, " ")}\n\n${reference}`;
});

const note = ref("");
async function copy() {
  try {
    await navigator.clipboard.writeText(markdown.value);
    note.value = "Copiada: pégala en la diapositiva.";
  }
  catch {
    note.value = "No se pudo copiar.";
  }
}
function insert() {
  if (markdown.value)
    emit("insert", markdown.value);
}
</script>

<template>
  <div
    class="mv"
    role="dialog"
    aria-label="Cita bíblica"
    data-markdown-verse
    @keydown.esc.stop="emit('close')"
  >
    <div class="mv-head">
      <label for="mv-ref">Cita bíblica</label>
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-tabler-x"
        aria-label="Cerrar la cita bíblica"
        @click="emit('close')"
      />
    </div>
    <input
      id="mv-ref"
      ref="input"
      v-model="raw"
      class="mv-input"
      type="text"
      autocomplete="off"
      spellcheck="false"
      placeholder="Escribe la cita: Juan 3:16-18"
      data-markdown-verse-input
      @keydown.enter.prevent="insert"
    >
    <p v-if="raw.trim() && !found && !loading" class="mv-hint">
      Escribe libro, capítulo y, si quieres, versículos (Romanos 8:28, sal 23).
    </p>
    <p v-else-if="loading && !found" class="mv-hint">
      Buscando…
    </p>
    <template v-else-if="found">
      <div class="me-seg mv-kind" role="radiogroup" aria-label="Cómo se inserta">
        <button
          type="button"
          role="radio"
          :aria-checked="kind === 'cita'"
          @click="chosenKind = 'cita'"
        >
          Cita
        </button>
        <button
          type="button"
          role="radio"
          :aria-checked="kind === 'lectura'"
          @click="chosenKind = 'lectura'"
        >
          Lectura
        </button>
      </div>
      <div v-scroll-fade class="mv-preview" data-markdown-verse-preview>
        <p v-if="!verses.length" class="mv-hint">
          Esa cita no está en esta traducción.
        </p>
        <template v-else-if="kind === 'cita'">
          <blockquote>{{ verses.map(v => v.text).join(' ') }}</blockquote>
          <p class="mv-ref">
            {{ found.label }}
          </p>
        </template>
        <template v-else>
          <p class="mv-ref mv-title">
            {{ found.label }}
          </p>
          <p v-for="v in verses" :key="v.n">
            <b>{{ v.n }}</b> {{ v.text }}
          </p>
        </template>
      </div>
      <div class="mv-actions">
        <span class="mv-note" role="status">{{ note }}</span>
        <UButton
          color="neutral"
          variant="outline"
          icon="i-tabler-copy"
          label="Copiar"
          :disabled="!verses.length"
          data-markdown-verse-copy
          @click="copy"
        />
        <UButton
          icon="i-tabler-arrow-bar-to-down"
          label="Insertar"
          :disabled="!verses.length"
          data-markdown-verse-insert
          @click="insert"
        />
      </div>
    </template>
  </div>
</template>

<style>
.mv {
  display: grid;
  gap: 10px;
  margin: 0 12px 10px;
  padding: 12px;
  border-radius: 14px;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg-elevated);
}
.mv-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 650;
  color: var(--ui-text-highlighted);
}
.mv-input {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--ui-border-accented);
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  font-size: 16px;
}
.mv-input:focus-visible {
  outline: 3px solid var(--ui-primary);
  outline-offset: -1px;
}
.mv-hint,
.mv-note {
  margin: 0;
  font-size: 13px;
  color: var(--ui-text-muted);
}
.mv-kind {
  justify-self: start;
}
.mv-preview {
  max-height: 180px;
  overflow-y: auto;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ui-text);
}
.mv-preview p,
.mv-preview blockquote {
  margin: 0 0 6px;
}
.mv-preview blockquote {
  padding-inline-start: 10px;
  border-inline-start: 3px solid var(--ui-border-accented);
}
.mv-ref {
  color: var(--ui-text-muted);
}
.mv-title {
  font-weight: 650;
  color: var(--ui-text-highlighted);
}
.mv-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.mv-note {
  flex: 1;
}
</style>
