<script setup lang="ts">
// What a dialog is for, first thing in its body: the header keeps only the
// title. It still describes the dialog to a screen reader, as the dialog's
// own `description` (which goes in the header) would.
const id = useId();
const el = useTemplateRef("el");

onMounted(async () => {
  await nextTick();
  el.value?.closest("[role=dialog]")?.setAttribute("aria-describedby", id);
});
</script>

<template>
  <p
    :id="id"
    ref="el"
    class="mb-4 text-sm text-muted"
    data-dialog-about
  >
    <slot />
  </p>
</template>
