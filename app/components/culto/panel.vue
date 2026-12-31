<script lang="ts" setup>
// One panel of a page: a white box with its heading (an icon, a title and a
// short note) over its content, and an optional footer (NN/g: common region
// and visual hierarchy), so each part of the page reads at a glance.
const props = withDefaults(defineProps<{
  title: string;
  icon?: string;
  /** Classes for the body; default, padded. */
  bodyClass?: string;
  /** An id for the heading row (title and note), to point at it. */
  headId?: string;
}>(), {
  icon: undefined,
  headId: undefined,
  bodyClass: "p-4",
});
const id = useId();
void props;
</script>

<template>
  <section class="culto-panel flex min-w-0 flex-col rounded-panel bg-default shadow-card" :aria-labelledby="id">
    <header
      :id="headId"
      class="@container flex min-h-12 items-center gap-x-2 border-b border-muted px-4 py-2"
    >
      <UIcon v-if="icon" :name="icon" class="size-4.5 shrink-0 text-primary" />
      <!-- With a second line, the title goes over it. -->
      <div v-if="$slots.sub" class="min-w-0 flex-1">
        <h2 :id="id" class="truncate text-sm font-bold text-highlighted">
          {{ title }}
        </h2>
        <p class="truncate text-xs text-muted tabular-nums">
          <slot name="sub" />
        </p>
      </div>
      <h2
        v-else
        :id="id"
        class="shrink-0 text-sm font-bold text-highlighted"
      >
        {{ title }}
      </h2>
      <template v-if="!$slots.sub">
        <span v-if="$slots.meta" class="min-w-0 flex-1 truncate text-xs text-muted tabular-nums"><slot name="meta" /></span>
        <span v-if="!$slots.meta" class="flex-1" />
      </template>
      <!-- On the title's line, at its end, even when the note is long. -->
      <span v-if="$slots.actions" class="flex shrink-0 items-center gap-1"><slot name="actions" /></span>
    </header>
    <div class="min-w-0" :class="bodyClass">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="border-t border-muted px-4 py-3">
      <slot name="footer" />
    </footer>
  </section>
</template>
