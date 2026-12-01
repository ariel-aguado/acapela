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
  /** Shrunk to a narrow column: the title only for screen readers, its actions centred. */
  compact?: boolean;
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
      class="flex min-h-12 items-center gap-x-2 border-b border-muted"
      :class="compact ? 'p-0' : 'px-4 py-2'"
    >
      <UIcon v-if="icon && !compact" :name="icon" class="size-4.5 shrink-0 text-primary" />
      <h2 :id="id" class="shrink-0 text-sm font-bold text-highlighted" :class="{ 'sr-only': compact }">
        {{ title }}
      </h2>
      <template v-if="!compact">
        <span v-if="$slots.meta" class="min-w-0 flex-1 truncate text-xs text-muted tabular-nums"><slot name="meta" /></span>
        <span v-if="!$slots.meta" class="flex-1" />
      </template>
      <!-- On the title's line, at its end, even when the note is long. -->
      <span v-if="$slots.actions" class="flex shrink-0 items-center gap-1" :class="{ 'flex-1 self-stretch': compact }"><slot name="actions" /></span>
    </header>
    <div class="min-w-0" :class="bodyClass">
      <slot />
    </div>
    <!-- Shrunk, its header and footer are each one button across the
      panel's edge: square inside, round where the panel is. -->
    <footer v-if="$slots.footer" class="border-t border-muted" :class="compact ? 'p-0' : 'px-4 py-3'">
      <slot name="footer" />
    </footer>
  </section>
</template>
