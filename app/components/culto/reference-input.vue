<script lang="ts" setup>
defineOptions({ inheritAttrs: false });

// «Referencia o subtítulo» of a screen: any text, and when it is a Bible
// reference («1jn 1.3», «sal23 1-3»), the readings of the passage search
// under it, as in every reference field: ↑↓ choose, Enter or Tab writes it
// in full («1 Juan 1:3»). Only the reference: no verse is brought in.
const props = defineProps<{
  versionId?: string;
  clearLabel?: string;
  placeholder?: string;
}>();
const model = defineModel<string>({ required: true });

const field = useReferenceSuggestions(model, () => props.versionId);
const { choices, active } = field;
const listId = useId();
// Shown while writing in it; Escape or leaving it hides them (a subtitle
// is not a reference).
const focused = ref(false);
const dismissed = ref(false);
watch(model, () => (dismissed.value = false));
const shown = computed(() => focused.value && !dismissed.value && choices.value.length > 0);

function choose(label: string, isBook: boolean) {
  model.value = isBook
    ? `${label} `
    : label;
  active.value = 0;
}

async function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && shown.value) {
    event.stopPropagation();
    dismissed.value = true;
    return;
  }
  const isEnter = event.key === "Enter";
  const isTab = event.key === "Tab" && !event.shiftKey;
  const isArrow = event.key === "ArrowDown" || event.key === "ArrowUp";
  if ((!isEnter && !isTab && !isArrow) || dismissed.value)
    return;
  if (isEnter || isArrow)
    event.preventDefault();
  if (!isTab)
    await field.refresh();
  if (isArrow) {
    field.move(event.key === "ArrowDown"
      ? 1
      : -1);
    return;
  }
  const s = choices.value[active.value];
  if (!s)
    return;
  event.preventDefault();
  choose(s.label, s.isBook);
}
</script>

<template>
  <div class="flex flex-col gap-1" data-reference-input>
    <UInput
      v-bind="$attrs"
      v-model="model"
      size="lg"
      class="w-full"
      autocomplete="off"
      role="combobox"
      :aria-expanded="shown"
      :aria-controls="listId"
      :aria-activedescendant="shown ? `${listId}-${active}` : undefined"
      :placeholder="placeholder ?? '1 Juan 1:3, o un subtítulo'"
      @keydown="onKeydown"
      @focus="focused = true"
      @blur="focused = false"
    >
      <template v-if="model" #trailing>
        <AppClearButton :label="clearLabel ?? 'Borrar la referencia'" @clear="model = ''" />
      </template>
    </UInput>
    <CultoReferenceSuggestions
      v-if="shown"
      :id="listId"
      v-model:active="active"
      :choices="choices"
      @choose="s => choose(s.label, s.isBook)"
    />
  </div>
</template>
