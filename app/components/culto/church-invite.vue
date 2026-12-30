<script lang="ts" setup>
// The first time a service is prepared without the church's name and logo:
// a line that says what they are for and opens the theme, never a step that
// has to be gone through. It can be closed, and the theme stays one click
// away («Opciones», Ajustes) (NN/g: onboarding only when
// it helps, skippable; empty states that lead to the setup task).
const emit = defineEmits<{ open: [] }>();
const { invite, dismissInvite } = useChurch();
</script>

<template>
  <section
    v-if="invite"
    class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-item bg-primary/8 py-1.5 ps-3.5 pe-1.5"
    aria-labelledby="church-invite-title"
    data-church-invite
  >
    <UIcon name="i-tabler-building-church" class="size-5 shrink-0 text-primary" aria-hidden="true" />
    <h2 id="church-invite-title" class="min-w-0 flex-[1_1_14rem] text-sm font-medium text-highlighted">
      Pon el nombre y el logo de tu iglesia: saldrán en todas las diapositivas.
    </h2>
    <div class="flex shrink-0 items-center gap-2">
      <UButton
        color="neutral"
        variant="ghost"
        label="Ahora no"
        @click="dismissInvite"
      />
      <UButton
        color="primary"
        variant="soft"
        label="Personalizar"
        @click="emit('open')"
      />
    </div>
  </section>
</template>
