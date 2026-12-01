<script lang="ts" setup>
// The guide to Markdown slides on its own page, reached from the Guía
// (and its address can be sent to whoever prepares the sermon).
useHead({ title: "Diapositivas en Markdown" });
</script>

<template>
  <div class="page-scroll">
    <div class="w-full max-w-4xl mx-auto px-4 py-4 flex flex-col gap-6">
      <div class="flex flex-col gap-1">
        <UButton
          to="/guia"
          color="neutral"
          variant="link"
          icon="i-tabler-arrow-left"
          label="Guía"
          class="self-start px-0"
        />
        <h2 class="text-2xl font-bold text-highlighted">
          Diapositivas en Markdown
        </h2>
        <p class="text-sm text-muted">
          Cómo escribir las diapositivas del sermón, paso a paso.
        </p>
      </div>
      <CultoMarkdownGuide />
    </div>
  </div>
</template>
