<script lang="ts" setup>
import type { FieldStyle, ScreenItem, TextAlign, TextField } from "~~/lib/culto";

import { LINE_COLORS } from "~/utils/culto/line-style";

// Edit on the screen (Canva's floating bar): over the preview, next to the
// text that was touched, what changes how that text looks (its alignment,
// size and colour) and «Escribir», which goes to its field to change what it
// says. The same style as its «Aa» in the editor: one place in the data.
const props = defineProps<{
  item: ScreenItem;
  field: TextField;
}>();
const emit = defineEmits<{ write: []; close: [] }>();

const culto = useCultoStore();

const NAMES: Record<TextField, string> = {
  eyebrow: "la etiqueta",
  title: "el título",
  reference: "la referencia",
  body: "el texto",
};
const LABELS: Record<TextField, string> = {
  eyebrow: "Etiqueta",
  title: "Título",
  reference: "Referencia",
  body: "Texto",
};

const style = computed<FieldStyle | undefined>({
  get: () => props.item.styles?.[props.field],
  set: (value) => {
    const styles = { ...props.item.styles };
    if (value)
      styles[props.field] = value;
    else
      delete styles[props.field];
    culto.updateItem(props.item.id, {
      styles: Object.keys(styles).length
        ? styles
        : undefined,
    } as Partial<ScreenItem>);
  },
});

const inheritedAlign = computed<TextAlign>(() => props.item.align ?? (props.item.layout === "text"
  ? "start"
  : "center"));

function setColor(css: string | undefined) {
  const next: FieldStyle = { ...style.value };
  if (css)
    next.color = css;
  else
    delete next.color;
  style.value = Object.keys(next).length
    ? next
    : undefined;
}
</script>

<template>
  <div
    class="flex max-w-[calc(100%-0.5rem)] flex-wrap items-center gap-2 rounded-item bg-default p-1.5 text-default shadow-[var(--shadow-float)] ring-1 ring-default"
    role="toolbar"
    :aria-label="`Estilo ${field === 'title' ? 'del título' : `de ${NAMES[field]}`}`"
    data-floating-style
    @click.stop
  >
    <span class="ps-1.5 text-xs font-bold uppercase tracking-wide text-muted">{{ LABELS[field] }}</span>
    <CultoFieldStyle
      v-model="style"
      :name="NAMES[field]"
      :inherited-align="inheritedAlign"
      class="bg-transparent! p-0!"
    />
    <div class="flex items-center gap-1" role="radiogroup" :aria-label="`Color de ${NAMES[field]}`">
      <button
        type="button"
        role="radio"
        :aria-checked="!style?.color"
        class="grid size-6 place-items-center rounded-full ring-1 ring-default"
        :class="{ 'ring-2 ring-primary': !style?.color }"
        title="El color del tema"
        aria-label="El color del tema"
        @click="setColor(undefined)"
      >
        <UIcon name="i-tabler-droplet-off" class="size-3.5 text-muted" />
      </button>
      <button
        v-for="c in LINE_COLORS"
        :key="c.id"
        type="button"
        role="radio"
        :aria-checked="style?.color === c.css"
        class="size-6 rounded-full ring-1 ring-black/20"
        :class="{ 'ring-2 ring-primary ring-offset-2 ring-offset-(--ui-bg)': style?.color === c.css }"
        :style="{ background: c.css }"
        :title="c.label"
        :aria-label="c.label"
        @click="setColor(c.css)"
      />
    </div>
    <UButton
      size="sm"
      icon="i-tabler-cursor-text"
      label="Escribir"
      data-floating-write
      @click="emit('write')"
    />
    <UButton
      color="neutral"
      variant="ghost"
      size="sm"
      square
      icon="i-tabler-x"
      aria-label="Cerrar"
      @click="emit('close')"
    />
  </div>
</template>
