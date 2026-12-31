// The guide to writing slides in Markdown (/guia/markdown, and the editor's
// «Cómo se escribe»): what each mark does, for someone who has never written
// Markdown. Each example is drawn by the same code that projects it, with
// this church's look. Texts: `code` between backticks.

export type GuideExample = {
  /** What it shows, over the example. */
  title?: string;
  /** What is written (shown, and copied). */
  code: string;
  /** What is drawn instead, when the written one needs a picture of this device. */
  preview?: string;
  /** Under the example. */
  note?: string;
};

export type GuideSection = {
  id: string;
  icon: string;
  title: string;
  /** Paragraphs before the examples. */
  intro: string[];
  examples: GuideExample[];
  /** A tip in its own box, after the examples. */
  tip?: string;
  /** Acapela's gallery, with each picture's name to copy. */
  gallery?: boolean;
};

export function guideSections(): GuideSection[] {
  return [
    {
      id: "separar",
      icon: "i-tabler-separator-horizontal",
      title: "Una diapositiva tras otra",
      intro: [
        "Todo el sermón es un solo texto. Para empezar otra diapositiva, escribe tres guiones `---` solos en una línea.",
        "La primera diapositiva sale como portada: un título grande y, si quieres, una línea debajo.",
      ],
      examples: [
        {
          code: `# La gracia de Dios

Efesios 2:8-9

---

## Lo que no podemos hacer

Nadie se salva por sus propias obras.`,
        },
      ],
      tip: "Si una diapositiva tiene mucho texto, no hace falta cortarla: Acapela la reparte sola en varias pantallas.",
    },
    {
      id: "texto",
      icon: "i-tabler-typography",
      title: "Títulos, texto y énfasis",
      intro: [
        "Un `#` y un espacio al principio de la línea hacen un título; `##` también. Con `###` escribes un subtítulo más pequeño dentro de la diapositiva.",
        "Las líneas sin nada delante son texto normal. Deja una línea en blanco entre dos párrafos.",
        "Para resaltar una palabra, rodéala con dos asteriscos: `**así**` sale en **negrita**. Con uno solo, `*así*`, sale en *cursiva*.",
      ],
      examples: [
        {
          code: `## El amor de Dios

Dios no espera a que seamos **buenos** para amarnos.

### Su amor es *anterior*

Nos amó primero, cuando aún éramos pecadores.`,
        },
      ],
    },
    {
      id: "listas",
      icon: "i-tabler-list",
      title: "Listas",
      intro: [
        "Empieza cada línea con un guion y un espacio, `- `, y tendrás una lista de puntos. Para numerarla, empieza con `1.`, `2.`, `3.`…",
      ],
      examples: [
        {
          title: "Con puntos",
          code: `## Frutos del Espíritu

- Amor
- Gozo
- Paz
- Paciencia`,
        },
        {
          title: "Numerada",
          code: `## Tres pasos

1. Reconocer
2. Confesar
3. Confiar`,
        },
      ],
    },
    {
      id: "resaltar",
      icon: "i-tabler-highlight",
      title: "Resaltar y dar color a una palabra",
      intro: [
        "Para que una palabra salte a la vista, rodéala con dos signos igual: `==así==` se pinta con un trazo de marcador, del color de acento del tema.",
        "Para cambiarle el color, escríbela entre corchetes y, pegado, el color entre llaves con un punto: `[gracia]{.dorado}`. Hay cinco: `.dorado`, `.celeste`, `.acento`, `.suave` y `.claro`.",
      ],
      examples: [
        {
          code: `## Salvos por gracia

Porque por ==gracia== sois salvos,
por medio de la [fe]{.dorado}.`,
        },
      ],
      tip: "Si el punto con el marcador aparece con un clic, el trazo se dibuja de izquierda a derecha al aparecer.",
    },
    {
      id: "citas",
      icon: "i-tabler-quote",
      title: "Citas y versículos",
      intro: [
        "Un `>` al principio de la línea hace una cita. En la última línea, después de una raya `—`, va su referencia.",
        "Una diapositiva que solo tiene una cita se proyecta con el diseño de cita: grande y centrada, con la referencia debajo.",
      ],
      examples: [
        {
          code: `> Lámpara es a mis pies tu palabra,
> y lumbrera a mi camino.
> — Salmos 119:105`,
        },
      ],
      tip: "Si no tienes la raya a mano, también sirven dos guiones: `-- Salmos 119:105`.",
    },
    {
      id: "clics",
      icon: "i-tabler-hand-click",
      title: "Que los puntos aparezcan de uno en uno",
      intro: [
        "Rodea la lista con `<v-clicks>` y `</v-clicks>`, cada uno en su propia línea y con una línea en blanco antes y después. Cada vez que pasas, aparece un punto más.",
        "Lo que todavía no ha aparecido ya ocupa su lugar en la pantalla, así nada salta ni se mueve.",
        "Para que aparezca de una vez un bloque entero (un párrafo, una cita), usa `<v-click>` y `</v-click>`.",
      ],
      examples: [
        {
          code: `## La armadura de Dios

<v-clicks>

- El cinturón de la verdad
- La coraza de justicia
- El escudo de la fe

</v-clicks>`,
          note: "Cada clic es una pantalla más.",
        },
        {
          title: "Cómo aparece cada punto",
          code: `---
animate: clarify
---

## La armadura de Dios

<v-clicks>

- El cinturón de la verdad
- La coraza de justicia

</v-clicks>`,
          note: "Solo se mueve el punto que llega; lo demás queda quieto.",
        },
      ],
      tip: "Con `animate:` arriba de la diapositiva eliges cómo aparece cada punto: `rise` (sube, el de siempre), `fade` (aparece), `clarify` (se aclara), `wipe` (barrido), `pop` (resalta) o `none`. Para toda la presentación, escribe `deck-animate:` en la primera diapositiva.",
    },
    {
      id: "notas",
      icon: "i-tabler-notes",
      title: "Notas para quien predica",
      intro: [
        "Escribe al final de una diapositiva, entre `<!--` y `-->`, lo que quieres recordar. No se proyecta: solo lo ves tú, en la consola en vivo y en el teléfono que usas como mando.",
      ],
      examples: [
        {
          code: `## Primer punto

La fe viene por el oír.

<!-- Contar la historia del abuelo antes de pasar. -->`,
          note: "La nota no sale en la pantalla.",
        },
      ],
    },
    {
      id: "imagenes",
      icon: "i-tabler-photo",
      title: "Imágenes",
      intro: [
        "Una diapositiva puede llevar una imagen de dos lugares: **de la galería de Acapela**, que ya viene con la app, o **una foto tuya**, de tu computadora o tu teléfono.",
        "Hay dos botones que hacen todo por ti. «Imagen», en «Añadir a esta diapositiva», la pone al final de la diapositiva elegida. Los diseños «Solo imagen», «Imagen a la izquierda» e «Imagen a la derecha», debajo de la vista, traen una para empezar: tócala y elige «Cambiar imagen». Los dos abren lo mismo: la **Galería**, **Tus imágenes** y un botón para subir una foto.",
        "Cada imagen tiene un nombre, y con ese nombre la puedes escribir tú mismo: después de `image:`, arriba de la diapositiva, o entre los paréntesis de `![]()`, dentro del texto.",
        "Las de la galería se llaman como aparecen más abajo, por ejemplo `lampara` o `copa-y-pan`. Cuando subes una foto tuya, Acapela le da un nombre sacado del nombre del archivo: de «Sembrador.jpg» sale `media:sembrador`. Si ya tienes otra con ese nombre, la nueva se llama `media:sembrador-2`. Por eso conviene que el archivo tenga un nombre que diga lo que muestra.",
        "La foto queda guardada en «Tus imágenes», con su nombre y un botón para copiarlo, así la usas en otra diapositiva, o en el culto de la semana que viene, sin volver a subirla.",
      ],
      examples: [
        {
          title: "Imagen de la galería a la izquierda, texto al lado",
          code: `---
layout: image-left
image: semilla
---

## El sembrador

- Junto al camino
- Entre piedras
- En buena tierra`,
        },
        {
          title: "Solo la imagen, grande",
          code: `---
layout: image
image: lampara
---

## Lámpara es a mis pies tu palabra`,
        },
        {
          title: "Una imagen dentro del texto",
          code: `## La Santa Cena

![](copa-y-pan)

Haced esto en memoria de mí.`,
          note: "`![](nombre)` pone la imagen justo donde está escrito. Con una foto tuya es igual, con su nombre: `![](media:sembrador)`.",
        },
      ],
      tip: "Las imágenes de la galería llegan a todas partes: al proyector, al televisor con acapela.app/tv y a los teléfonos de la congregación. Tus fotos se guardan en este dispositivo y solo se ven en su proyector. Si pasas el culto a otro dispositivo como archivo, tus fotos viajan dentro de él, con el mismo nombre.",
      gallery: true,
    },
    {
      id: "columnas",
      icon: "i-tabler-columns-2",
      title: "Dos columnas",
      intro: [
        "Elige «Dos columnas» entre los diseños, debajo de la vista (o escribe `layout: two-cols` arriba, como en el ejemplo). Después, una línea con `::right::` sola empieza la columna de la derecha.",
        "Un título al principio queda arriba, sobre las dos columnas.",
      ],
      examples: [
        {
          code: `---
layout: two-cols
---

## Ley y gracia

- Exige
- Señala el pecado

::right::

- Regala
- Perdona el pecado`,
        },
      ],
    },
    {
      id: "partes",
      icon: "i-tabler-cards",
      title: "Pasos, tarjetas, fechas y cifras",
      intro: [
        "Una lista también se puede dibujar como pasos, tarjetas, línea de tiempo, cifras, lista de verificación o acróstico. Se escribe igual que siempre y cambia el diseño: `layout: cards`, por ejemplo.",
        "En cada punto, lo que va antes de los dos puntos es su título, y lo que va después, su texto: `- Fe: creer sin ver`. Deja un espacio después de los dos puntos.",
        "Acapela los acomoda según cuántos sean: tres tarjetas van en una fila, cuatro en dos; una línea de tiempo va de lado hasta cinco momentos y hacia abajo desde seis.",
      ],
      examples: [
        {
          title: "Tarjetas",
          code: `---
layout: cards
---

## Lo que permanece

- Fe: confiar en lo que Dios dijo
- Esperanza: aguardar lo que prometió
- Amor: vivir como él nos amó`,
        },
        {
          title: "Pasos",
          code: `---
layout: steps
---

## Cómo orar

1. Adorar: quién es Dios
2. Confesar: lo que hice mal
3. Pedir: por otros y por mí`,
        },
        {
          title: "Línea de tiempo",
          code: `---
layout: timeline
---

## La vida de Pablo

- Tarso: nace y estudia
- Damasco: se encuentra con Jesús
- Antioquía: sale a predicar
- Roma: anuncia el evangelio preso`,
        },
        {
          title: "Cifras",
          code: `---
layout: stats
---

## Este año

- 120: personas en el culto
- 18: bautismos
- 7: grupos en casas`,
        },
        {
          title: "Lista de verificación",
          code: `---
layout: checklist
---

## Esta semana

- Leer Efesios 2
- Orar por un vecino
- Invitar a alguien`,
        },
        {
          title: "Acróstico",
          code: `---
layout: acrostic
---

## Una guía para orar

- Adoración: quién es Dios
- Confesión: lo que necesito dejar
- Gratitud: lo que él hizo
- Petición: por otros y por mí`,
        },
        {
          title: "Dos lados, frente a frente",
          code: `---
layout: compare
---

## Lo que Cristo cambió

### Antes

- Lejos de Dios
- Sin esperanza

::right::

### Ahora

- Hijos suyos
- Con una herencia`,
          note: "Como las dos columnas, con `::right::`. El segundo lado lleva el borde del color de acento.",
        },
        {
          title: "Una imagen, y pasos a su lado",
          code: `---
layout: image-left
image: lampara
parts: steps
---

## Leer la Biblia cada día

1. Elige: un momento fijo
2. Lee: un pasaje corto
3. Responde: ora con lo que leíste`,
          note: "`parts:` dibuja así la lista que va al lado de una imagen o en una columna: `steps`, `cards`, `timeline`, `stats`, `checklist` o `acrostic`.",
        },
      ],
      tip: "No hace falta escribirlos: en «Más», «Nueva diapositiva» trae cada uno listo para rellenar, y al elegir un punto en la vista aparecen sus dos campos.",
    },
    {
      id: "tablas",
      icon: "i-tabler-table",
      title: "Tablas",
      intro: [
        "Separa las columnas con `|`. La primera línea lleva los títulos, y la segunda, tres guiones por cada columna.",
      ],
      examples: [
        {
          code: `## Este mes

| Fecha | Actividad | Hora |
| --- | --- | --- |
| Sáb 4 | Reunión de jóvenes | 18:00 |
| Dom 12 | Santa Cena | 10:00 |`,
        },
      ],
      tip: "Tres columnas y cinco o seis filas se leen bien desde el fondo; con más, mejor otra diapositiva.",
    },
    {
      id: "diagramas",
      icon: "i-tabler-hierarchy-2",
      title: "Diagramas",
      intro: [
        "Un esquema con flechas, una línea de tiempo o un mapa de ideas se escriben como texto, entre una línea con ` ```mermaid ` y otra con ` ``` `. Acapela los dibuja con los colores de tu pantalla.",
        "Dentro de un esquema, cada caja lleva su texto entre corchetes y `-->` es una flecha. `LR` lo dibuja de izquierda a derecha; `TD`, de arriba abajo.",
      ],
      examples: [
        {
          title: "Esquema con flechas",
          code: `## El camino de la salvación

\`\`\`mermaid
flowchart LR
  A[Pecado] --> B[Cruz] --> C[Vida]
\`\`\``,
        },
        {
          title: "Línea de tiempo",
          code: `\`\`\`mermaid
timeline
  title Los viajes de Pablo
  Primer viaje : Chipre : Galacia
  Segundo viaje : Filipos : Corinto
  Tercer viaje : Éfeso
\`\`\``,
        },
        {
          title: "Mapa de ideas",
          code: `\`\`\`mermaid
mindmap
  root((Oración))
    Alabanza
    Confesión
    Gratitud
    Petición
\`\`\``,
        },
      ],
    },
    {
      id: "ajustes",
      icon: "i-tabler-adjustments-horizontal",
      title: "El diseño y el fondo de cada diapositiva",
      intro: [
        "Los diseños están debajo de la vista (en el teléfono, en «Diseño»), dibujados con lo que dice la diapositiva. En la pestaña «Diapositiva» (en el teléfono, «Estilo») están sus elementos, su alineación, su fondo o que no se proyecte; en «Presentación», lo que vale para todas. Lo que eliges allí, Acapela lo escribe arriba de la diapositiva, entre dos líneas `---`, y la vista lo muestra enseguida. Puedes cambiarlo en el panel o en el texto: es lo mismo.",
      ],
      examples: [
        {
          code: `---
layout: center
eyebrow: Primer punto
background: lampara
---

# Él es fiel`,
          note: "`eyebrow` es una línea pequeña sobre el título. Como fondo sirve cualquier nombre de la galería (están en «Imágenes»).",
        },
        {
          title: "Un dato que se destaca",
          code: `---
layout: fact
---

# 3.000

personas se bautizaron en Pentecostés`,
          note: "El número, muy grande y en el color de acento; la línea de abajo lo explica.",
        },
        {
          title: "La agenda de la semana",
          code: `---
layout: agenda
---

## Esta semana

- 19:00 Estudio bíblico
- 20:00 Ensayo del coro
- 10:00 Culto dominical`,
          note: "La hora que empieza cada punto queda en su propia columna.",
        },
      ],
      tip: "`layout: section` hace un separador entre las partes del sermón, y `layout: statement` una sola frase grande. Son los mismos nombres que en Slidev.",
    },
  ];
}

/** Every key a slide can have, for the table of «El diseño y el fondo». */
export const GUIDE_KEYS: { key: string; values: string; what: string }[] = [
  { key: "layout", values: "cover · center · quote · image · image-left · image-right · two-cols · section · fact · statement · agenda · cards · steps · timeline · stats · checklist · acrostic · compare", what: "El diseño: portada, centrada, cita, imagen sola, imagen al lado del texto, dos columnas, un separador de sección, un dato grande, una frase sola, una agenda con las horas en columna, tarjetas, pasos, línea de tiempo, cifras, lista de verificación, acróstico o dos lados frente a frente." },
  { key: "parts", values: "steps · cards · timeline · stats · checklist · acrostic", what: "Con una imagen al lado o en dos columnas: cómo se dibuja la lista." },
  { key: "animate", values: "rise · fade · clarify · wipe · pop · none", what: "Cómo aparece lo que llega con un clic: sube, aparece, se aclara, barrido, resalta o sin animación. Para todas: deck-animate en la primera." },
  { key: "image", values: "un nombre de la galería (lampara) o de tus imágenes (media:sembrador)", what: "La imagen de los diseños de imagen." },
  { key: "align", values: "start · center · end", what: "El texto a la izquierda, al centro o a la derecha." },
  { key: "heading", values: "top · middle", what: "El título arriba a la izquierda, o junto al texto, los dos en el medio." },
  { key: "style-title", values: "fuente · color · tamaño (literata gold xl)", what: "Las letras del título de esta diapositiva; también style-eyebrow, style-body y style-reference. Fuentes: inter, literata, atkinson, merriweather, figtree, open-sans, roboto, roboto-serif; colores: light, accent, gold, soft, sky o #rrggbb; tamaños: s, m, l, xl." },
  { key: "deck-style-title", values: "lo mismo", what: "En el encabezado de la primera diapositiva: las letras del título en todas (deck-style-eyebrow, deck-style-body, deck-style-reference). Una diapositiva con style-title manda sobre esto." },
  { key: "deck-plates", values: "none", what: "En la primera diapositiva: el mismo fondo en todas. Sin escribirlo, el de la galería queda para la portada y el cierre, y cada diapositiva lleva una lámina del mismo color, con su banda para el título y su marco o recuadro." },
  { key: "background", values: "un color (#1b1a22) o un nombre de la galería", what: "Su propio fondo, en vez del de la iglesia." },
  { key: "eyebrow", values: "un texto corto", what: "Una línea pequeña sobre el título." },
  { key: "hide", values: "true", what: "Se queda en el texto, pero no se proyecta." },
];

/** The quick sheet, at the end: each mark and what it does. */
export const GUIDE_SHEET: [code: string, what: string][] = [
  ["---", "Diapositiva nueva (sola en su línea)"],
  ["# Título", "Título grande; en la primera, la portada"],
  ["### Subtítulo", "Un subtítulo dentro de la diapositiva"],
  ["**negrita**   *cursiva*", "Resaltar una palabra"],
  ["- punto", "Lista; 1. para numerarla"],
  ["> cita\n> — Juan 3:16", "Cita con su referencia"],
  ["<v-clicks> … </v-clicks>", "Los puntos aparecen de uno en uno"],
  ["<v-click> … </v-click>", "Un bloque aparece con un clic"],
  ["<!-- nota -->", "Nota que solo ves tú"],
  ["image: lampara", "Una imagen de la galería (arriba, entre ---)"],
  ["![](copa-y-pan)", "Una imagen de la galería dentro del texto"],
  ["![](media:sembrador)", "Una foto tuya, por su nombre (en «Tus imágenes»)"],
  ["::right::", "Empieza la columna de la derecha"],
  ["- Título: texto", "En tarjetas, pasos, fechas y cifras: el título y su texto"],
  ["| a | b |", "Una tabla (la segunda línea: | --- | --- |)"],
  ["[[texto]]", "Un texto de ejemplo de una plantilla, por cambiar"],
  ["```mermaid … ```", "Un diagrama"],
];
