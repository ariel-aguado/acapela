// Guided tours of the app (see use-guide.ts, with driver.js, as in
// Superbiblia). Each step points at an element marked data-guia="<target>";
// a step whose element is not on screen when the tour starts (the reader's
// list on the phone, a section's map with one element) is left out. What
// moves or changes from the computer up carries its text in `variants`.

type GuideSide = "top" | "bottom" | "left" | "right";

/** From the computer up: one top bar, the reader's list, Culto. Same as `lg`. */
export const DESKTOP_UP = "(min-width: 64rem)";

/** With a keyboard and a mouse: the console's key hints show (vivo.vue's .kbd-hint). */
export const KEYBOARD = "(hover: hover) and (pointer: fine)";

export type GuideStep = {
  target: string;
  title: string;
  description: string;
  side?: GuideSide;
  /** Another text or side when the screen matches `media` (the first that matches). */
  variants?: { media: string; title?: string; description?: string; side?: GuideSide }[];
};

export type GuideTour = {
  id: string;
  title: string;
  /** What it teaches, in the Guía. */
  summary: string;
  icon: string;
  steps: GuideStep[];
};

export const GUIDE_TOURS: Record<string, GuideTour> = {
  cantar: {
    id: "cantar",
    title: "Cómo cantar",
    summary: "Pasar de himno, ir a un número, favoritos y el tamaño de la letra.",
    icon: "i-tabler-music",
    steps: [
      {
        target: "himno",
        title: "El himno",
        description: "Desliza a los lados para pasar al himno anterior o al siguiente. Hacia abajo sigue la letra, estrofa por estrofa.",
        side: "top",
        variants: [
          {
            media: DESKTOP_UP,
            description: "Las flechas ← → del teclado te llevan al himno anterior o al siguiente. Con ? ves todos los atajos.",
          },
        ],
      },
      {
        target: "lista-himnos",
        title: "Todos los himnos a mano",
        description: "Filtra por número o por título y toca uno para abrirlo, sin dejar de leer.",
        side: "right",
      },
      {
        target: "ir-al-himno",
        title: "Ir al himno",
        description: "Escribe el número que anunciaron y llegas directo. Es lo que más se usa en un culto, por eso está siempre en el medio.",
        side: "top",
        variants: [
          {
            media: DESKTOP_UP,
            description: "Escribe el número que anunciaron y llegas directo. También con la tecla G.",
            side: "bottom",
          },
        ],
      },
      {
        target: "favorito",
        title: "Guárdalo en favoritos",
        description: "El corazón guarda el himno en Favoritos, para encontrarlo enseguida la próxima vez.",
        side: "bottom",
      },
      {
        target: "apariencia",
        title: "Letra a tu medida",
        description: "El tamaño, el interlineado, el margen, la letra y el tema claro u oscuro. Se aplica en toda la app.",
        side: "bottom",
      },
      {
        target: "proyectar-himno",
        title: "Proyéctalo",
        description: "Lleva el himno abierto a la consola de proyección, sin preparar un culto: abre el proyector y pasa las estrofas.",
        side: "bottom",
      },
      {
        target: "secciones",
        title: "Las secciones",
        description: "Buscar, Favoritos y Ajustes. En Ajustes está la Guía, donde puedes repetir este recorrido.",
        side: "top",
        variants: [
          {
            media: DESKTOP_UP,
            description: "Buscar, Favoritos y Ajustes. En Ajustes está la Guía, donde puedes repetir este recorrido. Para preparar el culto, vuelve al inicio con el logo.",
            side: "bottom",
          },
        ],
      },
    ],
  },
  buscar: {
    id: "buscar",
    title: "Cómo buscar un himno",
    summary: "Por número, título o una frase de la letra, también en otros himnarios.",
    icon: "i-tabler-search",
    steps: [
      {
        target: "buscar-campo",
        title: "Busca como lo recuerdes",
        description: "El número, una palabra del título o una frase de la letra, aunque no lleve tildes. Si no está en tu himnario, te dice en cuál está.",
        side: "bottom",
        variants: [
          {
            media: DESKTOP_UP,
            description: "El número, una palabra del título o una frase de la letra, aunque no lleve tildes. Con ↑ ↓ eliges un resultado y lo ves a la derecha; Enter lo abre. La tecla / te trae aquí.",
          },
        ],
      },
      {
        target: "buscar-recientes",
        title: "Los últimos que abriste",
        description: "Para volver a un himno de hace un rato sin buscarlo otra vez.",
        side: "bottom",
      },
      {
        target: "buscar-todos",
        title: "Todo el himnario",
        description: "Recórrelo por número o por título. Toca un himno para cantarlo.",
        side: "top",
        variants: [
          {
            media: DESKTOP_UP,
            description: "Recórrelo por número o por título; los números de arriba saltan a cada centena. Toca un himno para cantarlo.",
            side: "bottom",
          },
        ],
      },
    ],
  },
  favoritos: {
    id: "favoritos",
    title: "Cómo usar los favoritos",
    summary: "Buscar, ordenar y pasar varios favoritos al culto.",
    icon: "i-tabler-heart",
    steps: [
      {
        target: "favoritos-vacio",
        title: "Todavía no hay favoritos",
        description: "Toca el corazón arriba de un himno mientras lo cantas y aparecerá aquí. Cada himnario guarda los suyos.",
        side: "bottom",
      },
      {
        target: "favoritos-buscar",
        title: "Busca en tus favoritos",
        description: "Por número, título o una frase de la letra.",
        side: "bottom",
      },
      {
        target: "favoritos-orden",
        title: "Ordénalos",
        description: "Por número, por título o por los que agregaste hace poco.",
        side: "bottom",
      },
      {
        target: "favoritos-grupos",
        title: "Salta a un grupo",
        description: "Con muchos favoritos, estos botones te llevan a cada grupo de la lista.",
        side: "bottom",
      },
      {
        target: "favoritos-seleccionar",
        title: "Varios a la vez",
        description: "Elige varios para agregarlos juntos al culto o quitarlos de Favoritos.",
        side: "bottom",
      },
    ],
  },
  ajustes: {
    id: "ajustes",
    title: "Los ajustes",
    summary: "Cambiar de himnario, la apariencia, instalar y compartir.",
    icon: "i-tabler-settings",
    steps: [
      {
        target: "ajustes-himnario",
        title: "Tu himnario",
        description: "Elige con qué himnario cantas. Cada uno guarda sus favoritos y el último himno abierto.",
        side: "bottom",
        variants: [
          { media: DESKTOP_UP, side: "right" },
        ],
      },
      {
        target: "ajustes-biblias",
        title: "Biblias para el culto",
        description: "Las versiones de la Biblia que usan las lecturas del culto. Se descargan una vez y funcionan sin conexión.",
        side: "right",
      },
      {
        target: "ajustes-apariencia",
        title: "Apariencia",
        description: "Los mismos controles que «Aa» en la lectura: tamaño, interlineado, margen, letra y tema.",
        side: "top",
        variants: [
          { media: DESKTOP_UP, side: "left" },
        ],
      },
      {
        target: "ajustes-app",
        title: "La aplicación",
        description: "Instálala para abrirla más rápido y sin conexión, comparte el enlace con quien quieras o prepara el culto desde aquí.",
        side: "top",
        variants: [
          { media: DESKTOP_UP, side: "right" },
        ],
      },
      {
        target: "ajustes-guia",
        title: "La Guía",
        description: "Aquí repites estos recorridos y encuentras respuestas a las preguntas más comunes.",
        side: "top",
        variants: [
          { media: DESKTOP_UP, side: "right" },
        ],
      },
    ],
  },
  culto: {
    id: "culto",
    title: "Cómo preparar un culto",
    summary: "Tu iglesia, el orden, las pantallas, los mensajes y compartirlo con la congregación.",
    icon: "i-tabler-list-details",
    steps: [
      {
        target: "culto-nombre",
        title: "Tu culto",
        description: "Toca el nombre, o el lápiz, y escribe el nuevo. La flecha abre tus otros cultos, crea uno nuevo, lo duplica para otro día o los muestra todos para organizarlos.",
        side: "bottom",
        variants: [
          {
            media: KEYBOARD,
            description: "Haz clic en el nombre, o en el lápiz que aparece dentro al pasar el ratón, y escribe el nuevo. La flecha abre tus otros cultos, crea uno nuevo, lo duplica para otro día o los muestra todos para organizarlos. El logo, a la izquierda, te lleva al inicio.",
          },
        ],
      },
      {
        target: "culto-iglesia",
        title: "Tu iglesia",
        description: "El nombre, el logo, el fondo y la letra de todas las pantallas, para todos tus cultos. Se guarda en este dispositivo y viaja con el culto cuando lo descargas como archivo. También está en Ajustes.",
        side: "bottom",
      },
      {
        target: "culto-fecha",
        title: "Cuándo",
        description: "La fecha y, si quieres, la hora: distingue varios cultos del mismo día.",
        side: "bottom",
      },
      {
        target: "culto-agregar",
        title: "Agrega lo que va a pasar",
        description: "Himnos de cualquier himnario, lecturas de la Biblia, pantallas (bienvenida, Santa Cena, ofrenda, anuncios…) y las diapositivas del sermón en PDF, imágenes o escritas en Markdown.",
        side: "right",
      },
      {
        target: "culto-orden",
        title: "El orden del culto",
        description: "Arrastra cada elemento desde su agarrador para cambiarlo de lugar, o júntalos en secciones. Entre dos elementos puedes insertar otro. Todo se guarda solo.",
        side: "right",
      },
      {
        target: "culto-mapa",
        title: "El culto de un vistazo",
        description: "Una miniatura por elemento: su primera pantalla, en el color de su tipo, con su ícono y cuántas pantallas tiene. Toca una para elegirlo; si no caben, la tira se desliza de lado.",
        side: "bottom",
      },
      {
        target: "culto-pantallas",
        title: "Sus pantallas",
        description: "El texto se reparte solo en pantallas que caben. Aquí las ves como se proyectarán y, al lado, cambias el fondo, la letra, las notas para quien dirige y lo demás del elemento.",
        side: "left",
      },
      {
        target: "culto-mensajes",
        title: "Mensajes sobre la pantalla",
        description: "Avisos que aparecen encima de lo proyectado: una cuenta regresiva, «silencien los teléfonos», un aviso para alguien… Se lanzan en vivo o se cuelgan de un elemento, y también se ven en los teléfonos que siguen el culto.",
        side: "bottom",
      },
      {
        target: "culto-compartir",
        title: "Para la congregación",
        description: "Un enlace y un código QR para que cada uno siga el culto en su teléfono: el programa, las lecturas y lo que se está proyectando. Envíalo por WhatsApp, cópialo, o copia o descarga el QR como imagen.",
        side: "bottom",
      },
      {
        target: "culto-iniciar",
        title: "Iniciar culto",
        description: "Abre la consola en vivo, desde donde proyectas y pasas las pantallas: en la computadora, con la ventana del proyector; en la app de Android, en el televisor conectado al teléfono.",
        side: "bottom",
      },
      {
        target: "culto-menu",
        title: "Más opciones",
        description: "El tema de la iglesia, duplicar el culto y descargarlo como archivo para pasarlo a otro dispositivo: prepáralo en la computadora y dirígelo desde el teléfono.",
        side: "left",
      },
    ],
  },
  vivo: {
    id: "vivo",
    title: "Cómo dirigir en vivo",
    summary: "El proyector o el televisor, pasar pantallas, negro y logo, insertar, mensajes y la congregación.",
    icon: "i-tabler-broadcast",
    steps: [
      {
        target: "vivo-proyector",
        title: "Abre el proyector",
        description: "En la app de Android, «Al televisor» lleva la proyección al televisor conectado al teléfono (Smart View o un cable HDMI) y el teléfono sigue siendo la consola; para quitarla, toca «En el televisor». El punto se pone verde cuando proyecta. «Presentar aquí» proyecta en esta misma pantalla.",
        side: "bottom",
        variants: [
          {
            media: DESKTOP_UP,
            description: "Abre la ventana del proyector y llévala a la pantalla de la iglesia. El punto se pone verde cuando proyecta. Con «Presentar aquí» (F) se proyecta en esta misma pantalla.",
          },
        ],
      },
      {
        target: "vivo-al-aire",
        title: "Al aire",
        description: "Lo que se ve ahora en el proyector. Con «Aa» agrandas o achicas el texto de este elemento.",
        side: "right",
      },
      {
        target: "vivo-pantallas",
        title: "Las pantallas del elemento",
        description: "La que está al aire va en rojo y la siguiente, punteada. Toca una para proyectarla.",
        side: "top",
      },
      {
        target: "vivo-siguiente",
        title: "Siguiente",
        description: "Pasa a la pantalla siguiente y te muestra cuál es. «Anterior», a su izquierda, vuelve.",
        side: "top",
        variants: [
          {
            media: KEYBOARD,
            description: "Pasa a la pantalla siguiente y te muestra cuál es. También con → o la barra espaciadora; ← vuelve.",
          },
        ],
      },
      {
        target: "vivo-congregacion",
        title: "Lo que ve la congregación",
        description: "El contenido, la pantalla en negro o el logo de la iglesia, sin perder dónde ibas.",
        side: "top",
        variants: [
          {
            media: KEYBOARD,
            description: "El contenido, la pantalla en negro (B) o el logo de la iglesia (L), sin perder dónde ibas.",
          },
        ],
      },
      {
        target: "vivo-orden",
        title: "El orden del culto",
        description: "Toca un elemento para ir a él. Lo que todavía no está listo se marca, y se puede corregir sin salir.",
        side: "left",
      },
      {
        target: "vivo-mensajes",
        title: "Mensajes",
        description: "Arriba de lo que está al aire: muestra un aviso sobre la pantalla en el momento, o prepara uno nuevo. Llega también a los teléfonos que siguen el culto y al mando.",
        side: "bottom",
      },
      {
        target: "vivo-escuchar",
        title: "Las citas, mientras se dicen",
        description: "Con «Escuchar» (E), Acapela reconoce la cita que se anuncia, o el pasaje que se lee, y la deja lista: «Mostrar» (V) la pone en la pantalla. Mientras se lee, sus pantallas avanzan solas. El sonido no sale de esta computadora.",
        side: "bottom",
      },
      {
        target: "vivo-insertar",
        title: "¿Algo que no estaba?",
        description: "Inserta un himno, una lectura o una pantalla en pleno culto: escribe el número o la cita, o ábrelo con todas las herramientas del editor para ajustarlo antes. Queda marcado como «Agregado» y lo que sigue se acomoda solo.",
        side: "bottom",
        variants: [
          {
            media: KEYBOARD,
            description: "Inserta un himno, una lectura o una pantalla en pleno culto (I): escribe el número o la cita y Enter, o ábrelo con todas las herramientas del editor para ajustarlo antes. Queda marcado como «Agregado» y lo que sigue se acomoda solo.",
          },
        ],
      },
      {
        target: "vivo-qr",
        title: "El QR en la pantalla",
        description: "Muestra el código QR sobre lo proyectado: la congregación lo escanea y sigue el culto en su teléfono. Al lado ves cuántos teléfonos lo siguen.",
        side: "bottom",
        variants: [
          {
            media: KEYBOARD,
            description: "Muestra el código QR sobre lo proyectado (Q): la congregación lo escanea y sigue el culto en su teléfono. Al lado ves cuántos teléfonos lo siguen.",
          },
        ],
      },
      {
        target: "vivo-tv",
        title: "En un televisor inteligente",
        description: "Sin cables ni la app: en el navegador del televisor, acapela.app/tv y el código de la sala. El televisor hace de proyector y este dispositivo sigue siendo la consola.",
        side: "bottom",
      },
      {
        target: "vivo-compartir",
        title: "El enlace, sin escanear",
        description: "En pleno culto: envía el enlace por WhatsApp, cópialo, o copia el QR como imagen, para quien no puede escanearlo.",
        side: "bottom",
      },
      {
        target: "vivo-mando",
        title: "El teléfono como mando",
        description: "Empareja el teléfono de quien dirige: pasa las pantallas, pone negro o el logo y lee sus notas desde el púlpito.",
        side: "bottom",
      },
      {
        target: "vivo-atajos",
        title: "Atajos de teclado",
        description: "Todos los atajos de la consola. Con la Guía en Ajustes repites este recorrido.",
        side: "bottom",
      },
    ],
  },
  programa: {
    id: "programa",
    title: "Cómo seguir el culto en el teléfono",
    summary: "El programa que comparte la iglesia: el orden, las lecturas y lo que se proyecta.",
    icon: "i-tabler-device-mobile",
    steps: [
      {
        target: "programa-ahora",
        title: "Sigue la pantalla",
        description: "Mientras el culto está en vivo, lo que se proyecta se marca como «Ahora» y la página lo acompaña; los avisos de la pantalla también aparecen aquí. Si te mueves por tu cuenta, un botón te devuelve.",
        side: "bottom",
      },
      {
        target: "programa-compartir",
        title: "Pásalo a otro hermano",
        description: "Envía este mismo programa por WhatsApp o cópialo: lo abre en su teléfono sin escanear el código, y sigue el culto igual que tú.",
        side: "bottom",
      },
      {
        target: "programa-vista",
        title: "Texto o pantallas",
        description: "Lee el culto como texto, con la letra de los himnos y las lecturas, o míralo como se proyecta.",
        side: "bottom",
      },
      {
        target: "programa-mapa",
        title: "El orden del culto",
        description: "Toca un elemento para ir a él. La fila acompaña a la página: marca lo que estás leyendo.",
        side: "bottom",
      },
      {
        target: "programa-presentar",
        title: "A pantalla completa",
        description: "Mira las pantallas grandes, como en el templo. Desliza o toca los costados para pasarlas; en vivo, siguen solas a la pantalla.",
        side: "bottom",
      },
    ],
  },
  mando: {
    id: "mando",
    title: "Cómo usar el mando",
    summary: "Pasar las pantallas y leer las notas desde el teléfono de quien dirige.",
    icon: "i-tabler-device-mobile-cog",
    steps: [
      {
        target: "mando-al-aire",
        title: "Lo que se ve ahora",
        description: "Lo que está en el proyector, con el aviso que tenga encima, y debajo, lo que viene.",
        side: "bottom",
      },
      {
        target: "mando-notas",
        title: "Tus notas",
        description: "Las notas para quien dirige del elemento al aire. Solo las ve este teléfono.",
        side: "top",
      },
      {
        target: "mando-acciones",
        title: "Negro, logo y QR",
        description: "Pon la pantalla en negro, el logo de la iglesia o el código QR para la congregación. «Ir a…» salta a cualquier elemento.",
        side: "top",
      },
      {
        target: "mando-pasar",
        title: "Anterior y siguiente",
        description: "Pasa las pantallas. La pantalla de este teléfono no se apaga mientras lo usas.",
        side: "top",
      },
    ],
  },
};
