<script lang="ts" setup>
// SúperBiblia's big search field (its studies page), with Acapela's colours:
// tall, with how many are left inside it, and «Limpiar» once something is
// written. What is typed lives here, and the page gets it after a short
// pause. Escape clears it first.
const props = withDefaults(defineProps<{
  placeholder: string;
  /** «3 de 14 diapositivas»: inside the field; on a phone, only read aloud. */
  count?: string;
  /** The key that brings here, drawn while it is empty. */
  combo?: string;
  /** Pause (ms) before applying what is typed, and its limit while typing on. */
  delay?: number;
  maxWait?: number;
}>(), { delay: 180, maxWait: 600 });
const emit = defineEmits<{
  /** Enter, with what is typed already applied. */
  enter: [];
}>();
const model = defineModel<string>({ required: true });
const text = ref(model.value);
const input = useTemplateRef<HTMLInputElement>("input");

const { start, stop, isPending } = useTimeoutFn(apply, () => props.delay, { immediate: false });
let since = 0;
function apply() {
  stop();
  since = 0;
  model.value = text.value;
}
watch(text, (value) => {
  if (value === model.value)
    return stop();
  since ||= Date.now();
  if (!value.trim() || Date.now() - since > props.maxWait)
    apply();
  else
    start();
});
// Cleared or chosen by the page: the field follows.
watch(model, (value) => {
  if (!isPending.value)
    text.value = value;
});

function focus() {
  input.value?.focus();
}
function clear() {
  text.value = "";
  focus();
}
function onEscape(e: KeyboardEvent) {
  if (!text.value)
    return;
  // Not the dialog's yet.
  e.preventDefault();
  e.stopPropagation();
  clear();
}
async function onEnter(e: KeyboardEvent) {
  if (e.isComposing)
    return;
  e.preventDefault();
  apply();
  await nextTick();
  emit("enter");
}
defineExpose({ focus });
</script>

<template>
  <!-- The whole field takes to the cursor, not only its text. -->
  <div class="search-field" @click="($event.target as HTMLElement).closest('button') ? undefined : focus()">
    <UIcon name="i-tabler-search" class="size-5 shrink-0 text-muted" aria-hidden="true" />
    <input
      ref="input"
      v-model="text"
      type="search"
      enterkeyhint="search"
      autocomplete="off"
      spellcheck="false"
      :placeholder="placeholder"
      :aria-label="placeholder"
      class="search-field__input"
      data-search-input
      @keydown.enter="onEnter"
      @keydown.esc="onEscape"
    >
    <span
      v-if="count"
      class="search-field__count"
      aria-live="polite"
      data-search-count
    >{{ count }}</span>
    <CultoKeys v-if="combo && !text" :combo="combo" />
    <button
      v-if="text"
      type="button"
      class="search-field__clear"
      data-search-clear
      @click="clear"
    >
      Limpiar
    </button>
  </div>
</template>

<style scoped>
.search-field {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  height: 3.5rem;
  padding: 0 0.6rem 0 1.1rem;
  border: 1px solid var(--ui-border-accented);
  border-radius: 14px;
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.06);
  cursor: text;
  transition:
    border-color 150ms,
    box-shadow 150ms;
}
.search-field:hover {
  border-color: color-mix(in oklab, var(--ui-primary) 45%, var(--ui-border-accented));
}
.search-field:focus-within {
  border-color: var(--ui-primary);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 0.06),
    0 0 0 3px color-mix(in oklab, var(--ui-primary) 28%, transparent);
}
.search-field__input {
  flex: auto;
  width: 100%;
  min-width: 0;
  height: 100%;
  border: 0;
  background: none;
  color: var(--ui-text-highlighted);
  font-size: 1.0625rem;
  outline: none;
  appearance: none;
}
.search-field__input::placeholder {
  color: var(--ui-text-dimmed);
  opacity: 1;
}
.search-field__input::-webkit-search-decoration,
.search-field__input::-webkit-search-cancel-button {
  display: none;
}
.search-field__count {
  flex: none;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--ui-text-muted);
}
.search-field__clear {
  display: inline-flex;
  flex: none;
  align-items: center;
  min-height: 2.25rem;
  padding: 0 0.7rem;
  border: 1px solid var(--ui-border-accented);
  border-radius: 8px;
  background: var(--ui-bg);
  color: var(--ui-text-toned);
  font-size: 0.8125rem;
  font-weight: 600;
}
.search-field__clear:hover {
  border-color: var(--ui-text-highlighted);
  color: var(--ui-text-highlighted);
}
@media (max-width: 47.99rem) {
  .search-field {
    height: 3.25rem;
    padding-left: 0.95rem;
  }
  /* The room is for writing; a screen reader still says it. */
  .search-field__count {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .search-field {
    transition: none;
  }
}
</style>
