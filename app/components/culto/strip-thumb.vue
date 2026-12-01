<script lang="ts" setup>
import type { ItemScreens } from "~/composables/use-culto-screens";

// One element in the service's strip: its first screen, small, in a frame
// of its family's colour; its tile on the corner and how many screens it
// has; its place and name under it.
const props = defineProps<{
  entry: ItemScreens;
  name: string;
  position: number;
  on: boolean;
  tone: string;
  /** What a screen reader says («Himno 12, El nombre de Dios»). */
  label: string;
}>();
const emit = defineEmits<{ choose: [] }>();

const count = computed(() => props.entry.screens.length);
</script>

<template>
  <button
    type="button"
    class="strip-thumb group flex w-32 flex-col gap-2.5 text-start"
    :class="[`moment--${tone}`, { 'strip-thumb--on': on }]"
    :aria-label="`${position}. ${label}${count ? `, ${count} ${count === 1 ? 'pantalla' : 'pantallas'}` : ''}`"
    :aria-current="on ? 'true' : undefined"
    :title="label"
    :data-strip-item="entry.item.id"
    @click="emit('choose')"
  >
    <span class="strip-thumb__frame relative block aspect-video w-full overflow-hidden rounded-tile bg-[#17151d]">
      <span v-if="entry.screens[0]" class="pointer-events-none block">
        <CultoScreen :screen="entry.screens[0]" />
      </span>
      <span v-else class="grid size-full place-items-center">
        <UIcon
          :name="entry.status === 'loading' ? 'i-tabler-loader-2' : 'i-tabler-photo-off'"
          class="size-5 text-white/40"
          :class="{ 'animate-spin': entry.status === 'loading' }"
        />
      </span>
      <CultoMomentTile :item="entry.item" size="sm" class="absolute top-1 left-1 shadow-sm ring-2 ring-black/20" />
      <span
        v-if="count > 1"
        class="absolute right-1 bottom-1 inline-flex items-center gap-0.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[0.65rem] font-bold tabular-nums text-white"
        aria-hidden="true"
      >
        <UIcon name="i-tabler-stack-2" class="size-3" />{{ count }}
      </span>
    </span>
    <span class="flex min-w-0 items-baseline gap-1 px-0.5 text-xs leading-tight">
      <span class="shrink-0 font-semibold tabular-nums text-muted">{{ position }}</span>
      <span class="truncate font-semibold text-(--m-label)">{{ name }}</span>
    </span>
  </button>
</template>

<style scoped>
.strip-thumb__frame {
  box-shadow: 0 0 0 2px var(--m-seg);
  opacity: 0.88;
  transition:
    box-shadow 120ms ease,
    opacity 120ms ease,
    transform 120ms ease;
}
.strip-thumb:hover .strip-thumb__frame {
  opacity: 1;
  transform: translateY(-2px);
}
.strip-thumb--on .strip-thumb__frame {
  opacity: 1;
  box-shadow:
    0 0 0 2px var(--m-seg),
    0 0 0 4px var(--ui-bg),
    0 0 0 6px var(--ui-primary);
}
.strip-thumb:focus-visible {
  outline: none;
}
.strip-thumb:focus-visible .strip-thumb__frame {
  box-shadow:
    0 0 0 2px var(--m-seg),
    0 0 0 4px var(--ui-bg),
    0 0 0 6px var(--ui-primary);
}
@media (prefers-reduced-motion: reduce) {
  .strip-thumb__frame {
    transition: none;
  }
}
</style>
