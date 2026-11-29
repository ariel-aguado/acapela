<script lang="ts" setup>
import { useMediaQuery } from "@vueuse/core";

import { GUIDE_TOURS } from "~/utils/guide-tours";

// The help centre (as in Superbiblia's Guía): repeat the guided tours and
// the common questions. Reached from Ajustes.
useHead({ title: "Guía" });

const guide = useGuide();
const culto = useCultoStore();
const programs = useProgramsStore();
// Culto is a computer task (same breakpoint as its button in the header).
const isLarge = useMediaQuery("(min-width: 1024px)");

// Where each tour is taken. The live console needs a service with
// something in it; the program, one received on this phone. The remote's
// is shown on the phone once it is paired, so it is not here.
const tours = computed(() => [
  { id: "cantar", path: "/cantar" },
  { id: "buscar", path: "/search" },
  { id: "favoritos", path: "/favorites" },
  { id: "ajustes", path: "/settings" },
  // On a phone too: a church without a computer prepares and leads the
  // service there (see Ajustes and the home page).
  ...(isLarge.value || culto.current?.items.length
    ? [
        { id: "culto", path: "/culto" },
      ]
    : []),
  ...(culto.current?.items.length
    ? [
        { id: "vivo", path: "/culto/vivo" },
      ]
    : []),
  ...(programs.sorted.length
    ? [
        { id: "programa", path: "/programa" },
      ]
    : []),
].map(t => ({
  ...t,
  tour: GUIDE_TOURS[t.id]!,
  seen: guide.seen.value.includes(t.id),
})));

function startTour(tour: { id: string; path: string }) {
  navigateTo({
    path: tour.path,
    query: { guia: tour.id },
  });
}

const reset = ref(false);
function showAgain() {
  guide.resetSeen();
  reset.value = true;
}

const FAQ = [
  {
    label: "¿Funciona sin conexión?",
    content: "Sí. El himnario se guarda en tu dispositivo la primera vez que lo abres, y después puedes cantar sin internet. Las Biblias de las lecturas del culto también se descargan una sola vez. Lo único que necesita conexión es seguir el culto en vivo desde el teléfono y el mando.",
  },
  {
    label: "¿Dónde se guardan mis favoritos y mis cultos?",
    content: "En este dispositivo, dentro del navegador: no hace falta crear una cuenta y no se envían a ningún servidor. Si borras los datos del navegador, se borran también. Para llevar un culto a otra computadora, descárgalo como archivo desde el menú del culto (…) y ábrelo allí con «Abrir archivo…» o arrastrándolo a la página.",
  },
  {
    label: "¿Cómo cambio de himnario?",
    content: "En Ajustes, en «Himnario». Cada himnario guarda sus propios favoritos y el último himno que abriste.",
  },
  {
    label: "¿Y si el himno no está en mi himnario?",
    content: "Búscalo igual: si no está en el tuyo, Buscar te dice en qué otro himnario está y puedes cantarlo desde allí sin cambiar el tuyo.",
  },
  {
    label: "¿Cómo agrando la letra?",
    content: "Con «Aa», arriba a la derecha. Allí cambias el tamaño, el interlineado, el margen, la letra y el tema claro u oscuro. Lo mismo está en Ajustes, en «Apariencia».",
  },
  {
    label: "¿Cómo proyecto un himno?",
    content: "En la computadora, abre el himno y toca «Proyectar himno», arriba a la derecha. Se abre la consola: con «Abrir proyector» abres la ventana que va a la pantalla de la iglesia (llévala a esa pantalla y ponla a pantalla completa), o con «Presentar aquí» proyectas en la misma pantalla. Las flechas pasan las estrofas.",
  },
  {
    label: "¿Cómo preparo un culto?",
    content: "En la computadora, en la sección Culto. Agrega himnos de cualquier himnario, lecturas de la Biblia, pantallas como la bienvenida, la Santa Cena o la ofrenda, y las diapositivas del sermón en PDF o imágenes. Ordénalos arrastrándolos y, cuando llegue el momento, toca «Iniciar culto». Todo se guarda solo.",
  },
  {
    label: "¿Y si en la iglesia no hay computadora?",
    content: "Prepáralo y proyéctalo desde el teléfono: en Ajustes, «Preparar y proyectar el culto» (o en el inicio, debajo de «¿Proyectan en tu iglesia?»). Tiene lo mismo que en la computadora. Después, el inicio te muestra «Tu culto» para editarlo o iniciarlo.",
  },
  {
    label: "¿Cómo proyecto en un televisor?",
    content: "En la consola en vivo, toca «En un televisor». En el navegador del televisor entra a acapela.app/tv y escribe con el control el código de seis letras que te muestra la consola; luego, «Pantalla completa». El televisor muestra lo que pongas al aire, con los mensajes y el QR, y tu teléfono o computadora sigue siendo la consola. Las diapositivas en PDF o imágenes no llegan al televisor: para ellas, conéctalo por cable o duplica la pantalla.",
  },
  {
    label: "¿Puedo insertar algo que no estaba preparado?",
    content: "Sí, en pleno culto: en la consola en vivo, «Insertar» (o la tecla I) agrega un himno, una lectura, una pantalla o diapositivas, y lo que sigue se acomoda solo. Escribe el número o la cita y pulsa Enter, o elige qué agregar (o «Ajustar» una sugerencia) para prepararlo con las mismas herramientas del editor: la cita con libro, capítulo y versículos, la versión, el diseño, el fondo… viendo cómo quedará antes de insertarlo.",
  },
  {
    label: "¿Cómo sigue la congregación el culto en su teléfono?",
    content: "En Culto, toca «Compartir»: te da un enlace para enviarlo al grupo de la iglesia (por WhatsApp, o copiándolo) y un código QR, que puedes copiar o descargar como imagen. En la consola en vivo está el mismo botón. Durante el culto, el botón del QR en la consola (o la tecla Q) lo muestra sobre la pantalla. En el teléfono se ve el orden del culto, la letra de los himnos y las lecturas, y lo que se está proyectando se marca como «Ahora». Los avisos que salen sobre la pantalla (una alerta, una cuenta regresiva…) también aparecen en el teléfono mientras están proyectados. El programa queda guardado en el teléfono y aparece en el inicio como «Hoy en el culto». Desde allí, «Compartir» lo envía a otra persona, que lo abre sin escanear nada.",
  },
  {
    label: "¿Cómo uso mi teléfono como mando?",
    content: "En la consola en vivo, toca el botón del teléfono con engranaje y escanea el código con el teléfono de quien dirige. Desde allí pasas las pantallas, pones negro o el logo, muestras el QR y lees tus notas. No muestres ese código en el proyector: quien lo tenga puede pasar las pantallas. «Código nuevo» desconecta el teléfono.",
  },
  {
    label: "¿Cómo la instalo?",
    content: "En Ajustes, «Instalar en este dispositivo». Si no aparece el botón, desde el menú del navegador elige «Instalar app» o «Agregar a la pantalla de inicio»; en el iPhone, en Safari, «Compartir» y luego «Agregar a pantalla de inicio». Se abre como una app más.",
  },
  {
    label: "¿Cómo se actualiza?",
    content: "Sola. Cuando hay una versión nueva aparece el aviso «Nueva versión disponible»: toca «Recargar» para verla.",
  },
];
</script>

<template>
  <div class="page-scroll">
    <div class="w-full max-w-2xl mx-auto px-4 py-4 flex flex-col gap-8">
      <div class="flex flex-col gap-1">
        <h2 class="text-2xl font-bold text-highlighted">
          Guía
        </h2>
        <p class="text-sm text-muted">
          Repite los recorridos por la app y encuentra respuestas a las preguntas más comunes.
        </p>
      </div>

      <section class="flex flex-col gap-2" aria-labelledby="g-tours">
        <h3 id="g-tours" class="font-medium">
          Recorridos
        </h3>
        <ul class="rounded-2xl bg-default shadow-card divide-y divide-default overflow-hidden">
          <li v-for="t in tours" :key="t.id">
            <button
              type="button"
              class="w-full flex items-center gap-3 px-4 min-h-16 py-3 text-start hover:bg-muted"
              :data-guide-tour="t.id"
              @click="startTour(t)"
            >
              <span class="size-10 shrink-0 grid place-items-center rounded-xl bg-primary/10 text-primary dark:bg-lime-300/15 dark:text-lime-300">
                <UIcon :name="t.tour.icon" class="size-5" />
              </span>
              <span class="min-w-0 flex-1 flex flex-col">
                <span class="font-semibold">{{ t.tour.title }}</span>
                <span class="text-sm text-muted">{{ t.tour.summary }}</span>
              </span>
              <UIcon
                v-if="t.seen"
                name="i-tabler-check"
                class="size-4.5 shrink-0 text-success"
                aria-label="Visto"
              />
              <UIcon name="i-tabler-player-play" class="size-4.5 shrink-0 text-muted" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <p v-if="!isLarge && !culto.current?.items.length" class="text-sm text-muted">
          Preparar y proyectar el culto se hace sobre todo en la computadora. Si no hay una, empieza en Ajustes, «Preparar y proyectar el culto»: después sus recorridos aparecen aquí.
        </p>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <UButton
            color="neutral"
            variant="link"
            class="px-0"
            icon="i-tabler-refresh"
            label="Volver a mostrarlos al entrar a cada sección"
            :disabled="!guide.seen.value.length"
            @click="showAgain"
          />
          <span v-if="reset" class="text-sm text-muted" role="status">Listo: aparecerán otra vez.</span>
        </div>
      </section>

      <section class="flex flex-col gap-1" aria-labelledby="g-faq">
        <h3 id="g-faq" class="font-medium">
          Preguntas frecuentes
        </h3>
        <UAccordion
          :items="FAQ"
          type="multiple"
          :ui="{ trigger: 'py-3 text-base font-semibold', body: 'pb-4 text-base text-muted leading-relaxed' }"
        />
      </section>
    </div>
  </div>
</template>
