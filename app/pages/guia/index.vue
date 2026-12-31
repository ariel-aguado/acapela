<script lang="ts" setup>
import { GUIDE_TOURS } from "~/utils/guide-tours";

// The help centre (as in Superbiblia's Guía): repeat the guided tours and
// the common questions. Reached from Ajustes.
useHead({ title: "Guía" });

const guide = useGuide();
const culto = useCultoStore();
const programs = useProgramsStore();
// On an iPhone or an iPad the answers never offer the Android app
// (use-platform.ts: one install per device).
const { ios } = usePlatform();

// Where each tour is taken. The live console needs a service with
// something in it; the program, one received on this phone. The remote's
// is shown on the phone once it is paired, so it is not here.
const tours = computed(() => [
  { id: "cantar", path: "/cantar" },
  { id: "buscar", path: "/search" },
  { id: "favoritos", path: "/favorites" },
  { id: "ajustes", path: "/settings" },
  // Everywhere: the service is prepared on the computer or the phone, and
  // led from either (the home's «Preparar el culto», Ajustes).
  { id: "culto", path: "/culto" },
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
    content: `Sí. El himnario se guarda en tu dispositivo la primera vez que lo abres, y después puedes cantar sin internet. Las Biblias de las lecturas del culto también se descargan una sola vez. Proyectar tampoco la necesita${ios ? "" : ", ni en la ventana del proyector ni en el televisor conectado a la app de Android"}. Lo único que necesita conexión es que la congregación siga el culto en su teléfono, el mando y el televisor inteligente con acapela.app/tv.`,
  },
  {
    label: "¿Dónde se guardan mis favoritos y mis cultos?",
    content: "En este dispositivo: no hace falta crear una cuenta y no se envían a ningún servidor. Si borras los datos del navegador, o desinstalas la app, se borran también. Para llevar un culto a otro dispositivo, por ejemplo de la computadora donde lo preparaste al teléfono desde donde lo diriges, descárgalo como archivo desde el menú del culto (…), envíatelo por correo o un chat y ábrelo allí con «Abrir archivo…» o arrastrándolo a la página.",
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
    label: "¿Cómo le cambio el nombre al culto?",
    content: "Toca el nombre, arriba en la página del culto, y escribe el nuevo: se guarda solo. En la computadora, al pasar el ratón aparece un lápiz dentro del nombre; en el teléfono está siempre a la vista. La flecha de al lado abre tus otros cultos.",
  },
  {
    label: "¿Cómo vuelvo al inicio?",
    content: "Con el logo de Acapela, arriba a la izquierda, desde cualquier página. En el inicio están «Preparar el culto» y «Abrir el himnario» y, en el teléfono, los himnos que estabas cantando.",
  },
  {
    label: "¿Cómo agrando la letra?",
    content: "Con «Aa», arriba a la derecha al cantar, buscar o preparar el culto. Allí cambias el tamaño, el interlineado, el margen, la letra y el tema claro u oscuro. Lo mismo está en Ajustes, en «Apariencia».",
  },
  {
    label: "¿Cómo proyecto un himno?",
    content: "En la computadora, abre el himno y toca «Proyectar himno», arriba a la derecha. Se abre la consola: con «Abrir proyector» abres la ventana que va a la pantalla de la iglesia (llévala a esa pantalla y ponla a pantalla completa; el mismo botón la cierra), o con «Presentar aquí», en «Opciones», proyectas en la misma pantalla. Las flechas pasan las estrofas.",
  },
  {
    label: "¿Cómo preparo un culto?",
    content: "En la computadora o en el teléfono, toca «Preparar el culto» en el inicio (al inicio se llega con el logo de Acapela). También está en Ajustes, en «Preparar y proyectar el culto». Agrega himnos de cualquier himnario, lecturas de la Biblia, diapositivas para los momentos del culto, como la bienvenida, la Santa Cena o la ofrenda, y la presentación del sermón, en PDF, imágenes o escrita en Markdown. Ordénalos arrastrándolos y, cuando llegue el momento, toca «Iniciar culto». Todo se guarda solo.",
  },
  {
    label: "¿Qué diferencia hay entre una diapositiva y una presentación?",
    content: "Una diapositiva suelta lleva un texto breve para un momento del culto: la bienvenida, la oración, la ofrenda, un anuncio o el logo; cada una llega con su fondo, que puedes cambiar en «Aspecto». Una presentación es un conjunto de diapositivas para desarrollar un tema, como el sermón o un estudio: desde una plantilla, escrita en Markdown, o de un PDF o imágenes. Los himnos y las lecturas también se reparten solos en las diapositivas que hagan falta.",
  },
  {
    label: "¿Puedo dirigir el culto desde el teléfono?",
    content: `Sí, haya o no computadora en la iglesia. Prepáralo en la computadora (y pásalo al teléfono como archivo) o en el mismo teléfono: tiene lo mismo. ${ios
      ? "La consola funciona en Safari, y un televisor inteligente proyecta con acapela.app/tv."
      : "En Android, con la app de Acapela, el televisor muestra solo lo proyectado y el teléfono sigue siendo la consola. En el iPhone, la consola funciona en Safari, y un televisor inteligente proyecta con acapela.app/tv."} Empieza en el inicio, con «Preparar el culto».`,
  },
  {
    label: "¿Cómo proyecto en un televisor?",
    content: `${ios
      ? ""
      : "Con la app de Android: conecta el teléfono al televisor (Smart View, Transmitir pantalla o un cable HDMI con adaptador USB-C) y en la consola en vivo toca «Al televisor». El televisor muestra solo lo que pongas al aire, también las diapositivas, y en el teléfono sigues con la consola: el orden, las notas, insertar. Sin la app, con un televisor inteligente: "}en la consola en vivo, abre «Opciones» y toca «En un televisor». En el navegador del televisor entra a acapela.app/tv y escribe con el control el código de seis letras que te muestra la consola; luego, «Pantalla completa». El televisor muestra lo que pongas al aire, con los mensajes y el QR, y tu teléfono o computadora sigue siendo la consola. Las diapositivas en Markdown sí llegan, sin sus imágenes; las de PDF o imágenes, no: para ellas, ${ios ? "conéctalo por cable a una computadora" : "usa la app de Android o conéctalo por cable a una computadora"}.`,
  },
  {
    label: "¿Cómo escribo diapositivas en Markdown?",
    content: "En el culto, «Añadir» y luego «Presentación»: elige una plantilla ya diseñada (predicación, estudio, niños, anuncios…), rellena el título, el pasaje y los puntos, y queda lista para cambiar lo que falte. Por dentro es un solo texto, y unas pocas marcas lo convierten en diapositivas: --- empieza otra, # hace un título, - una lista y > una cita. La guía «Diapositivas en Markdown», aquí arriba, lo explica paso a paso con ejemplos.",
  },
  {
    label: "¿Puedo insertar algo que no estaba preparado?",
    content: "Sí, en pleno culto: en la consola en vivo, «Insertar» (o la tecla I) agrega un himno, una lectura, una diapositiva o una presentación, y lo que sigue se acomoda solo. Escribe el número o la cita y pulsa Enter, o elige qué agregar (o «Ajustar» una sugerencia) para prepararlo con las mismas herramientas del editor: la cita con libro, capítulo y versículos, la versión, el diseño, el fondo… viendo cómo quedará antes de insertarlo.",
  },
  {
    label: "¿Puede salir sola la cita que se anuncia?",
    content: "En la computadora, con Chrome, sí. La consola en vivo escucha desde que empieza el culto: permite el micrófono cuando el navegador lo pida. Para detenerla, la X de su barra o la tecla E, y confirma; en «Opciones», «Escuchar las citas» la vuelve a activar. La primera vez se descarga el reconocimiento de voz en español, y después funciona sin conexión. Cuando alguien dice «Juan tres, dieciséis» o «los cinco primeros versículos del capítulo tres de los Hechos», o lee un pasaje sin anunciarlo, la cita aparece arriba con su texto: «Mostrar» (o la tecla V) la proyecta, y → vuelve a donde iba el culto. Para otra versión de la Biblia, dila con la cita («Juan tres, dieciséis, en la Nueva Versión Internacional») o después («en la NVI»), o tócala junto a la cita; también cambia la lectura que ya está proyectada. Si te equivocaste de cita, corrígela de viva voz: «dos versículos atrás», «el capítulo siguiente» o «corrige la cita: Hechos dos, treinta y seis»; «Deshacer» la devuelve. Si esa cita ya está en las diapositivas del sermón, va a esa diapositiva. Mientras se lee la cita proyectada, las palabras cambian de color a medida que se leen y sus pantallas avanzan solas. En las opciones eliges la entrada de sonido (la de la consola de sonido se entiende mucho mejor que el micrófono de la computadora) y si la cita sale sin confirmar. El sonido no se graba ni sale de la computadora.",
  },
  {
    label: "¿Cómo sigue la congregación el culto en su teléfono?",
    content: "En Culto, toca «Compartir»: te da un enlace para copiarlo o enviarlo por WhatsApp al grupo de la iglesia. En la consola en vivo también está, en «Opciones». Durante el culto, «Mostrar el código QR», ahí mismo (o la tecla Q), lo muestra sobre la pantalla. En el teléfono se ve el orden del culto, la letra de los himnos y las lecturas, y lo que se está proyectando se marca como «Ahora». Los avisos que salen sobre la pantalla (una alerta, una cuenta regresiva…) también aparecen en el teléfono mientras están proyectados. El programa queda guardado en el teléfono y aparece en el inicio como «Hoy en el culto». Desde allí, «Compartir» lo envía a otra persona, que lo abre sin escanear nada.",
  },
  {
    label: "¿Cómo uso mi teléfono como mando?",
    content: "En la consola en vivo, abre «Opciones», toca «Mando en el teléfono» y escanea el código con el teléfono de quien dirige. Desde allí pasas las diapositivas, pones negro o el logo, muestras el QR y lees tus notas. No muestres ese código en el proyector: quien lo tenga puede pasar las diapositivas. Si un toque no llega a la consola, el mando avisa: «No llegó, toca otra vez». «Código nuevo» desconecta el teléfono.",
  },
  {
    label: "¿Cómo la instalo?",
    content: ios
      ? "En Safari, toca «Compartir» y luego «Agregar a pantalla de inicio». Se abre como una app más y funciona sin conexión."
      : "Depende del dispositivo. En un teléfono Android, toca «Instalar» en el aviso «Instala Acapela», al final del inicio con «Instalar Acapela», o en Ajustes, «Instalar en este dispositivo». Si vas a proyectar en el televisor desde el teléfono, descarga la app para Android desde acapela.app/android: es gratis. En el iPhone o el iPad, en Safari, toca «Compartir» y luego «Agregar a pantalla de inicio». En la computadora, al final del inicio o en Ajustes, o desde el menú del navegador, «Instalar app». Se abre como una app más y funciona sin conexión.",
  },
  ...(ios
    ? []
    : [
        {
          label: "¿Es segura la app de Android?",
          content: "Sí. Mientras llega a Google Play se descarga solo desde acapela.app, firmada por Acapela: en acapela.app/android está la huella de la firma para comprobarla. Android pide permiso una vez para instalar apps descargadas por el navegador. La app no pide acceso a tus contactos, fotos ni ubicación.",
        },
      ]),
  {
    label: "¿Cómo se actualiza?",
    content: `Sola: cuando hay una versión nueva aparece el aviso «Nueva versión disponible»; toca «Recargar» para verla.${ios ? "" : " La app de Android se actualiza descargando la versión nueva desde acapela.app/android: se instala encima y conservas tus cultos y favoritos."}`,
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
        <ul class="rounded-panel bg-default shadow-card divide-y divide-default overflow-hidden">
          <li v-for="t in tours" :key="t.id">
            <button
              type="button"
              class="w-full flex items-center gap-3 px-4 min-h-16 py-3 text-start hover:bg-muted"
              :data-guide-tour="t.id"
              @click="startTour(t)"
            >
              <span class="size-10 shrink-0 grid place-items-center rounded-item bg-primary/10 text-primary dark:bg-lime-300/15 dark:text-lime-300">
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
        <p v-if="!culto.current?.items.length" class="text-sm text-muted">
          El recorrido «Cómo dirigir en vivo» aparece cuando tu culto tenga algo.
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

      <section class="flex flex-col gap-2" aria-labelledby="g-manuals">
        <h3 id="g-manuals" class="font-medium">
          Paso a paso
        </h3>
        <NuxtLink to="/guia/markdown" class="flex items-center gap-3 rounded-panel bg-default px-4 min-h-16 py-3 shadow-card hover:bg-muted">
          <span class="size-10 shrink-0 grid place-items-center rounded-item bg-primary/10 text-primary dark:bg-lime-300/15 dark:text-lime-300">
            <UIcon name="i-tabler-markdown" class="size-5" />
          </span>
          <span class="min-w-0 flex-1 flex flex-col">
            <span class="font-semibold">Diapositivas en Markdown</span>
            <span class="text-sm text-muted">Escribe el sermón como texto: títulos, listas, citas, imágenes y diagramas, con ejemplos.</span>
          </span>
          <UIcon name="i-tabler-chevron-right" class="size-4.5 shrink-0 text-muted" aria-hidden="true" />
        </NuxtLink>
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
