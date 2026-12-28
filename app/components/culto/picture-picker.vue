<script setup lang="ts">
import { GALLERY, galleryThumb } from "~/utils/culto/backgrounds";
import { importImage, libraryMedia, mediaUrl } from "~/utils/culto/media";

// Where a Markdown slide's picture comes from: Acapela's gallery or the
// pictures brought before («Tus imágenes»), each with the name written in
// the text, or a new photo of this device, which gets its own name from its
// file. Emits what to write: a gallery name or «media:<name>».
const props = defineProps<{
  /** Several photos at once (the editor's «Agregar imagen»). */
  multiple?: boolean;
  /** What is chosen now, to mark it. */
  selected?: string;
}>();

const emit = defineEmits<{ (e: "pick", refs: string[]): void }>();

const tab = ref<"gallery" | "mine">("gallery");

type Mine = { id: string; name: string; url: string };
const mine = ref<Mine[]>([]);
async function loadMine() {
  const list = await libraryMedia();
  mine.value = await Promise.all(list.map(async r => ({
    id: r.id,
    name: r.name,
    url: await mediaUrl(r.id) ?? "",
  })));
}
onMounted(loadMine);

const busy = ref(false);
const error = ref("");
/** Photos dropped on the upload area or picked from it (Nuxt UI's UFileUpload). */
async function onFiles(value: unknown) {
  const files = (Array.isArray(value)
    ? value
    : value
      ? [value]
      : []).filter((f): f is File => f instanceof File && f.type.startsWith("image/"));
  if (!files.length)
    return;
  busy.value = true;
  error.value = "";
  try {
    const refs: string[] = [];
    for (const file of files)
      refs.push(`media:${await importImage(file, file.name, true)}`);
    await loadMine();
    emit("pick", refs);
  }
  catch (err) {
    error.value = `No se pudo leer la imagen: ${err instanceof Error
      ? err.message
      : String(err)}`;
  }
  finally {
    busy.value = false;
  }
}

const copied = ref("");
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = text;
    setTimeout(() => {
      if (copied.value === text)
        copied.value = "";
    }, 1600);
  }
  catch {}
}

const isSelected = (ref: string) => props.selected === ref;
</script>

<template>
  <div class="flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 p-2">
    <div class="flex items-center gap-2">
      <UFieldGroup class="flex-1">
        <UButton
          color="neutral"
          :variant="tab === 'gallery' ? 'solid' : 'outline'"
          size="sm"
          icon="i-tabler-layout-grid"
          label="Galería"
          class="flex-1 justify-center"
          @click="tab = 'gallery'"
        />
        <UButton
          color="neutral"
          :variant="tab === 'mine' ? 'solid' : 'outline'"
          size="sm"
          icon="i-tabler-photo-heart"
          :label="`Tus imágenes${mine.length ? ` (${mine.length})` : ''}`"
          class="flex-1 justify-center"
          @click="tab = 'mine'"
        />
      </UFieldGroup>
    </div>

    <p class="text-xs text-muted">
      <template v-if="tab === 'gallery'">
        Vienen con Acapela y llegan a todas partes: proyector, televisor y teléfonos.
      </template>
      <template v-else>
        Las fotos que trajiste, con el nombre que Acapela les dio. Solo se ven en el proyector de este dispositivo.
      </template>
    </p>

    <div class="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto pe-1" role="listbox" :aria-label="tab === 'gallery' ? 'Imágenes de la galería' : 'Tus imágenes'">
      <template v-if="tab === 'gallery'">
        <button
          v-for="g in GALLERY"
          :key="g.id"
          type="button"
          role="option"
          :aria-selected="isSelected(g.name)"
          class="flex min-w-0 flex-col gap-1 rounded-tile p-1 text-start hover:bg-muted"
          :class="{ 'ring-2 ring-primary': isSelected(g.name) }"
          @click="emit('pick', [g.name])"
        >
          <img
            :src="galleryThumb(g.id)"
            alt=""
            loading="lazy"
            class="aspect-video w-full rounded-tile object-cover"
          >
          <span class="text-xs font-semibold leading-tight">{{ g.label }}</span>
          <span class="truncate font-mono text-[0.68rem] leading-tight text-muted">{{ g.name }}</span>
        </button>
      </template>
      <template v-else>
        <div
          v-for="m in mine"
          :key="m.id"
          class="flex min-w-0 flex-col gap-1 rounded-tile p-1 hover:bg-muted"
          :class="{ 'ring-2 ring-primary': isSelected(`media:${m.id}`) }"
        >
          <button
            type="button"
            role="option"
            :aria-selected="isSelected(`media:${m.id}`)"
            :aria-label="`Usar ${m.name || m.id}`"
            class="flex flex-col gap-1 text-start"
            @click="emit('pick', [`media:${m.id}`])"
          >
            <img
              v-if="m.url"
              :src="m.url"
              alt=""
              class="aspect-video w-full rounded-tile bg-muted object-cover"
            >
            <span class="truncate text-xs font-semibold leading-tight">{{ m.name || "Sin nombre" }}</span>
          </button>
          <span class="flex min-w-0 items-center gap-0.5">
            <code class="min-w-0 flex-1 truncate font-mono text-[0.68rem] leading-tight text-muted">media:{{ m.id }}</code>
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              class="shrink-0"
              :icon="copied === `media:${m.id}` ? 'i-tabler-check' : 'i-tabler-copy'"
              :aria-label="`Copiar el nombre media:${m.id}`"
              :title="copied === `media:${m.id}` ? 'Copiado' : 'Copiar el nombre'"
              @click="copy(`media:${m.id}`)"
            />
          </span>
        </div>
        <p v-if="!mine.length" class="col-span-2 py-6 text-center text-sm text-muted">
          Todavía no trajiste ninguna. Súbela con el botón de abajo: quedará aquí, con su nombre, para usarla en cualquier diapositiva.
        </p>
      </template>
    </div>

    <!-- A new photo: dropped here or picked by tapping. It keeps its name
      and stays in «Tus imágenes». -->
    <UFileUpload
      :model-value="null"
      accept="image/*"
      :multiple="multiple"
      :preview="false"
      icon="i-tabler-photo-down"
      :label="multiple ? 'Arrastra aquí tus fotos' : 'Arrastra aquí una foto'"
      description="o toca para elegirlas de este dispositivo"
      :disabled="busy"
      size="sm"
      :ui="{ base: 'min-h-20 py-2.5' }"
      data-picture-upload
      @update:model-value="onFiles"
    />
    <p v-if="error" class="text-xs text-error">
      {{ error }}
    </p>
  </div>
</template>
