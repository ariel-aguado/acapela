<script setup lang="ts">
// The home's cards of what Acapela does. On a phone, with a dozen of them
// one under another, only the titles show and each opens at a tap; from a
// tablet up every card is open. A short list (`foldable` false) is always open.
const props = withDefaults(defineProps<{
  items: readonly { title: string; text: string }[];
  foldable?: boolean;
}>(), { foldable: true });

const isPhone = useMediaQuery("(max-width: 639px)");
const folded = computed(() => props.foldable && isPhone.value);
const id = useId();
const open = ref<Record<number, boolean>>({});
</script>

<template>
  <ul class="features" :class="{ 'features--folded': folded }">
    <li v-for="(item, i) in items" :key="item.title" class="features__item">
      <h3 class="features__title">
        <button
          v-if="folded"
          type="button"
          class="features__toggle"
          :aria-expanded="!!open[i]"
          :aria-controls="`${id}-${i}`"
          @click="open[i] = !open[i]"
        >
          <span>{{ item.title }}</span>
          <UIcon name="i-tabler-chevron-down" class="features__chevron size-5 shrink-0" />
        </button>
        <template v-else>
          {{ item.title }}
        </template>
      </h3>
      <p v-show="!folded || open[i]" :id="`${id}-${i}`" class="features__text">
        {{ item.text }}
      </p>
    </li>
  </ul>
</template>

<style scoped>
/* The colours come from the section they are in (pages/index.vue). */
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
/* Phone: one list, a line between titles. */
.features--folded {
  gap: 0;
  border: 1px solid var(--home-line);
  border-radius: 1.25rem;
  background: var(--home-card);
  overflow: hidden;
}
.features--folded .features__item {
  gap: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
}
.features--folded .features__item + .features__item {
  border-top: 1px solid var(--home-line);
}
.features--folded .features__title {
  font-size: 1.1875rem;
}
.features--folded .features__text {
  padding: 0 1.25rem 1.25rem;
}
.features__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
  min-height: 3.75rem;
  padding: 0.75rem 1.25rem;
  text-align: start;
}
.features__toggle:focus-visible {
  outline: 3px solid #9583ea;
  outline-offset: -3px;
}
.features__chevron {
  color: var(--home-soft);
  transition: transform 0.2s;
}
.features__toggle[aria-expanded="true"] .features__chevron {
  transform: rotate(180deg);
}
@media (prefers-reduced-motion: reduce) {
  .features__chevron {
    transition: none;
  }
}
</style>
