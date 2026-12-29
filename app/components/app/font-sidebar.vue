<script setup lang="ts">
// "Apariencia" sheet of the reading view (the Aa of reading apps): the
// reading settings and the theme, the same controls as in Ajustes. From a
// tablet up it comes from the right side, so the page stays in sight and
// shows each change; on a phone, from the bottom, by the thumb. A drawer,
// so it can also be dragged away to close; "Listo" stays visible.
const open = defineModel<boolean>("open", { default: false });
const fromSide = useMediaQuery("(min-width: 640px)");
</script>

<template>
  <UDrawer
    v-model:open="open"
    title="Apariencia"
    description="Tamaño, interlineado, margen, letra y tema"
    :direction="fromSide ? 'right' : 'bottom'"
    :handle="!fromSide"
    :ui="{
      ...(fromSide ? { overlay: 'bg-black/20' } : {}),
      content: fromSide ? 'w-full max-w-md' : 'max-h-[88dvh]',
      description: 'sr-only',
      body: 'overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom,0px))]',
    }"
  >
    <template #actions>
      <UButton
        size="lg"
        class="px-5"
        label="Listo"
        @click="open = false"
      />
    </template>
    <template #body>
      <div v-scroll-fade.parent class="flex flex-col gap-6">
        <AppReadingSettings />
        <AppThemeControl />
      </div>
    </template>
  </UDrawer>
</template>
