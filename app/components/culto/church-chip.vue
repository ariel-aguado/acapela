<script lang="ts" setup>
// The church beside the service's name: its logo and name, always in sight,
// and the way to its theme (name, logo, background, letter). Empty, it says
// what is missing instead of hiding (NN/g: visibility, recognition rather
// than recall: no longer only in the ⋯ menu).
/** compact: only the logo between a narrow computer and a wide one (the editor's fixed bar). */
defineProps<{ compact?: boolean }>();
const emit = defineEmits<{ open: [] }>();
const { name, logoUrl, blank } = useChurch();
</script>

<template>
  <UButton
    color="neutral"
    :variant="blank ? 'soft' : 'ghost'"
    size="xl"
    class="min-w-0 max-w-full gap-2.5 rounded-full ps-1.5 pe-4"
    :class="{ 'lg:max-2xl:pe-1.5': compact }"
    :aria-label="blank ? 'Tu iglesia: agregar nombre y logo' : `${name || 'Tu iglesia'}: tema de la iglesia`"
    title="Tema de la iglesia: nombre, logo, fondo y letra de las pantallas"
    data-church-chip
    @click="emit('open')"
  >
    <span class="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-default ring-1 ring-(--ui-border)">
      <img
        v-if="logoUrl"
        :src="logoUrl"
        alt=""
        class="size-full object-contain p-0.5"
      >
      <UIcon v-else name="i-tabler-building-church" class="size-4.5 text-primary" />
    </span>
    <span class="flex min-w-0 flex-col items-start text-start leading-tight" :class="{ 'lg:max-2xl:sr-only': compact }">
      <span class="text-[0.68rem] font-semibold uppercase tracking-wider text-muted">Tu iglesia</span>
      <span class="max-w-56 truncate text-sm font-semibold" :class="blank ? 'text-primary' : 'text-highlighted'">
        {{ name || (blank ? 'Agrega nombre y logo' : 'Sin nombre') }}
      </span>
    </span>
  </UButton>
</template>
