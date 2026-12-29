<script setup lang="ts">
// The installed-app icon (white mark on the brand colour), shown where the
// app invites to install it, so people see what will land on their home
// screen. `animated`: the mark is drawn as it appears.
defineProps<{ animated?: boolean }>();
</script>

<template>
  <span class="inline-grid place-items-center rounded-[23%] bg-[#715DE3] text-white shrink-0" aria-hidden="true">
    <AppBrandMark class="w-[68%] h-[68%]" :animated="animated" />
  </span>
</template>
