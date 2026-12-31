<script setup lang="ts">
// The cards of what the Android app does (pages/android.vue).
defineProps<{ items: readonly { title: string; text: string }[] }>();
</script>

<template>
  <ul class="features">
    <li v-for="item in items" :key="item.title" class="features__item">
      <h3 class="features__title">
        {{ item.title }}
      </h3>
      <p class="features__text">
        {{ item.text }}
      </p>
    </li>
  </ul>
</template>

<style scoped>
/* The colours come from the section they are in (assets/css/site.css). */
.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  gap: 1.125rem;
}
.features__item {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 1.625rem 1.625rem 1.875rem;
  border: 1px solid var(--home-line);
  border-radius: 1.25rem;
  background: var(--home-card);
}
.features__title {
  font-family: var(--font-brand);
  font-weight: 600;
  font-size: 1.375rem;
  line-height: 1.25;
  color: var(--home-ink);
}
.features__text {
  font-size: 1.0625rem;
  line-height: 1.55;
  color: var(--home-soft);
}
</style>
