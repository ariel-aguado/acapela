<script setup lang="ts">
export type ShortcutGroup = {
  title: string;
  items: Array<{ keys: string[]; label: string }>;
};

const props = defineProps<{ groups: ShortcutGroup[] }>();
/** Many: in two columns, where there is room. */
const long = computed(() => props.groups.reduce((n, g) => n + g.items.length, 0) > 12);
const shifted = computed(() => props.groups.some(g => g.items.some(i => i.keys.includes("⇧"))));
const open = defineModel<boolean>("open", { default: false });
</script>

<template>
  <UModal
    v-model:open="open"
    title="Atajos de teclado"
    :ui="{ content: long ? 'max-w-lg lg:max-w-5xl' : 'max-w-lg' }"
  >
    <template #body>
      <div v-scroll-fade.parent :class="{ 'gap-x-10 lg:columns-2': long }" data-shortcuts>
        <p v-if="shifted" class="mb-4 text-sm text-muted">
          <UKbd value="⇧" /> es la tecla Mayús: con una letra, abre algo de «Opciones».
        </p>
        <section v-for="(group, gi) in groups" :key="group.title" :class="[{ 'mt-5': gi > 0 && !long }, { 'mb-5 break-inside-avoid': long }]">
          <h4 class="text-xs font-bold uppercase tracking-wider text-muted mb-2">
            {{ group.title }}
          </h4>
          <dl class="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-2 items-center">
            <template v-for="item in group.items" :key="item.label">
              <dt class="flex gap-1 justify-end">
                <UKbd
                  v-for="key in item.keys"
                  :key="key"
                  :value="key"
                  size="md"
                />
              </dt>
              <dd class="text-sm">
                {{ item.label }}
              </dd>
            </template>
          </dl>
        </section>
      </div>
    </template>
  </UModal>
</template>
