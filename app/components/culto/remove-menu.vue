<script lang="ts" setup>
// «Quitar», beside what it removes: the slide shown there, or its whole
// element (NN/g: actions next to their object; a word, not only an icon).
// It says exactly what goes, and it can be undone.
const props = defineProps<{
  /** The element's name: «El nombre de Dios». */
  name: string;
  /** How many slides the element has. */
  count: number;
  /** For a screen reader: «Quitar lo que está al aire». */
  label: string;
}>();
const emit = defineEmits<{ slide: []; item: [] }>();
const open = defineModel<boolean>("open", { default: false });

const entries = computed(() => [
  [
    ...(props.count > 1
      ? [
          {
            "label": "Quitar esta diapositiva",
            "icon": "i-tabler-slideshow",
            "data-remove-slide": "",
            "onSelect": () => emit("slide"),
          },
        ]
      : []),
    {
      "label": props.count > 1
        ? `Quitar «${props.name}» (${props.count} diapositivas)`
        : `Quitar «${props.name}»`,
      "icon": "i-tabler-trash",
      "data-remove-item": "",
      "onSelect": () => emit("item"),
    },
  ],
]);
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    :items="entries"
    :content="{ align: 'end', sideOffset: 6 }"
    :ui="{ content: 'max-w-[min(24rem,calc(100vw-1.5rem))]' }"
  >
    <slot>
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-tabler-trash"
        :aria-label="label"
        :title="label"
      />
    </slot>
  </UDropdownMenu>
</template>
