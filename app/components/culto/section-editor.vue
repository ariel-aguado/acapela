<script lang="ts" setup>
import type { CultoSection, NoticeKind, SectionMoment } from "~~/lib/culto";

import { NOTICE_TEMPLATES } from "~/utils/culto/notices";
import { SECTION_MOMENT_LABELS } from "~~/lib/culto";

// A section of the service (the Lord's supper, the offering, the sermon…):
// its name in the order and its moment (its colour). It can be undone, its
// elements staying on their own, or removed with them.
const props = defineProps<{ section: CultoSection }>();
const emit = defineEmits<{
  remove: [];
  /** An announcement from a template, into this section. */
  addNotice: [kind: NoticeKind];
}>();

const culto = useCultoStore();
const momentItems = (Object.keys(SECTION_MOMENT_LABELS) as SectionMoment[])
  .map(value => ({
    label: value === "other"
      ? "Otro"
      : SECTION_MOMENT_LABELS[value],
    value,
  }));

const title = computed({
  get: () => props.section.title,
  set: (value: string) => culto.updateSection(props.section.id, { title: value }),
});
</script>

<template>
  <div class="flex min-h-full flex-col gap-5">
    <h2 class="font-bold text-highlighted">
      Sección
    </h2>
    <!-- «Anuncios»: its templates first, the reason to open it. -->
    <section v-if="section.moment === 'notices'" class="flex flex-col gap-2" aria-labelledby="notice-templates">
      <h3 id="notice-templates" class="text-sm font-bold text-highlighted">
        Plantillas de anuncios
      </h3>
      <p class="text-sm text-muted">
        Elige una, complétala y se agrega a los anuncios como un elemento más, con el fondo y la letra de la iglesia.
      </p>
      <div class="grid gap-2 sm:grid-cols-3">
        <button
          v-for="t in NOTICE_TEMPLATES"
          :key="t.kind"
          type="button"
          class="flex flex-col items-start gap-2 rounded-item bg-default p-3 text-start ring-1 ring-default transition-colors hover:bg-elevated hover:ring-primary/50 focus-visible:outline-2 focus-visible:outline-primary"
          @click="emit('addNotice', t.kind)"
        >
          <span class="grid size-10 place-items-center rounded-item bg-primary/10 text-primary">
            <UIcon :name="t.icon" class="size-5" />
          </span>
          <span class="text-sm font-semibold text-highlighted">{{ t.label }}</span>
          <span class="text-xs text-muted text-pretty">{{ t.description }}</span>
        </button>
      </div>
    </section>
    <UFormField label="Nombre" help="Para reconocerla en el orden; no se proyecta.">
      <UInput v-model="title" size="lg" class="w-full" />
    </UFormField>
    <UFormField label="Momento" help="Decide los fondos que se ofrecen primero.">
      <USelect
        :model-value="section.moment"
        :items="momentItems"
        size="lg"
        class="w-full sm:w-64"
        @update:model-value="v => culto.updateSection(section.id, { moment: v as SectionMoment })"
      />
    </UFormField>
    <p class="text-sm text-muted">
      Mientras está elegida, lo que añadas va dentro de ella.
    </p>
    <UButton
      color="neutral"
      variant="outline"
      icon="i-tabler-layout-list"
      label="Deshacer la sección"
      class="self-start"
      @click="culto.dissolveSection(section.id)"
    />
    <p class="-mt-3 text-xs text-muted">
      Sus elementos quedan en el orden, sueltos.
    </p>
    <div class="mt-auto border-t border-default pt-3">
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-tabler-trash"
        label="Quitar con sus elementos"
        class="-ms-2 text-muted hover:text-error"
        @click="emit('remove')"
      />
    </div>
  </div>
</template>
