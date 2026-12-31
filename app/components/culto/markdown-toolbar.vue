<script setup lang="ts">
import type { MarkdownTool } from "~/utils/culto/markdown-format";

import { MARKDOWN_TOOL_LABELS, MARKDOWN_TOOLS, markdownActive, markdownEdit } from "~/utils/culto/markdown-format";

// La barra de formato del texto de las diapositivas: la misma idea que la
// barra de los talleres de SúperBiblia, con Ligera y Avanzada
// (Ligera y Avanzada), pero cada herramienta escribe Markdown en
// el texto. Nada le quita el foco al texto (en el teléfono el teclado no se
// cierra) y se escribe con insertText. La misma barra está en SúperBiblia (bible/MarkdownToolbar.vue).
const props = defineProps<{
  target: HTMLTextAreaElement | null;
  /** Abajo, encima del teclado (modo enfoque del teléfono). */
  docked?: boolean;
}>();

/** Deshacer y rehacer: los del editor, que también cuentan lo hecho con botones. */
const emit = defineEmits<{ history: [kind: "undo" | "redo"] }>();

const mode = useLocalStorage<"light" | "advanced">("markdown-toolbar-mode", "light");
const isAdvanced = computed(() => mode.value === "advanced");
const groups = computed(() => isAdvanced.value ? MARKDOWN_TOOLS.advanced : MARKDOWN_TOOLS.light);

const ICONS: Record<MarkdownTool, string> = {
  bold: "i-tabler-bold",
  italic: "i-tabler-italic",
  strike: "i-tabler-strikethrough",
  highlight: "i-tabler-highlight",
  title: "i-tabler-h-2",
  bigTitle: "i-tabler-h-1",
  subtitle: "i-tabler-h-3",
  bulletList: "i-tabler-list",
  numberedList: "i-tabler-list-numbers",
  quote: "i-tabler-quote",
  clicks: "i-tabler-click",
  note: "i-tabler-note",
  columns: "i-tabler-columns-2",
  slide: "i-tabler-square-plus",
};

// La línea del cursor, para encender título, lista o cita.
const caret = ref(0);
const text = ref("");
function measure() {
  const el = props.target;
  if (el && document.activeElement === el) {
    caret.value = el.selectionStart;
    text.value = el.value;
  }
}
useEventListener(document, "selectionchange", measure);
useEventListener(() => props.target, "input", measure);

function apply(tool: MarkdownTool) {
  const el = props.target;
  if (!el)
    return;
  const edit = markdownEdit(el.value, el.selectionStart, el.selectionEnd, tool);
  el.focus({ preventScroll: true });
  el.setSelectionRange(edit.from, edit.to);
  const done = edit.text
    ? document.execCommand("insertText", false, edit.text)
    : edit.from === edit.to || document.execCommand("delete");
  if (!done) {
    el.setRangeText(edit.text, edit.from, edit.to, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  el.setSelectionRange(...edit.select);
  measure();
}
function history(kind: "undo" | "redo") {
  props.target?.focus({ preventScroll: true });
  emit("history", kind);
  nextTick(measure);
}
</script>

<template>
  <div
    role="toolbar"
    aria-label="Formato"
    class="mdt"
    :class="{ 'mdt-docked': docked }"
    data-markdown-toolbar
    @mousedown.prevent
  >
    <div v-scroll-fade-x class="mdt-tools">
      <button
        type="button"
        class="mdt-btn"
        aria-label="Deshacer"
        title="Deshacer"
        @click="history('undo')"
      >
        <UIcon name="i-tabler-arrow-back-up" class="size-4.5" />
      </button>
      <button
        type="button"
        class="mdt-btn"
        aria-label="Rehacer"
        title="Rehacer"
        @click="history('redo')"
      >
        <UIcon name="i-tabler-arrow-forward-up" class="size-4.5" />
      </button>
      <template v-for="(group, gi) in groups" :key="gi">
        <span class="mdt-sep" aria-hidden="true" />
        <button
          v-for="tool in group"
          :key="tool"
          type="button"
          class="mdt-btn"
          :aria-label="MARKDOWN_TOOL_LABELS[tool]"
          :title="MARKDOWN_TOOL_LABELS[tool]"
          :aria-pressed="markdownActive(text, caret, tool) || undefined"
          :data-markdown-tool="tool"
          @click="apply(tool)"
        >
          <UIcon :name="ICONS[tool]" class="size-4.5" />
        </button>
      </template>
    </div>
    <span class="mdt-sep" aria-hidden="true" />
    <button
      type="button"
      class="mdt-btn mdt-more"
      :aria-label="isAdvanced ? 'Menos herramientas' : 'Más herramientas'"
      data-markdown-tools-more
      @click="mode = isAdvanced ? 'light' : 'advanced'"
    >
      <UIcon v-if="isAdvanced" name="i-tabler-chevron-left" class="size-4" />
      {{ isAdvanced ? 'Menos' : 'Más' }}
      <UIcon v-if="!isAdvanced" name="i-tabler-chevron-right" class="size-4" />
    </button>
  </div>
</template>

<style>
.mdt {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  padding: 4px 8px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.mdt.mdt-docked {
  border-bottom: 0;
  border-top: 1px solid var(--ui-border);
}
.mdt-tools {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}
.mdt-btn {
  all: unset;
  box-sizing: border-box;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 36px;
  height: 36px;
  padding: 0 6px;
  border-radius: 8px;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
}
.mdt-btn:hover {
  background: var(--ui-bg-elevated);
}
.mdt-btn:focus-visible {
  outline: 2px solid var(--ui-primary);
}
.mdt-btn[aria-pressed="true"] {
  background: color-mix(in srgb, var(--ui-primary) 22%, transparent);
  color: var(--ui-primary);
}
.mdt-more {
  color: var(--ui-text-muted);
}
.mdt-sep {
  flex: none;
  width: 1px;
  height: 20px;
  margin: 0 3px;
  background: var(--ui-border);
}
</style>
