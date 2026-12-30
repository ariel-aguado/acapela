<script lang="ts" setup>
// A group of fields of the element's panel. Its tab already says what they
// are, so its name is only for screen readers and there is no box around it
// (NN/g: aesthetic and minimalist design; proximity groups them).
defineProps<{ title: string }>();
</script>

<template>
  <section class="editor-block flex flex-col gap-5" :aria-label="title">
    <slot />
  </section>
</template>
