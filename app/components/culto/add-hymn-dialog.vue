<script setup lang="ts">
// «Agregar un himno» to the service being prepared: found the way it is
// found when inserting live, by its number, a word of its title or a phrase
// of its lyric; a tap (or Enter) on a hymn adds it. A bottom sheet on
// phones (near the thumb and the keyboard), a centred dialog on larger
// screens.
const emit = defineEmits<{ (e: "go", songId: number): void }>();
const open = defineModel<boolean>("open", { required: true });
const songbook = useSongbookStore();

/** None yet: the search shows no hymn chosen above it. */
const songId = ref(0);
watch(open, (isOpen) => {
  if (isOpen)
    songId.value = 0;
});

function done() {
  if (!songId.value)
    return;
  emit("go", songId.value);
  open.value = false;
}

const body = useTemplateRef<HTMLElement>("body");
const content = {
  // Focus the search (not the close button) so phones raise the keyboard.
  onOpenAutoFocus(e: Event) {
    e.preventDefault();
    requestAnimationFrame(() => body.value?.querySelector<HTMLInputElement>("[data-hymn-search-input] input, input[data-hymn-search-input]")?.focus());
  },
};

const isPhone = useMediaQuery("(max-width: 639px)");
const UDrawer = resolveComponent("UDrawer");
const UModal = resolveComponent("UModal");
</script>

<template>
  <component
    :is="isPhone ? UDrawer : UModal"
    v-model:open="open"
    title="Agregar un himno"
    description="Búscalo por número, título o una frase de la letra"
    :content="content"
  >
    <template #body>
      <div ref="body" data-add-hymn>
        <CultoHymnSearch
          v-model="songId"
          :songbook-id="songbook.currentId"
          @done="done"
        />
      </div>
    </template>
  </component>
</template>
