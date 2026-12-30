<script lang="ts" setup>
import { kbdsOf } from "~/utils/culto/shortcuts";

// The key of a button, drawn on it (NN/g: recognition rather than recall).
// Only with a keyboard: .kbd-hint hides it on touch screens.
defineProps<{ combo: string }>();
</script>

<template>
  <span class="kbd-hint flex shrink-0 gap-0.5" data-keys><UKbd
    v-for="k in kbdsOf(combo)"
    :key="k"
    :value="k"
    size="sm"
  /></span>
</template>
