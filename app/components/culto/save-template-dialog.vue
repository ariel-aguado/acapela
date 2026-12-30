<script setup lang="ts">
import type { Culto } from "~~/lib/culto";

// «Guardar como plantilla»: este culto, sin su fecha, para empezar los que
// vienen (aparece en «Nuevo culto», en «Mis plantillas»). Los himnos y las
// lecturas pueden quedar por elegir, para completarlos cada vez.
const props = defineProps<{ source: Culto | null }>();
const emit = defineEmits<{ saved: [name: string] }>();
const open = defineModel<boolean>("open", { required: true });

const culto = useCultoStore();

const name = ref("");
const keepOpen = ref(true);

watch(open, (value) => {
  if (value && props.source) {
    name.value = props.source.title;
    keepOpen.value = true;
  }
});

const counts = computed(() => {
  const items = props.source?.items.filter(i => !i.inserted) ?? [];
  return {
    hymns: items.filter(i => i.kind === "hymn").length,
    readings: items.filter(i => i.kind === "reading").length,
    total: items.length,
  };
});

function save() {
  if (!props.source)
    return;
  const made = culto.saveTemplate(props.source, name.value, keepOpen.value);
  open.value = false;
  emit("saved", made.name);
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Guardar como plantilla"
  >
    <template #body>
      <AppDialogAbout>
        Para empezar con este mismo orden los cultos que vienen: aparece en «Nuevo culto».
      </AppDialogAbout>
      <form class="flex flex-col gap-4" data-save-template @submit.prevent="save">
        <UFormField label="Nombre de la plantilla">
          <UInput
            v-model="name"
            size="lg"
            class="w-full"
            autofocus
          />
        </UFormField>
        <UCheckbox
          v-if="counts.hymns || counts.readings"
          v-model="keepOpen"
          label="Dejar los himnos y las lecturas por elegir"
          :description="`Se completan cada vez, como en las plantillas de Acapela (${counts.hymns} ${counts.hymns === 1 ? 'himno' : 'himnos'}, ${counts.readings} ${counts.readings === 1 ? 'lectura' : 'lecturas'}).`"
        />
        <p class="text-sm text-muted">
          Se guardan {{ counts.total }} {{ counts.total === 1 ? 'elemento' : 'elementos' }} con sus secciones y fondos, en este equipo. Lo añadido en vivo no se guarda.
        </p>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            label="Cancelar"
            @click="open = false"
          />
          <UButton
            type="submit"
            icon="i-tabler-template"
            label="Guardar plantilla"
            :disabled="!name.trim()"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>
