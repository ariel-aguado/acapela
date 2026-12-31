<script setup lang="ts">
import type { CultoItem } from "~~/lib/culto";

import { GALLERY, galleryThumb } from "~/utils/culto/backgrounds";
import { GUIDE_KEYS, GUIDE_SHEET, guideSections } from "~/utils/culto/markdown-guide";
import { SECTION_MOMENT_LABELS } from "~~/lib/culto";

// How slides are written in Markdown, for someone who has never done it:
// a section for each thing, each with what is written beside how it is
// projected (drawn by the same code as the projector, with this church's
// look). On its own page (/guia/markdown) and in the editor, beside the
// text. Narrow (a side panel, a phone): the example over its screens.

const sections = guideSections();

const items = computed<CultoItem[]>(() => sections.flatMap(s => s.examples.map((e, i) => ({
  id: `guia-md-${s.id}-${i}`,
  kind: "markdown" as const,
  title: "",
  markdown: e.preview ?? e.code,
}))));
const { entries } = useCultoScreens(items);
const screensOf = (section: string, i: number) => entries.value.find(e => e.item.id === `guia-md-${section}-${i}`);

/** A line of the guide in pieces: `code`, **bold**, *italic* and plain text. */
function pieces(text: string): { kind: "code" | "b" | "i" | "text"; text: string }[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).filter(Boolean).map((p) => {
    if (p.startsWith("`")) {
      return {
        kind: "code",
        text: p.slice(1, -1).trim(),
      };
    }
    if (p.startsWith("**")) {
      return {
        kind: "b",
        text: p.slice(2, -2),
      };
    }
    if (p.startsWith("*") && p.length > 2) {
      return {
        kind: "i",
        text: p.slice(1, -1),
      };
    }
    return { kind: "text", text: p };
  });
}

// The gallery by the moment each picture is for, in the order of a service.
const MOMENTS = [
  "welcome",
  "prayer",
  "sermon",
  "reading",
  "hymns",
  "supper",
  "offering",
  "notices",
  "farewell",
  "",
] as const;
const galleryGroups = MOMENTS.map(m => ({
  name: m === ""
    ? "Para cualquier momento"
    : m === "reading"
      ? "Lecturas"
      : SECTION_MOMENT_LABELS[m],
  list: GALLERY.filter(g => (g.for[0] ?? "") === m),
})).filter(g => g.list.length);

const root = useTemplateRef<HTMLElement>("root");
function go(id: string) {
  root.value?.querySelector(`#guia-md-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const copied = ref("");
async function copy(key: string, code: string) {
  try {
    await navigator.clipboard.writeText(code);
    copied.value = key;
    setTimeout(() => {
      if (copied.value === key)
        copied.value = "";
    }, 1600);
  }
  catch {}
}
</script>

<template>
  <div ref="root" class="@container flex flex-col gap-10">
    <!-- What it is, in four lines -->
    <section class="flex flex-col gap-3 rounded-panel bg-primary/8 p-4 ring-1 ring-primary/20 dark:bg-lime-300/8 dark:ring-lime-300/20" aria-label="Lo esencial">
      <p class="text-base leading-relaxed">
        Escribe el sermón como un texto sencillo y Acapela lo convierte en diapositivas, con el fondo, la letra y el nombre de tu iglesia. En cada ejemplo, a un lado lo que escribes y al otro cómo se proyecta.
      </p>
      <ul class="grid gap-2 @lg:grid-cols-2 text-sm">
        <li class="flex gap-2">
          <UIcon name="i-tabler-separator-horizontal" class="mt-0.5 size-4.5 shrink-0 text-primary dark:text-lime-300" />
          <span><code class="guide-code">---</code> solo en una línea: diapositiva nueva.</span>
        </li>
        <li class="flex gap-2">
          <UIcon name="i-tabler-heading" class="mt-0.5 size-4.5 shrink-0 text-primary dark:text-lime-300" />
          <span><code class="guide-code">#</code> al principio: un título.</span>
        </li>
        <li class="flex gap-2">
          <UIcon name="i-tabler-list" class="mt-0.5 size-4.5 shrink-0 text-primary dark:text-lime-300" />
          <span><code class="guide-code">-</code> al principio: un punto de una lista.</span>
        </li>
        <li class="flex gap-2">
          <UIcon name="i-tabler-quote" class="mt-0.5 size-4.5 shrink-0 text-primary dark:text-lime-300" />
          <span><code class="guide-code">&gt;</code> al principio: una cita o un versículo.</span>
        </li>
      </ul>
      <p class="text-sm text-muted">
        No tienes que memorizar nada: el diseño, las imágenes, el fondo y las letras de cada diapositiva se eligen con botones, tocando la diapositiva.
      </p>
    </section>

    <!-- Contents -->
    <nav aria-label="En esta guía" class="flex flex-col gap-2">
      <h3 class="text-sm font-bold text-highlighted">
        En esta guía
      </h3>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="s in sections"
          :key="s.id"
          color="neutral"
          variant="soft"
          size="sm"
          :icon="s.icon"
          :label="s.title"
          @click="go(s.id)"
        />
        <UButton
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-tabler-file-text"
          label="Archivos"
          @click="go('archivos')"
        />
        <UButton
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-tabler-table"
          label="Hoja rápida"
          @click="go('hoja')"
        />
      </div>
    </nav>

    <section
      v-for="(s, n) in sections"
      :id="`guia-md-${s.id}`"
      :key="s.id"
      class="flex scroll-mt-4 flex-col gap-4"
      :aria-labelledby="`guia-md-${s.id}-h`"
    >
      <div class="flex items-center gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-item bg-primary/10 text-primary dark:bg-lime-300/15 dark:text-lime-300">
          <UIcon :name="s.icon" class="size-5" />
        </span>
        <h3 :id="`guia-md-${s.id}-h`" class="text-lg font-bold text-highlighted">
          <span class="text-muted tabular-nums">{{ n + 1 }}.</span> {{ s.title }}
        </h3>
      </div>
      <p v-for="(line, j) in s.intro" :key="j" class="max-w-prose leading-relaxed">
        <template v-for="(p, k) in pieces(line)" :key="k">
          <code v-if="p.kind === 'code'" class="guide-code">{{ p.text }}</code>
          <strong v-else-if="p.kind === 'b'">{{ p.text }}</strong>
          <em v-else-if="p.kind === 'i'">{{ p.text }}</em>
          <template v-else>
            {{ p.text }}
          </template>
        </template>
      </p>

      <!-- Each example: what is written | how it is projected -->
      <div
        v-for="(e, i) in s.examples"
        :key="i"
        class="flex flex-col gap-2"
      >
        <h4 v-if="e.title" class="text-sm font-semibold">
          {{ e.title }}
        </h4>
        <div class="grid gap-3 @2xl:grid-cols-2">
          <div class="relative min-w-0 rounded-item bg-elevated ring-1 ring-default">
            <div class="flex items-center justify-between gap-2 border-b border-default px-3 py-1.5">
              <span class="text-xs font-semibold uppercase tracking-wide text-muted">Lo que escribes</span>
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                :icon="copied === `${s.id}-${i}` ? 'i-tabler-check' : 'i-tabler-copy'"
                :label="copied === `${s.id}-${i}` ? 'Copiado' : 'Copiar'"
                @click="copy(`${s.id}-${i}`, e.code)"
              />
            </div>
            <pre class="overflow-x-auto px-3 py-2.5 font-mono text-sm leading-relaxed whitespace-pre">{{ e.code }}</pre>
          </div>
          <div class="flex min-w-0 flex-col gap-1.5">
            <span class="text-xs font-semibold uppercase tracking-wide text-muted">Cómo se proyecta</span>
            <div
              class="grid gap-2"
              :class="(screensOf(s.id, i)?.screens.length ?? 1) > 1 ? 'grid-cols-2' : 'grid-cols-1'"
            >
              <template v-if="screensOf(s.id, i)?.screens.length">
                <figure
                  v-for="(screen, k) in screensOf(s.id, i)!.screens"
                  :key="k"
                  class="flex flex-col gap-1"
                >
                  <div class="overflow-hidden rounded-item ring-1 ring-default">
                    <CultoScreen :screen="screen" />
                  </div>
                  <figcaption v-if="screensOf(s.id, i)!.screens.length > 1" class="text-xs text-muted tabular-nums">
                    {{ s.id === 'clics' ? (k ? `Clic ${k}` : 'Al llegar') : `Pantalla ${k + 1}` }}
                  </figcaption>
                </figure>
              </template>
              <div v-else class="grid aspect-video place-items-center rounded-item bg-muted ring-1 ring-default">
                <UIcon name="i-tabler-loader-2" class="size-5 animate-spin text-muted" />
              </div>
            </div>
          </div>
        </div>
        <p v-if="e.note" class="text-sm text-muted">
          <template v-for="(p, k) in pieces(e.note)" :key="k">
            <code v-if="p.kind === 'code'" class="guide-code">{{ p.text }}</code>
            <template v-else>
              {{ p.text }}
            </template>
          </template>
        </p>
      </div>

      <!-- The keys a slide can have -->
      <div v-if="s.id === 'ajustes'" class="overflow-hidden rounded-item ring-1 ring-default">
        <table class="w-full text-sm">
          <thead class="bg-elevated text-start">
            <tr>
              <th scope="col" class="px-3 py-2 text-start font-semibold">
                Escribe
              </th>
              <th scope="col" class="px-3 py-2 text-start font-semibold">
                Para qué
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="k in GUIDE_KEYS" :key="k.key" class="align-top">
              <td class="px-3 py-2">
                <code class="guide-code">{{ k.key }}:</code>
                <div class="mt-1 text-xs text-muted">
                  {{ k.values }}
                </div>
              </td>
              <td class="px-3 py-2">
                {{ k.what }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- The gallery: each picture with the name to write -->
      <div v-if="s.gallery" class="flex flex-col gap-4 rounded-panel bg-elevated/40 p-4 ring-1 ring-default">
        <div class="flex flex-col gap-1">
          <h4 class="font-semibold text-highlighted">
            La galería de Acapela
          </h4>
          <p class="text-sm text-muted">
            Debajo de cada imagen está el nombre que se escribe, tal cual, después de <code class="guide-code">image:</code>, <code class="guide-code">background:</code> o entre los paréntesis de <code class="guide-code">![]()</code>. Toca «Copiar» y pégalo en el texto.
          </p>
        </div>
        <div v-for="group in galleryGroups" :key="group.name" class="flex flex-col gap-2">
          <h5 class="text-xs font-bold uppercase tracking-wider text-muted">
            {{ group.name }}
          </h5>
          <ul class="grid grid-cols-2 gap-3 @lg:grid-cols-3 @3xl:grid-cols-4">
            <li v-for="g in group.list" :key="g.id" class="flex min-w-0 flex-col gap-1">
              <img
                :src="galleryThumb(g.id)"
                :alt="g.label"
                loading="lazy"
                class="aspect-video w-full rounded-item object-cover ring-1 ring-default"
              >
              <span class="text-sm font-semibold leading-tight">
                {{ g.label }}<span v-if="g.light" class="font-normal text-muted"> · claro</span>
              </span>
              <span class="flex min-w-0 items-center gap-1">
                <code class="min-w-0 truncate font-mono text-xs text-muted">{{ g.name }}</code>
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  class="shrink-0"
                  :icon="copied === `g-${g.id}` ? 'i-tabler-check' : 'i-tabler-copy'"
                  :aria-label="`Copiar el nombre ${g.name}`"
                  :title="copied === `g-${g.id}` ? 'Copiado' : 'Copiar el nombre'"
                  @click="copy(`g-${g.id}`, g.name)"
                />
              </span>
            </li>
          </ul>
        </div>
      </div>

      <p v-if="s.tip" class="flex max-w-prose gap-2 rounded-item bg-elevated/60 px-3 py-2.5 text-sm">
        <UIcon name="i-tabler-bulb" class="mt-0.5 size-4.5 shrink-0 text-warning" />
        <span>
          <template v-for="(p, k) in pieces(s.tip)" :key="k">
            <code v-if="p.kind === 'code'" class="guide-code">{{ p.text }}</code>
            <template v-else>
              {{ p.text }}
            </template>
          </template>
        </span>
      </p>
    </section>

    <!-- Files -->
    <section id="guia-md-archivos" class="flex scroll-mt-4 flex-col gap-3" aria-labelledby="guia-md-archivos-h">
      <div class="flex items-center gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-item bg-primary/10 text-primary dark:bg-lime-300/15 dark:text-lime-300">
          <UIcon name="i-tabler-file-text" class="size-5" />
        </span>
        <h3 id="guia-md-archivos-h" class="text-lg font-bold text-highlighted">
          Guardar, compartir y abrir
        </h3>
      </div>
      <ul class="flex max-w-prose flex-col gap-2 leading-relaxed">
        <li class="flex gap-2">
          <UIcon name="i-tabler-download" class="mt-1 size-4.5 shrink-0 text-muted" />
          <span><strong>Descargar</strong>, en «Opciones», guarda el texto como un archivo .md (o un .zip, si tiene imágenes), para guardarlo o enviarlo a otro hermano.</span>
        </li>
        <li class="flex gap-2">
          <UIcon name="i-tabler-file-upload" class="mt-1 size-4.5 shrink-0 text-muted" />
          <span><strong>Abrir .md, .html o .zip</strong>, también en «Opciones», trae un sermón ya escrito (una presentación hecha como página web se convierte en texto). Si el archivo nombra sus imágenes, elígelas junto con él, o ábrelo en un .zip que las tenga.</span>
        </li>
        <li class="flex gap-2">
          <UIcon name="i-tabler-device-tv" class="mt-1 size-4.5 shrink-0 text-muted" />
          <span>Como son texto, las diapositivas también llegan al televisor y a los teléfonos que siguen el culto. Las notas no: esas son solo para ti.</span>
        </li>
      </ul>
    </section>

    <!-- Quick sheet -->
    <section id="guia-md-hoja" class="flex scroll-mt-4 flex-col gap-3" aria-labelledby="guia-md-hoja-h">
      <div class="flex items-center gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-item bg-primary/10 text-primary dark:bg-lime-300/15 dark:text-lime-300">
          <UIcon name="i-tabler-table" class="size-5" />
        </span>
        <h3 id="guia-md-hoja-h" class="text-lg font-bold text-highlighted">
          Hoja rápida
        </h3>
      </div>
      <div class="overflow-hidden rounded-item ring-1 ring-default">
        <table class="w-full text-sm">
          <tbody class="divide-y divide-default">
            <tr v-for="[code, what] in GUIDE_SHEET" :key="code" class="align-top">
              <td class="w-[45%] bg-elevated/60 px-3 py-2">
                <code class="whitespace-pre font-mono text-xs">{{ code }}</code>
              </td>
              <td class="px-3 py-2">
                {{ what }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.guide-code {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.875em;
  padding: 0.05em 0.35em;
  border-radius: 0.3em;
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  white-space: pre;
}
</style>
