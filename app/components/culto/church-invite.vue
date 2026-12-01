<script lang="ts" setup>
// The first time a service is prepared without the church's name and logo:
// a card that says what they are for and opens the theme, never a step that
// has to be gone through. It can be closed, and the theme stays one click
// away (the chip beside the name, ⋯, Ajustes) (NN/g: onboarding only when
// it helps, skippable; empty states that lead to the setup task).
const emit = defineEmits<{ open: [] }>();
const { invite, dismissInvite } = useChurch();
</script>

<template>
  <section
    v-if="invite"
    class="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-panel bg-primary/8 px-4 py-3 ring-1 ring-primary/20"
    aria-labelledby="church-invite-title"
    data-church-invite
  >
    <span class="grid size-11 shrink-0 place-items-center rounded-item bg-default text-primary shadow-card">
      <UIcon name="i-tabler-building-church" class="size-6" />
    </span>
    <div class="min-w-0 flex-[1_1_18rem]">
      <h2 id="church-invite-title" class="font-semibold text-highlighted">
        Pon el nombre y el logo de tu iglesia
      </h2>
      <p class="text-sm text-muted">
        Saldrán en todas las pantallas, con el fondo y la letra que elijas. Toma un minuto y sirve para todos tus cultos.
      </p>
    </div>
    <div class="flex shrink-0 items-center gap-2">
      <UButton
        color="neutral"
        variant="ghost"
        label="Ahora no"
        @click="dismissInvite"
      />
      <UButton
        icon="i-tabler-palette"
        label="Personalizar"
        @click="emit('open')"
      />
    </div>
  </section>
</template>
