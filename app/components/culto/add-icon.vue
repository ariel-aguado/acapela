<script lang="ts" setup>
// The coloured icon of what can be added: the same one in the «+» grid and in
// the «Añadir» bar, so each kind is recognised wherever it is offered (NN/g:
// consistency and standards, recognition rather than recall).
withDefaults(defineProps<{
  icon?: string;
  /** Its colour (see TINTS); gray without one. */
  tint?: string;
  size?: "md" | "lg";
  /** At work: the icon turns. */
  spin?: boolean;
}>(), {
  icon: "i-tabler-plus",
  tint: "gray",
  size: "lg",
});

/** Gradients as Canva's icons: one per family of what is added. */
const TINTS: Record<string, string> = {
  violet: "from-violet-500 to-fuchsia-500",
  blue: "from-sky-500 to-blue-600",
  aqua: "from-cyan-400 to-teal-500",
  indigo: "from-indigo-500 to-violet-600",
  orange: "from-orange-400 to-rose-500",
  amber: "from-amber-400 to-orange-500",
  sky: "from-sky-400 to-cyan-500",
  rose: "from-rose-400 to-pink-600",
  wine: "from-red-500 to-rose-700",
  lime: "from-lime-400 to-emerald-500",
  pink: "from-pink-400 to-fuchsia-500",
  teal: "from-emerald-400 to-teal-600",
  gray: "from-slate-400 to-slate-600",
};
</script>

<template>
  <span
    class="grid shrink-0 place-items-center bg-linear-to-br text-white shadow-sm"
    :class="[TINTS[tint] ?? TINTS.gray, size === 'lg' ? 'size-11 rounded-xl' : 'size-9 rounded-[0.65rem]']"
    aria-hidden="true"
  >
    <UIcon :name="icon" :class="[size === 'lg' ? 'size-6' : 'size-5', { 'animate-spin': spin }]" />
  </span>
</template>
