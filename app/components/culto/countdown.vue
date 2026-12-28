<script setup lang="ts">
// What is left of a countdown, as m:ss (as on the screen it is projected on).
const props = defineProps<{
  /** Its length, in seconds. */
  seconds: number;
  /** Date.now() when it started. */
  startedAt: number;
}>();
const now = useNow({
  scheduler: cb => useIntervalFn(cb, 250),
});
const left = computed(() => {
  const gone = Math.floor((now.value.getTime() - props.startedAt) / 1000);
  const rest = Math.max(0, props.seconds - gone);
  return `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}`;
});
</script>

<template>
  <span class="font-semibold tabular-nums">{{ left }}</span>
</template>
