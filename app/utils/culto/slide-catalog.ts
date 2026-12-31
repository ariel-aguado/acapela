import type { SlideLook, SlideModel, SlideTemplate } from "~/utils/culto/slide-templates";

import { common, m } from "~/utils/culto/slide-models";

// The templates of slides (see slide-templates.ts for what one is). Each
// comes with the few slides its presentation always has, and with others
// left out until they are ticked (`more`): the same series for a short talk
// and for a long one. A new presentation starts short; the rest is there.
//
// Verses already written are Reina-Valera 1960, word for word.

function look(id: string, label: string, background: string, head: Record<string, string>, light = false): SlideLook {
  return {
    id,
    label,
    background,
    head,
    ...(light
      ? { light }
      : {}),
  };
}

/** Offered, but not in a new presentation unless it is ticked. */
function more(model: SlideModel): SlideModel {
  return { ...model, optional: true };
}

/** A verse with its reference, already written. */
function verse(id: string, label: string, text: string, reference: string): SlideModel {
  return m(id, label, "i-tabler-quote", `> ${text}\n> — ${reference}`);
}

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  // ---------------------------------------------------------- preaching
  {
    id: "predicacion",
    label: "Predicación",
    kind: "sermon",
    icon: "i-tabler-microphone",
    description: "Portada con el pasaje, una sección para cada punto con sus ideas, el versículo clave, una pregunta y el cierre. Con bosquejo, contexto, ilustración y aplicación para añadir.",
    looks: [
      look("biblia", "Biblia abierta", "biblia", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("lampara", "Lámpara", "lampara", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("pagina", "Página clara", "pagina-abierta", { "deck-style-title": "merriweather", "deck-animate": "fade" }, true),
      look("cruz", "La cruz", "cruz", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "clarify" }),
    ],
    models: [
      m("p-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: {pasaje}
---

# {título}

{predicador}`),
      m("p-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      more(m("p-contexto", "Contexto", "i-tabler-map-2", `---
layout: cards
eyebrow: El contexto
---

## {pasaje}

- Quién habla: [[quién escribe o habla]]
- A quién: [[quiénes escuchan]]
- Qué pasaba: [[la situación]]
- Qué viene antes: [[lo que acaba de ocurrir]]`)),
      more(m("p-bosquejo", "Bosquejo", "i-tabler-list-numbers", `---
layout: steps
eyebrow: Lo que veremos hoy
---

## {título}

1. [[Primer punto]]
2. [[Segundo punto]]
3. [[Tercer punto]]`)),
      m("p-punto", "Punto", "i-tabler-separator", `---
layout: section
eyebrow: Punto {n}
---

# {punto}`, "point"),
      m("p-ideas", "Ideas del punto", "i-tabler-list-details", `## {punto}

<v-clicks>

- [[Lo primero que se explica]]
- [[Lo segundo, con su ejemplo]]
- [[Cómo se vive hoy]]

</v-clicks>`, "point"),
      more(m("p-texto", "Texto del punto", "i-tabler-book-2", `---
layout: two-cols
---

## {punto}

> [[El versículo de este punto.]]

::right::

<v-clicks>

- [[Lo que dice]]
- [[Lo que significa]]
- [[Lo que pide de mí]]

</v-clicks>`, "point")),
      more(m("p-ilustracion", "Ilustración", "i-tabler-photo", `---
layout: image-right
image: camino
eyebrow: Una historia
---

## [[Cómo se llama la ilustración]]

[[Lo que la congregación debe recordar de ella.]]`)),
      more(common("antes-ahora", md => md.replace("layout: compare", "layout: compare\neyebrow: La diferencia"))),
      m("p-clave", "Versículo clave", "i-tabler-quote", `---
layout: statement
---

# [[El versículo que resume todo]]

[[Libro 0:0]]`),
      more(m("p-aplicacion", "Aplicación", "i-tabler-target", `---
layout: cards
eyebrow: Para vivirlo
---

## [[¿Qué hago con esto?]]

- Conmigo: [[Un paso personal]]
- En casa: [[Algo para la familia]]
- Con otros: [[A quién servir o hablarle]]`)),
      common("pregunta"),
      more(m("p-llamado", "Llamado", "i-tabler-hand-stop", `---
layout: center
eyebrow: Hoy es el día
---

# [[La invitación, en una frase]]

[[Cómo responder: pasar adelante, orar en su lugar…]]`)),
      more(common("versiculo-pasos")),
      more(common("problema-respuesta")),
      m("p-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[Una frase para llevar a casa]]

{pasaje}`),
    ],
  },
  {
    id: "expositiva",
    label: "Pasaje por partes",
    kind: "sermon",
    icon: "i-tabler-book",
    description: "Predicación expositiva: el pasaje completo, su estructura, cada parte con su texto y lo que enseña, la verdad central y la aplicación.",
    looks: [
      look("libro", "El libro abierto", "libro-abierto", { "deck-style-title": "merriweather", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
      look("rayos", "Rayos claros", "rayos-claros", { "deck-style-title": "merriweather", "deck-animate": "fade" }, true),
      look("hilos", "Hilos de luz", "hilos-de-luz", { "deck-style-title": "literata", "deck-style-eyebrow": "accent", "deck-animate": "clarify" }),
    ],
    models: [
      m("x-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: {predicador}
---

# {título}

{pasaje}`),
      m("x-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      m("x-estructura", "Estructura del pasaje", "i-tabler-list-tree", `---
layout: timeline
eyebrow: {pasaje}
---

## Cómo se divide

- [[v. 1-3]]: [[Primera parte]]
- [[v. 4-7]]: [[Segunda parte]]
- [[v. 8-10]]: [[Tercera parte]]`),
      more(m("x-contexto", "Contexto", "i-tabler-map-2", `---
layout: cards
eyebrow: El contexto
---

## {pasaje}

- Quién escribe: [[autor]]
- A quién: [[destinatarios]]
- Cuándo: [[época]]
- Por qué: [[la situación]]`)),
      m("x-parte", "Parte del pasaje", "i-tabler-separator", `---
layout: section
eyebrow: "[[Versículos 1-3]]"
---

# {punto}`, "point"),
      m("x-texto", "Texto y enseñanza", "i-tabler-book-2", `---
layout: two-cols
---

## {punto}

> [[Los versículos de esta parte.]]

::right::

<v-clicks>

- [[Lo que dice]]
- [[Lo que enseña de Dios]]
- [[Lo que enseña de nosotros]]

</v-clicks>`, "point"),
      more(m("x-palabra", "Palabra clave", "i-tabler-vocabulary", `---
layout: two-cols
eyebrow: Una palabra del texto
---

## [[La palabra]]

### [[En griego o hebreo]]

[[Dónde aparece en el pasaje.]]

::right::

### Significa

- [[Primer sentido]]
- [[Lo que aporta aquí]]`)),
      more(common("pasajes")),
      m("x-verdad", "Verdad central", "i-tabler-bulb", `---
layout: statement
eyebrow: La verdad central
---

# [[Todo el pasaje, en una frase]]`),
      m("x-aplicacion", "Aplicación", "i-tabler-checklist", `---
layout: checklist
eyebrow: Para vivirlo
---

## [[Esta semana]]

<v-clicks>

- [[Algo que creer]]
- [[Algo que dejar]]
- [[Algo que hacer]]

</v-clicks>`),
      more(common("versiculo-tarjetas")),
      m("x-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[Una frase para llevar a casa]]

{pasaje}`),
    ],
  },
  {
    id: "serie",
    label: "Serie por semanas",
    kind: "sermon",
    icon: "i-tabler-stack-2",
    description: "El nombre de la serie y el número del mensaje, un repaso de la semana pasada, las partes de hoy y lo que viene. Con el recorrido completo de la serie.",
    looks: [
      look("amanecer", "Amanecer en los montes", "montes-al-amanecer", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("montes", "Montes", "montes", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("ondas", "Ondas claras", "ondas-claras", { "deck-style-title": "figtree", "deck-animate": "fade" }, true),
    ],
    models: [
      m("s-portada", "Portada de la serie", "i-tabler-layout-board", `---
layout: cover
eyebrow: "[[Nombre de la serie]] · Mensaje [[2]]"
---

# {título}

{pasaje}`),
      m("s-recorrido", "Recorrido de la serie", "i-tabler-route", `---
layout: timeline
eyebrow: La serie
---

## [[Nombre de la serie]]

- Semana 1: [[Título del mensaje]]
- Semana 2: ==[[El de hoy]]==
- Semana 3: [[Título del mensaje]]
- Semana 4: [[Título del mensaje]]`),
      m("s-repaso", "Repaso", "i-tabler-history", `---
eyebrow: La semana pasada
---

## [[Título del mensaje anterior]]

<v-clicks>

- [[Lo que aprendimos]]
- [[Lo que nos quedó para pensar]]

</v-clicks>`),
      more(m("s-lectura", "Lectura", "i-tabler-book", `{lectura}`)),
      m("s-punto", "Parte de hoy", "i-tabler-separator", `---
layout: section
eyebrow: "{n}"
---

# {punto}`, "point"),
      m("s-texto", "Explicación", "i-tabler-align-left", `## {punto}

[[Lo que dice el pasaje, explicado en pocas líneas.]]

> [[El versículo que lo sostiene.]]
> — {pasaje}`, "point"),
      more(m("s-ideas", "Ideas en tarjetas", "i-tabler-cards", `---
layout: cards
---

## {punto}

- [[Primera idea]]: [[Una línea que la explica.]]
- [[Segunda idea]]: [[Una línea que la explica.]]
- [[Tercera idea]]: [[Una línea que la explica.]]`, "point")),
      more(common("reto")),
      more(common("dialogo", md => md.replace("eyebrow: En grupos", "eyebrow: Para los grupos de la semana"))),
      more(common("versiculo-pasos")),
      m("s-viene", "Lo que viene", "i-tabler-arrow-right", `---
layout: center
eyebrow: La semana que viene
---

# [[Título del próximo mensaje]]`),
    ],
  },
  {
    id: "evangelio",
    label: "El evangelio",
    kind: "sermon",
    icon: "i-tabler-cross",
    description: "Mensaje evangelístico con sus versículos ya puestos: el amor de Dios, el pecado, la cruz, la respuesta y una invitación.",
    looks: [
      look("cruz", "La cruz en el monte", "cruz", { "deck-style-title": "figtree", "deck-style-eyebrow": "gold", "deck-animate": "clarify" }),
      look("tumba", "La tumba vacía", "tumba-vacia", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("clara", "La cruz, clara", "cruz-clara", { "deck-style-title": "figtree", "deck-animate": "fade" }, true),
    ],
    models: [
      m("g-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Buenas noticias
---

# {título}

{predicador}`),
      verse("g-amor", "Dios ama", "Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.", "Juan 3:16"),
      m("g-camino", "El camino de la salvación", "i-tabler-route", `---
layout: steps
---

## Cuatro verdades

<v-clicks>

1. Dios te ama: Juan 3:16
2. El pecado nos separa: Romanos 3:23
3. Cristo murió por ti: Romanos 5:8
4. Puedes recibirlo hoy: Romanos 10:9

</v-clicks>`),
      m("g-pecado", "La paga y el regalo", "i-tabler-scale", `---
layout: compare
eyebrow: Romanos 6:23
---

### La paga del pecado

Es muerte

::right::

### La dádiva de Dios

<v-click>

Es vida eterna en Cristo Jesús Señor nuestro

</v-click>`),
      verse("g-cruz", "Cristo murió por nosotros", "Mas Dios muestra su amor para con nosotros, en que siendo aún pecadores, Cristo murió por nosotros.", "Romanos 5:8"),
      more(m("g-testimonio", "Una vida cambiada", "i-tabler-message-heart", `---
layout: compare
eyebrow: Un testimonio
---

## [[Nombre]]

### Antes

- [[Cómo vivía]]
- [[Qué le faltaba]]

::right::

### Con Cristo

- [[Qué cambió]]
- [[Cómo vive hoy]]`)),
      more(verse("g-camino-verdad", "Yo soy el camino", "Yo soy el camino, y la verdad, y la vida; nadie viene al Padre, sino por mí.", "Juan 14:6")),
      m("g-respuesta", "Cómo responder", "i-tabler-heart", `---
layout: steps
---

## ¿Qué hago ahora?

<v-clicks>

1. Reconocer: [[que necesito a Dios]]
2. Creer: [[que Jesús murió y resucitó por mí]]
3. Confesar: [[que él es mi Señor]]

</v-clicks>`),
      m("g-invitacion", "Invitación", "i-tabler-door-enter", `---
layout: center
eyebrow: Hoy
---

# [[¿Quieres recibir a Jesús?]]

[[Cómo dar el paso: levantar la mano, pasar adelante…]]`),
      more(common("contacto")),
    ],
  },
  // ---------------------------------------------------------- study
  {
    id: "estudio",
    label: "Estudio bíblico",
    kind: "study",
    icon: "i-tabler-book-2",
    description: "Para estudiar en grupo: el pasaje, el contexto, preguntas para conversar en cada parte y la aplicación. Con pasajes relacionados, palabras y repaso.",
    looks: [
      look("pergamino", "Pergamino", "pergamino", { "deck-style-title": "merriweather", "deck-style-body": "literata", "deck-animate": "fade" }),
      look("rollo", "Rollo claro", "rollo", { "deck-style-title": "merriweather", "deck-animate": "fade" }, true),
      look("biblia", "Biblia abierta", "biblia", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
    ],
    models: [
      m("e-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Estudio bíblico
---

# {título}

{pasaje}`),
      m("e-contexto", "Contexto", "i-tabler-map-2", `---
layout: cards
---

## Contexto

- Quién escribe: [[autor]]
- A quién: [[destinatarios]]
- Cuándo: [[época]]
- Por qué: [[la situación]]`),
      m("e-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      m("e-parte", "Parte del pasaje", "i-tabler-separator", `---
layout: section
eyebrow: Parte {n}
---

# {punto}`, "point"),
      more(m("e-observar", "Observar, interpretar, aplicar", "i-tabler-search", `---
layout: cards
eyebrow: Estudiemos el texto
---

## {punto}

- Observo: [[Qué dice, quién, cuándo, dónde]]
- Interpreto: [[Qué quiso decir]]
- Aplico: [[Qué me pide hoy]]`, "point")),
      m("e-preguntas", "Preguntas para conversar", "i-tabler-messages", `---
eyebrow: Conversemos
---

## {punto}

<v-clicks>

1. [[¿Qué dice el texto?]]
2. [[¿Qué significa?]]
3. [[¿Qué cambia en mi vida?]]

</v-clicks>`, "point"),
      more(common("palabra")),
      more(common("pasajes")),
      more(common("versiones")),
      more(common("resumen")),
      more(common("versiculo-tarjetas")),
      more(common("tabla-conclusion")),
      m("e-aplicacion", "Aplicación", "i-tabler-heart-handshake", `---
layout: statement
---

# [[Esta semana voy a…]]`),
    ],
  },
  {
    id: "libro",
    label: "Un libro de la Biblia",
    titleHint: "Nombre del libro",
    kind: "study",
    icon: "i-tabler-books",
    description: "Panorama de un libro: su ficha, su tiempo, cómo se divide, sus temas, el versículo clave y cómo señala a Cristo.",
    looks: [
      look("rollo", "Rollo claro", "rollo", { "deck-style-title": "merriweather", "deck-animate": "fade" }, true),
      look("pergamino", "Pergamino", "pergamino", { "deck-style-title": "merriweather", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
    ],
    models: [
      m("l-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Panorama bíblico
---

# {título}

[[Una frase que resume el libro]]`),
      m("l-ficha", "Ficha del libro", "i-tabler-id-badge-2", `---
layout: cards
---

## Ficha

- Autor: [[quién lo escribió]]
- Fecha: [[cuándo]]
- Destinatarios: [[a quién]]
- Género: [[historia, carta, poesía…]]
- Tema: [[en pocas palabras]]
- Capítulos: [[cuántos]]`),
      m("l-tiempo", "Su tiempo", "i-tabler-timeline", `---
layout: timeline
eyebrow: Dónde estamos
---

## [[El momento de la historia]]

- [[Antes]]: [[Lo que había pasado]]
- [[Durante]]: [[Lo que cuenta el libro]]
- [[Después]]: [[Lo que vino luego]]`),
      m("l-division", "Cómo se divide", "i-tabler-table", `## Cómo se divide

| Capítulos | Parte | De qué trata |
| --- | --- | --- |
| [[1-3]] | [[Primera]] | [[En pocas palabras]] |
| [[4-8]] | [[Segunda]] | [[En pocas palabras]] |
| [[9-12]] | [[Tercera]] | [[En pocas palabras]] |`),
      m("l-temas", "Temas principales", "i-tabler-cards", `---
layout: cards
---

## Temas principales

- [[Un tema]]: [[Dónde aparece y qué enseña]]
- [[Otro tema]]: [[Dónde aparece y qué enseña]]
- [[Uno más]]: [[Dónde aparece y qué enseña]]`),
      more(m("l-personajes", "Personajes", "i-tabler-users", `---
layout: cards
---

## Personajes

- [[Nombre]]: [[Qué papel tiene]]
- [[Nombre]]: [[Qué papel tiene]]
- [[Nombre]]: [[Qué papel tiene]]
- [[Nombre]]: [[Qué papel tiene]]`)),
      m("l-clave", "Versículo clave", "i-tabler-quote", `> [[El versículo que resume el libro.]]
> — [[Libro 0:0]]`),
      m("l-cristo", "Cristo en el libro", "i-tabler-cross", `---
layout: statement
eyebrow: Cristo en este libro
---

# [[Cómo señala a Jesús]]`),
      more(common("imagen-tiempo")),
      more(m("l-plan", "Plan de lectura", "i-tabler-checklist", `---
layout: checklist
eyebrow: Para leerlo juntos
---

## Plan de lectura

- [[Semana 1: capítulos 1 a 3]]
- [[Semana 2: capítulos 4 a 6]]
- [[Semana 3: capítulos 7 a 9]]
- [[Semana 4: capítulos 10 a 12]]`)),
    ],
  },
  {
    id: "personaje",
    label: "Personaje bíblico",
    titleHint: "Nombre del personaje",
    kind: "study",
    icon: "i-tabler-user-star",
    description: "La vida de una persona de la Biblia: quién fue, su historia paso a paso, sus fuerzas y debilidades, el momento decisivo y lo que nos enseña.",
    looks: [
      look("cayado", "El cayado", "cayado", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("monte", "El monte, claro", "monte-claro", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
    ],
    models: [
      m("v-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Vidas de la Biblia
---

# {título}

{pasaje}`),
      m("v-ficha", "Quién fue", "i-tabler-id-badge-2", `---
layout: cards
---

## Quién fue

- Su nombre: [[qué significa]]
- Su familia: [[de quién era hijo, con quién se casó]]
- Su lugar: [[dónde vivió]]
- Su tarea: [[a qué se dedicaba]]`),
      m("v-vida", "Su vida", "i-tabler-timeline", `---
layout: timeline
---

## Su vida

- [[Los comienzos]]: [[Dónde y cómo]]
- [[El llamado]]: [[Cómo lo encontró Dios]]
- [[La prueba]]: [[Lo más difícil]]
- [[El fruto]]: [[Lo que dejó]]`),
      m("v-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      m("v-luces", "Fuerzas y debilidades", "i-tabler-scale", `---
layout: compare
---

## Una persona como nosotros

### Le costó

- [[Una debilidad]]
- [[Un error]]

::right::

### Dios usó

- [[Una virtud]]
- [[Un acierto]]`),
      more(m("v-momento", "Momento decisivo", "i-tabler-bolt", `---
layout: statement
eyebrow: El momento decisivo
---

# [[Lo que hizo o dijo, en una frase]]

{pasaje}`)),
      m("v-lecciones", "Lo que nos enseña", "i-tabler-school", `---
layout: steps
---

## Lo que nos enseña

<v-clicks>

1. [[Una lección]]: [[Dónde se ve en su vida]]
2. [[Otra lección]]: [[Dónde se ve en su vida]]
3. [[Una más]]: [[Dónde se ve en su vida]]

</v-clicks>`),
      more(common("imagen-tiempo")),
      common("pregunta"),
    ],
  },
  {
    id: "clase",
    label: "Clase o doctrina",
    titleHint: "Tema de la clase",
    kind: "study",
    icon: "i-tabler-school",
    description: "Para enseñar un tema: objetivos, definición, lo que dice la Biblia, ideas equivocadas, preguntas de repaso y tarea.",
    looks: [
      look("abedules", "Abedules", "abedules", { "deck-style-title": "figtree", "deck-animate": "rise" }, true),
      look("hilos", "Hilos de luz", "hilos-de-luz", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
    ],
    models: [
      m("k-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: "Clase [[1]]"
---

# {título}

[[Quién enseña]]`),
      m("k-objetivos", "Objetivos", "i-tabler-target", `---
layout: checklist
eyebrow: Al terminar
---

## Vas a poder

- [[Explicar el tema con tus palabras]]
- [[Encontrarlo en la Biblia]]
- [[Vivirlo esta semana]]`),
      m("k-definicion", "Definición", "i-tabler-vocabulary", `---
layout: statement
eyebrow: Qué es
---

# [[La definición, en una sola frase]]`),
      m("k-parte", "Parte de la clase", "i-tabler-separator", `---
layout: section
eyebrow: Parte {n}
---

# {punto}`, "point"),
      m("k-explica", "Explicación", "i-tabler-book-2", `---
layout: two-cols
---

## {punto}

[[Lo que se enseña, en dos o tres líneas.]]

::right::

> [[El versículo que lo sostiene.]]

**[[Libro 0:0]]**`, "point"),
      more(common("pasajes", md => md.replace("eyebrow: La Biblia lo repite", "eyebrow: Lo que dice la Biblia"))),
      m("k-mito", "Se dice… la Biblia dice", "i-tabler-arrows-diff", common("se-dice").markdown),
      more(common("mapa-ideas")),
      more(common("tabla")),
      m("k-repaso", "Pregunta de repaso", "i-tabler-zoom-question", common("opciones").markdown),
      more(common("imagen-tarjetas")),
      more(common("tabla-conclusion")),
      m("k-tarea", "Para la próxima clase", "i-tabler-notebook", `---
layout: checklist
eyebrow: En casa
---

## Para la próxima clase

- [[Leer este pasaje]]
- [[Responder estas preguntas]]
- [[Memorizar este versículo]]`),
    ],
  },
  // ---------------------------------------------------------- kids and youth
  {
    id: "ninos",
    label: "Escuela dominical",
    kind: "kids",
    icon: "i-tabler-balloon",
    description: "Para los niños: la historia en pocas escenas con imagen, el versículo para memorizar y una pregunta. Con repaso, manualidad y oración.",
    looks: [
      look("colinas", "Colinas", "colinas", { "deck-style-title": "atkinson xl", "deck-style-body": "atkinson l", "deck-animate": "pop" }, true),
      look("cielo", "Cielo", "cielo", { "deck-style-title": "figtree xl", "deck-style-body": "atkinson l", "deck-animate": "pop" }, true),
      look("acuarela", "Acuarela", "acuarela", { "deck-style-title": "figtree xl", "deck-style-body": "atkinson l", "deck-animate": "pop" }, true),
    ],
    models: [
      m("n-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: La historia de hoy
---

# {título}

{pasaje}`),
      more(m("n-reglas", "Antes de empezar", "i-tabler-ear", `---
layout: cards
style-body: atkinson
---

## Hoy vamos a

- Escuchar: [[con los oídos bien abiertos]]
- Participar: [[levantando la mano]]
- Cuidarnos: [[unos a otros]]`)),
      m("n-escena", "Escena de la historia", "i-tabler-photo", `---
layout: image-left
image: ovejas
---

## {punto}

[[Lo que pasó, en dos o tres frases cortas.]]`, "point"),
      more(m("n-orden", "¿Qué pasó primero?", "i-tabler-list-numbers", `---
layout: steps
style-body: atkinson
---

## ¿Qué pasó?

<v-clicks>

1. [[Lo primero]]
2. [[Lo que siguió]]
3. [[Cómo terminó]]

</v-clicks>`)),
      m("n-versiculo", "Versículo para memorizar", "i-tabler-brain", `---
layout: statement
eyebrow: Para memorizar
---

# [[El versículo, corto]]

[[Libro 0:0]]`),
      m("n-pregunta", "Pregunta", "i-tabler-help-hexagon", `---
layout: center
eyebrow: ¿Y tú?
---

# [[¿Una pregunta para que respondan?]]`),
      more(m("n-manualidad", "Manualidad", "i-tabler-scissors", `---
layout: checklist
eyebrow: Manos a la obra
style-body: atkinson
---

## [[Lo que vamos a hacer]]

- [[Papel de colores]]
- [[Tijeras y pegamento]]
- [[Mucha imaginación]]`)),
      more(common("imagen-pasos")),
      more(m("n-oracion", "Oremos juntos", "i-tabler-heart", `---
layout: center
eyebrow: Oremos juntos
---

# [[Gracias, Dios, porque…]]`)),
    ],
  },
  {
    id: "concurso",
    label: "Concurso bíblico",
    titleHint: "Gran concurso bíblico",
    kind: "kids",
    icon: "i-tabler-trophy",
    description: "Preguntas con opciones y la respuesta con un clic, verdadero o falso, quién lo dijo y el marcador de los equipos.",
    looks: [
      look("confeti", "Confeti", "confeti", { "deck-style-title": "figtree", "deck-style-eyebrow": "gold", "deck-animate": "pop" }),
      look("puntos", "Puntos claros", "puntos-claros", { "deck-style-title": "figtree", "deck-animate": "pop" }, true),
    ],
    models: [
      m("q-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: ¿Cuánto sabes?
---

# {título}

[[Equipo azul contra equipo verde]]`),
      m("q-reglas", "Reglas", "i-tabler-list-numbers", `---
layout: steps
---

## Cómo se juega

1. Escucha: [[la pregunta completa]]
2. Conversa: [[tu equipo tiene 30 segundos]]
3. Responde: [[solo el capitán del equipo]]`),
      m("q-opciones", "Pregunta con opciones", "i-tabler-zoom-question", `---
layout: cards
eyebrow: Pregunta {n}
---

## [[¿Cuál es la respuesta?]]

- A: [[Primera opción]]
- B: [[Segunda opción]]
- C: [[Tercera opción]]
- D: [[Cuarta opción]]

<v-click>

Respuesta: **[[B, y dónde está en la Biblia]]**

</v-click>`, "point"),
      m("q-verdad", "Verdadero o falso", "i-tabler-circle-check", `---
layout: cards
eyebrow: ¿Verdadero o falso?
---

## [[Una afirmación sobre la Biblia]]

- Verdadero: [[De pie]]
- Falso: [[Sentados]]

<v-click>

Respuesta: **[[falso]]**, [[por qué, con su cita]]

</v-click>`),
      m("q-quien", "¿Quién lo dijo?", "i-tabler-message-2-question", `## ¿Quién lo dijo?

> [[Una frase conocida de la Biblia.]]

<v-click>

**[[Nombre]]**, en [[Libro 0:0]]

</v-click>`),
      m("q-marcador", "Marcador", "i-tabler-trophy", `---
layout: stats
---

## Así van los equipos

- [[0]]: [[Equipo azul]]
- [[0]]: [[Equipo verde]]`),
      m("q-final", "Final", "i-tabler-confetti", `---
layout: end
---

# ¡Felicidades a todos!

[[El versículo o la idea para recordar]]`),
    ],
  },
  {
    id: "jovenes",
    label: "Reunión de jóvenes",
    titleHint: "El tema de hoy",
    kind: "kids",
    icon: "i-tabler-flame",
    description: "Una dinámica para romper el hielo, un tema directo, lo que se dice frente a lo que dice la Biblia, conversación en grupos y un reto.",
    looks: [
      look("aurora", "Aurora", "aurora", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "accent", "deck-animate": "wipe" }),
      look("ondas", "Ondas de color", "ondas-de-color", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "accent", "deck-animate": "pop" }),
    ],
    models: [
      m("j-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Jóvenes
---

# {título}

[[Viernes, 19:30]]`),
      m("j-hielo", "Para romper el hielo", "i-tabler-mood-smile", `---
layout: center
eyebrow: Para empezar
---

# [[¿Una pregunta divertida para todos?]]`),
      m("j-tema", "El tema", "i-tabler-letter-case", `---
layout: statement
---

# [[El problema, dicho sin rodeos]]`),
      m("j-lectura", "Lectura", "i-tabler-book", `{lectura}`),
      m("j-se-dice", "Se dice… la Biblia dice", "i-tabler-arrows-diff", common("se-dice").markdown),
      m("j-idea", "Idea", "i-tabler-list-details", `## {punto}

<v-clicks>

- [[Lo que pasa]]
- [[Lo que Dios dice]]
- [[Lo que puedes hacer]]

</v-clicks>`, "point"),
      more(verse("j-ejemplo", "1 Timoteo 4:12", "Ninguno tenga en poco tu juventud, sino sé ejemplo de los creyentes en palabra, conducta, amor, espíritu, fe y pureza.", "1 Timoteo 4:12")),
      m("j-grupos", "En grupos", "i-tabler-messages", common("dialogo").markdown),
      m("j-reto", "Reto", "i-tabler-mountain", common("reto").markdown),
      more(common("problema-respuesta")),
      more(common("evento")),
    ],
  },
  // ---------------------------------------------------------- prayer
  {
    id: "oracion",
    label: "Noche de oración",
    titleHint: "Velad y orad",
    kind: "prayer",
    icon: "i-tabler-moon-stars",
    description: "Una vigilia o reunión de oración: el orden de la noche, promesas, motivos, momentos de silencio y respuestas de Dios.",
    looks: [
      look("lago", "Noche junto al lago", "lago-de-noche", { "deck-style-title": "literata", "deck-style-eyebrow": "sky", "deck-animate": "clarify" }),
      look("velas", "Velas encendidas", "velas", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
      look("nubes", "Nubes", "nubes", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
    ],
    models: [
      m("o-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Noche de oración
---

# {título}

[[Viernes, de 20:00 a 22:00]]`),
      verse("o-promesa", "Filipenses 4:6", "Por nada estéis afanosos, sino sean conocidas vuestras peticiones delante de Dios en toda oración y ruego, con acción de gracias.", "Filipenses 4:6"),
      m("o-orden", "Orden de la noche", "i-tabler-clock", `---
layout: agenda
---

## Cómo será la noche

- 20:00 [[Alabanza]]
- 20:30 [[Gratitud]]
- 21:00 [[Intercesión]]
- 21:45 [[Bendición]]`),
      m("o-guia", "Guía para orar", "i-tabler-abc", `---
layout: acrostic
eyebrow: Una guía para orar
---

## Cuatro momentos

<v-clicks>

- Adoración: [[quién es Dios]]
- Confesión: [[lo que necesito dejar]]
- Gratitud: [[lo que él hizo]]
- Petición: [[por otros y por mí]]

</v-clicks>`),
      m("o-motivos", "Motivos de oración", "i-tabler-heart-handshake", common("motivos").markdown),
      m("o-momento", "Momento de oración", "i-tabler-separator", `---
layout: section
eyebrow: Oremos por
---

# {punto}`, "point"),
      more(m("o-silencio", "Silencio", "i-tabler-moon", `---
layout: statement
---

# Estad quietos, y conoced que yo soy Dios

Salmos 46:10`)),
      more(m("o-respuestas", "Dios respondió", "i-tabler-circle-check", `---
layout: checklist
eyebrow: Dios respondió
---

## Damos gracias por

- [[Una respuesta a la oración]]
- [[Otra respuesta]]
- [[Una más]]`)),
      more(verse("o-pueblo", "2 Crónicas 7:14", "Si se humillare mi pueblo, sobre el cual mi nombre es invocado, y oraren, y buscaren mi rostro, y se convirtieren de sus malos caminos; entonces yo oiré desde los cielos, y perdonaré sus pecados, y sanaré su tierra.", "2 Crónicas 7:14")),
      m("o-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[Vayan en paz]]

[[La próxima noche de oración]]`),
    ],
  },
  // ---------------------------------------------------------- notices
  {
    id: "anuncios",
    label: "Anuncios de la semana",
    kind: "notices",
    icon: "i-tabler-speakerphone",
    description: "La agenda de la semana, un evento destacado con su imagen, un dato y los cumpleaños. Con calendario del mes, ficha de evento y quiénes sirven.",
    looks: [
      look("ondas", "Ondas de color", "ondas-de-color", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("formas", "Formas", "formas", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("formas-claras", "Formas claras", "formas-claras", { "deck-style-title": "figtree", "deck-animate": "rise" }, true),
    ],
    models: [
      more(m("a-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Anuncios
---

# [[Lo que viene en la iglesia]]

[[Semana del 6 al 12]]`)),
      common("agenda"),
      m("a-evento", "Evento destacado", "i-tabler-calendar-event", `---
layout: image-right
image: puerta-abierta
eyebrow: "[[Sábado 12]] · [[18:00]]"
---

## [[Nombre del evento]]

[[Dónde es, para quién y qué hay que traer.]]`),
      more(m("a-ficha", "Ficha de un evento", "i-tabler-cards", common("evento").markdown)),
      more(common("calendario")),
      common("dato", md => md.replace("[[3.000]]", "[[$ 1.200]]").replace("[[Lo que significa ese número]]", "[[Lo que falta para la meta de la ofrenda misionera]]")),
      m("a-cumples", "Cumpleaños", "i-tabler-cake", `---
layout: cards
eyebrow: Cumpleaños de la semana
---

## ¡Felicidades!

- [[Nombre]]: [[martes]]
- [[Nombre]]: [[jueves]]`),
      more(common("equipo")),
      more(common("ofrendar")),
      more(common("actividad-imagen")),
      more(common("contacto")),
    ],
  },
  {
    id: "evento",
    label: "Retiro o campamento",
    titleHint: "Campamento de verano",
    kind: "notices",
    icon: "i-tabler-tent",
    description: "Para presentar una actividad grande: fecha y lugar, el programa, qué llevar, el costo, cómo inscribirse y a quién preguntar.",
    looks: [
      look("bosque", "Bosque", "bosque", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "accent", "deck-animate": "rise" }),
      look("lago", "Lago", "lago", { "deck-style-title": "figtree xl", "deck-animate": "rise" }, true),
      look("guirnaldas", "Guirnaldas de luces", "guirnaldas", { "deck-style-title": "figtree xl", "deck-style-eyebrow": "gold", "deck-animate": "pop" }),
    ],
    models: [
      m("r-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: "[[Del 14 al 16 de febrero]]"
---

# {título}

[[El lema, en una línea]]`),
      m("r-ficha", "Lo esencial", "i-tabler-info-circle", `---
layout: cards
---

## Lo esencial

- Cuándo: [[Viernes 14 a domingo 16]]
- Dónde: [[Nombre del lugar]]
- Para quién: [[Jóvenes de 15 a 25 años]]
- Cuánto cuesta: [[$ 50 por persona]]`),
      m("r-programa", "Programa", "i-tabler-table", `## Programa

| Viernes | Sábado | Domingo |
| --- | --- | --- |
| [[Llegada]] | [[Estudio]] | [[Culto]] |
| [[Cena]] | [[Juegos]] | [[Almuerzo]] |
| [[Fogata]] | [[Alabanza]] | [[Regreso]] |`),
      m("r-llevar", "Qué llevar", "i-tabler-backpack", `---
layout: checklist
---

## Qué llevar

- [[Biblia y cuaderno]]
- [[Ropa de abrigo]]
- [[Bolsa de dormir]]
- [[Artículos de aseo]]
- [[Linterna]]
- [[Muchas ganas]]`),
      m("r-inscribirse", "Cómo inscribirse", "i-tabler-list-numbers", `---
layout: steps
---

## Cómo inscribirse

1. Anótate: [[con quién o dónde]]
2. Reserva tu lugar: [[cuánto y hasta cuándo]]
3. Entrega la autorización: [[si eres menor de edad]]`),
      more(m("r-lugares", "Lugares que quedan", "i-tabler-number", `---
layout: stats
---

## No te quedes afuera

- [[40]]: [[lugares en total]]
- [[12]]: [[quedan libres]]`)),
      more(m("r-foto", "El lugar", "i-tabler-photo", `---
layout: image-right
image: lago
---

## [[Nombre del lugar]]

[[Cómo llegar, a qué hora sale el transporte.]]`)),
      more(common("dos-programas")),
      m("r-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[¡Te esperamos!]]

[[Nombre y teléfono de quien organiza]]`),
    ],
  },
  {
    id: "bienvenida",
    label: "Bienvenida a visitantes",
    kind: "notices",
    icon: "i-tabler-door-enter",
    description: "Para quien llega por primera vez: quiénes somos, qué esperar del culto, los grupos, cómo seguir y cómo encontrarnos.",
    looks: [
      look("amanecer", "Amanecer en los montes", "montes-al-amanecer", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("manana", "Mañana", "amanecer-claro", { "deck-style-title": "figtree", "deck-animate": "rise" }, true),
    ],
    models: [
      common("bienvenida"),
      verse("w-recibios", "Romanos 15:7", "Por tanto, recibíos los unos a los otros, como también Cristo nos recibió, para gloria de Dios.", "Romanos 15:7"),
      m("w-somos", "Quiénes somos", "i-tabler-building-church", `---
layout: cards
---

## Quiénes somos

- Creemos: [[Lo central de la fe, en una línea]]
- Vivimos: [[Cómo nos cuidamos]]
- Servimos: [[Qué hacemos en el barrio]]`),
      m("w-esperar", "Qué esperar hoy", "i-tabler-clock", `---
layout: timeline
---

## Qué esperar hoy

- [[Cantos]]: [[Alabamos juntos]]
- [[Oración]]: [[Oramos unos por otros]]
- [[Mensaje]]: [[Leemos la Biblia]]
- [[Café]]: [[Nos conocemos]]`),
      more(m("w-grupos", "Grupos", "i-tabler-users", `## Hay un lugar para ti

| Grupo | Día | Hora |
| --- | --- | --- |
| [[Niños]] | [[Domingo]] | [[10:00]] |
| [[Jóvenes]] | [[Viernes]] | [[19:30]] |
| [[Grupos en casas]] | [[Miércoles]] | [[20:00]] |`)),
      m("w-pasos", "Cómo seguir", "i-tabler-stairs", `---
layout: steps
---

## Si quieres seguir

1. Quédate: [[Tomamos algo después del culto]]
2. Escríbenos: [[Nos encanta conocerte]]
3. Vuelve: [[Nos vemos el próximo domingo]]`),
      more(common("imagen-tarjetas")),
      common("contacto"),
    ],
  },
  {
    id: "misiones",
    label: "Misiones",
    titleHint: "Nombre del proyecto",
    kind: "notices",
    icon: "i-tabler-world",
    description: "Un proyecto o un misionero: el lugar en cifras, la necesidad, lo que se hace, cómo participar y los motivos de oración.",
    looks: [
      look("sembrador", "El sembrador", "sembrador", { "deck-style-title": "figtree", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("surcos", "Surcos", "surcos", { "deck-style-title": "figtree", "deck-animate": "rise" }, true),
      look("trigo", "Trigo al sol", "trigo-al-sol", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
    ],
    models: [
      m("i-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Misiones
---

# {título}

[[El lugar o los misioneros]]`),
      verse("i-id", "Hechos 1:8", "Pero recibiréis poder, cuando haya venido sobre vosotros el Espíritu Santo, y me seréis testigos en Jerusalén, en toda Judea, en Samaria, y hasta lo último de la tierra.", "Hechos 1:8"),
      m("i-cifras", "El lugar en cifras", "i-tabler-chart-bar", `---
layout: stats
---

## [[Cómo es el lugar]]

- [[850.000]]: [[habitantes]]
- [[3 %]]: [[conoce el evangelio]]
- [[14]]: [[iglesias]]`),
      m("i-misionero", "Quiénes están allí", "i-tabler-photo", `---
layout: image-left
image: camino
---

## [[Nombre de la familia]]

[[Desde cuándo están allí y qué hacen.]]`),
      m("i-obra", "Lo que se hace", "i-tabler-cards", `---
layout: cards
---

## Lo que se hace

- [[Iglesia]]: [[Un grupo que se reúne cada semana]]
- [[Escuela]]: [[Clases para niños]]
- [[Salud]]: [[Visitas y medicinas]]`),
      m("i-participar", "Cómo participar", "i-tabler-heart-handshake", `---
layout: steps
---

## Tres maneras de participar

1. Orar: [[Recibe los motivos cada mes]]
2. Dar: [[Una ofrenda mensual]]
3. Ir: [[Un viaje corto en julio]]`),
      common("motivos"),
      more(common("meta")),
      more(common("proyecto")),
      more(verse("i-ofrenda", "2 Corintios 9:7", "Cada uno dé como propuso en su corazón: no con tristeza, ni por necesidad, porque Dios ama al dador alegre.", "2 Corintios 9:7")),
    ],
  },
  {
    id: "informe",
    label: "Informe a la iglesia",
    titleHint: "Un año juntos",
    kind: "notices",
    icon: "i-tabler-report-analytics",
    description: "Para una asamblea o el fin de año: el año en cifras, lo que se hizo, las cuentas en una tabla, lo que aprendimos y los planes.",
    looks: [
      look("lineas", "Líneas claras", "lineas-claras", { "deck-style-title": "figtree", "deck-animate": "fade" }, true),
      look("hilos", "Hilos de luz", "hilos-de-luz", { "deck-style-title": "figtree", "deck-style-eyebrow": "accent", "deck-animate": "fade" }),
    ],
    models: [
      m("f-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Informe anual
---

# {título}

[[Nombre de la iglesia]]`),
      m("f-orden", "Orden del día", "i-tabler-list-numbers", `---
layout: steps
---

## Lo que veremos

1. [[El año en cifras]]
2. [[Lo que hicimos]]
3. [[Las cuentas]]
4. [[Los planes]]`),
      m("f-cifras", "El año en cifras", "i-tabler-chart-bar", common("cifras").markdown),
      m("f-ano", "El año, mes a mes", "i-tabler-timeline", `---
layout: timeline
---

## Lo que hicimos

- [[Marzo]]: [[Campamento]]
- [[Junio]]: [[Bautismos]]
- [[Septiembre]]: [[Aniversario]]
- [[Diciembre]]: [[Culto de Navidad]]`),
      m("f-cuentas", "Las cuentas", "i-tabler-coin", `## Las cuentas

| Concepto | Entradas | Salidas |
| --- | --- | --- |
| [[Ofrendas]] | [[$ 0]] | [[—]] |
| [[Edificio]] | [[—]] | [[$ 0]] |
| [[Misiones]] | [[—]] | [[$ 0]] |
| **Total** | [[$ 0]] | [[$ 0]] |`),
      more(common("meta")),
      m("f-aprendimos", "Lo que aprendimos", "i-tabler-arrows-diff", `---
layout: compare
---

## Lo que aprendimos

### Salió bien

- [[Un logro]]
- [[Otro logro]]

::right::

### Podemos mejorar

- [[Algo que cambiar]]
- [[Algo que empezar]]`),
      m("f-planes", "Planes", "i-tabler-target", `---
layout: cards
eyebrow: El año que viene
---

## Hacia dónde vamos

- [[Una meta]]: [[Quién la lleva y para cuándo]]
- [[Otra meta]]: [[Quién la lleva y para cuándo]]
- [[Una más]]: [[Quién la lleva y para cuándo]]`),
      more(common("equipo")),
      more(common("cifras-explicadas")),
      more(common("hecho-falta")),
      verse("f-gratitud", "Salmos 103:2", "Bendice, alma mía, a Jehová, y no olvides ninguno de sus beneficios.", "Salmos 103:2"),
    ],
  },
  // ---------------------------------------------------------- celebrations
  {
    id: "cena",
    label: "Santa Cena",
    kind: "celebration",
    icon: "i-tabler-glass-full",
    description: "Las palabras de la institución en partes: el pan, la copa, un momento de examen y la acción de gracias. Con lo que significa y cómo participar.",
    looks: [
      look("mesa", "La mesa servida", "mesa-servida", { "deck-style-title": "literata", "deck-style-reference": "gold", "deck-animate": "fade" }),
      look("copa", "La copa y el pan", "copa-y-pan", { "deck-style-title": "literata", "deck-style-reference": "gold", "deck-animate": "fade" }),
      look("pan", "Pan claro", "pan-claro", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
    ],
    models: [
      m("c-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
---

# La Santa Cena

Haced esto en memoria de mí`),
      more(m("c-significa", "Lo que hacemos", "i-tabler-cards", `---
layout: cards
---

## En esta mesa

- Recordamos: [[que Cristo murió por nosotros]]
- Compartimos: [[como un solo cuerpo]]
- Esperamos: [[hasta que él venga]]`)),
      more(m("c-orden", "Cómo participar", "i-tabler-list-numbers", `---
layout: steps
---

## Cómo lo haremos

1. [[Recibe el pan y espera]]
2. [[Comemos todos juntos]]
3. [[Recibe la copa y espera]]
4. [[Bebemos todos juntos]]`)),
      m("c-examen", "Examinarse", "i-tabler-mood-empty", `---
layout: statement
---

# Pruébese cada uno a sí mismo

1 Corintios 11:28`),
      m("c-pan", "El pan", "i-tabler-bread", `> Esto es mi cuerpo que por vosotros es partido; haced esto en memoria de mí.
> — 1 Corintios 11:24`),
      m("c-copa", "La copa", "i-tabler-glass-full", `> Esta copa es el nuevo pacto en mi sangre; haced esto todas las veces que la bebiereis, en memoria de mí.
> — 1 Corintios 11:25`),
      more(verse("c-anuncio", "Hasta que él venga", "Así, pues, todas las veces que comiereis este pan, y bebiereis esta copa, la muerte del Señor anunciáis hasta que él venga.", "1 Corintios 11:26")),
      m("c-gracias", "Acción de gracias", "i-tabler-heart", `---
layout: end
---

# [[Gracias, Señor, por tu sacrificio]]`),
    ],
  },
  {
    id: "testimonio",
    label: "Testimonio o bautismo",
    kind: "celebration",
    icon: "i-tabler-droplet",
    description: "Para presentar a quien se bautiza o da su testimonio: su nombre, su versículo, su historia y la celebración. Con lo que significa el bautismo.",
    looks: [
      look("lago", "Lago", "lago", { "deck-style-title": "literata", "deck-animate": "clarify" }, true),
      look("mar", "Mar de noche", "mar-de-noche", { "deck-style-title": "literata", "deck-style-eyebrow": "sky", "deck-animate": "clarify" }),
      look("fuente", "La fuente", "fuente", { "deck-style-title": "literata", "deck-animate": "clarify" }, true),
    ],
    models: [
      m("t-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Bautismo
---

# [[Nombre de quien se bautiza]]`),
      more(m("t-significa", "Qué significa", "i-tabler-droplet", `---
layout: cards
eyebrow: El bautismo
---

## Lo que hoy decimos

- Morimos: [[a la vida de antes]]
- Resucitamos: [[a una vida nueva con Cristo]]
- Lo contamos: [[delante de todos]]`)),
      more(verse("t-romanos", "Romanos 6:4", "Porque somos sepultados juntamente con él para muerte por el bautismo, a fin de que como Cristo resucitó de los muertos por la gloria del Padre, así también nosotros andemos en vida nueva.", "Romanos 6:4")),
      m("t-versiculo", "Su versículo", "i-tabler-quote", `> [[El versículo que eligió.]]
> — [[Libro 0:0]]`),
      m("t-historia", "Su historia", "i-tabler-message-heart", `---
layout: image-left
image: paloma
---

## [[Cómo conoció a Jesús]]

[[Dos o tres frases de su testimonio.]]`),
      more(m("t-antes", "Antes y ahora", "i-tabler-switch-horizontal", common("antes-ahora").markdown)),
      m("t-celebra", "Celebración", "i-tabler-confetti", `---
layout: end
---

# ¡Bienvenido a la familia!

[[Nombre]]`),
    ],
  },
  {
    id: "navidad",
    label: "Navidad",
    titleHint: "Nos ha nacido un Salvador",
    kind: "celebration",
    icon: "i-tabler-christmas-tree",
    description: "El anuncio, el nacimiento y los nombres de Jesús, con sus versículos ya puestos, la historia en momentos y el programa de la noche.",
    looks: [
      look("estrellas", "Noche estrellada", "noche-estrellada", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "clarify" }),
      look("guirnaldas", "Guirnaldas de luces", "guirnaldas", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
      look("vela", "Vela, clara", "vela-clara", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
    ],
    models: [
      m("d-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Navidad
---

# {título}

[[Nombre de la iglesia]]`),
      verse("d-profecia", "La promesa", "Porque un niño nos es nacido, hijo nos es dado, y el principado sobre su hombro; y se llamará su nombre Admirable, Consejero, Dios Fuerte, Padre Eterno, Príncipe de Paz.", "Isaías 9:6"),
      m("d-historia", "La historia", "i-tabler-timeline", `---
layout: timeline
---

## La primera Navidad

- El anuncio: Lucas 1:26-38
- El viaje: Lucas 2:1-5
- El nacimiento: Lucas 2:6-7
- Los pastores: Lucas 2:8-20
- Los magos: Mateo 2:1-12`),
      m("d-nacido", "Ha nacido", "i-tabler-star", `---
layout: statement
---

# Os ha nacido hoy, en la ciudad de David, un Salvador, que es CRISTO el Señor

Lucas 2:11`),
      m("d-nombres", "Sus nombres", "i-tabler-cards", `---
layout: cards
eyebrow: Isaías 9:6
---

## Se llamará su nombre

- Admirable, Consejero: [[Lo que significa hoy]]
- Dios Fuerte: [[Lo que significa hoy]]
- Padre Eterno: [[Lo que significa hoy]]
- Príncipe de Paz: [[Lo que significa hoy]]`),
      more(verse("d-verbo", "El Verbo hecho carne", "Y aquel Verbo fue hecho carne, y habitó entre nosotros (y vimos su gloria, gloria como del unigénito del Padre), lleno de gracia y de verdad.", "Juan 1:14")),
      more(m("d-programa", "Programa de la noche", "i-tabler-clock", `---
layout: agenda
---

## Esta noche

- 19:00 [[Villancicos]]
- 19:30 [[Representación de los niños]]
- 20:00 [[Mensaje]]
- 20:30 [[Cena compartida]]`)),
      m("d-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# ¡Feliz Navidad!

[[Una bendición para cada familia]]`),
    ],
  },
  {
    id: "semana-santa",
    label: "Semana Santa",
    titleHint: "De la cruz a la vida",
    kind: "celebration",
    icon: "i-tabler-sunrise",
    description: "De la entrada en Jerusalén a la tumba vacía: la semana día a día, las siete palabras de la cruz y la resurrección, con sus versículos.",
    looks: [
      look("tumba", "La tumba vacía", "tumba-vacia", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "clarify" }),
      look("cruz", "La cruz en el monte", "cruz", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "fade" }),
      look("manana", "Mañana", "amanecer-claro", { "deck-style-title": "literata", "deck-animate": "rise" }, true),
    ],
    models: [
      m("z-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Semana Santa
---

# {título}

[[Nombre de la iglesia]]`),
      m("z-semana", "La semana", "i-tabler-timeline", `---
layout: timeline
---

## La última semana

- Domingo: Entra en Jerusalén
- Jueves: La cena con los suyos
- Viernes: La cruz
- Sábado: El silencio
- Domingo: ¡Ha resucitado!`),
      verse("z-isaias", "Herido por nosotros", "Mas él herido fue por nuestras rebeliones, molido por nuestros pecados; el castigo de nuestra paz fue sobre él, y por su llaga fuimos nosotros curados.", "Isaías 53:5"),
      more(m("z-palabras", "Las siete palabras", "i-tabler-list-numbers", `---
layout: steps
---

## Las siete palabras

1. Perdón: Lucas 23:34
2. Salvación: Lucas 23:43
3. Cuidado: Juan 19:26-27
4. Abandono: Mateo 27:46
5. Sed: Juan 19:28
6. Victoria: Juan 19:30
7. Entrega: Lucas 23:46`)),
      m("z-consumado", "Consumado es", "i-tabler-cross", `---
layout: statement
---

# Consumado es

Juan 19:30`),
      m("z-resucito", "Ha resucitado", "i-tabler-sunrise", `---
layout: statement
---

# No está aquí, pues ha resucitado, como dijo

Mateo 28:6`),
      m("z-cambia", "Lo que cambia", "i-tabler-cards", `---
layout: cards
---

## Porque él vive

- Perdón: [[La deuda está pagada]]
- Esperanza: [[La muerte no es el final]]
- Misión: [[Tenemos algo que contar]]`),
      more(verse("z-victoria", "La victoria", "Mas gracias sean dadas a Dios, que nos da la victoria por medio de nuestro Señor Jesucristo.", "1 Corintios 15:57")),
      more(m("z-cultos", "Cultos de la semana", "i-tabler-calendar-time", `## Cultos de la semana

| Día | Culto | Hora |
| --- | --- | --- |
| Jueves | [[Santa Cena]] | [[20:00]] |
| Viernes | [[Las siete palabras]] | [[18:00]] |
| Domingo | [[Resurrección]] | [[7:00]] |`)),
      m("z-cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# ¡Ha resucitado!

[[Una invitación para salir]]`),
    ],
  },
  {
    id: "boda",
    label: "Boda",
    kind: "celebration",
    icon: "i-tabler-heart",
    description: "La ceremonia en pantallas: los nombres, el orden, los textos sobre el amor, los votos y la bendición.",
    looks: [
      look("acuarela", "Acuarela", "acuarela", { "deck-style-title": "literata", "deck-style-body": "literata", "deck-animate": "fade" }, true),
      look("oro", "Hilo de oro", "oro", {
        "deck-style-title": "literata",
        "deck-style-eyebrow": "gold",
        "deck-style-reference": "gold",
        "deck-animate": "clarify",
      }),
      look("olivo", "Olivo, claro", "olivo-claro", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
    ],
    models: [
      m("b-portada", "Los novios", "i-tabler-layout-board", `---
layout: cover
eyebrow: Nuestra boda
---

# [[Ana y Daniel]]

[[Sábado 12 de abril]]`),
      m("b-orden", "Orden de la ceremonia", "i-tabler-list-numbers", `---
layout: steps
---

## La ceremonia

1. [[Entrada]]
2. [[Lectura]]
3. [[Mensaje]]
4. [[Votos]]
5. [[Anillos]]
6. [[Bendición]]`),
      verse("b-genesis", "Una sola carne", "Por tanto, dejará el hombre a su padre y a su madre, y se unirá a su mujer, y serán una sola carne.", "Génesis 2:24"),
      m("b-amor", "El amor", "i-tabler-heart", `---
eyebrow: 1 Corintios 13:4, 7-8
---

## El amor

<v-clicks>

- Es sufrido, es benigno
- Todo lo sufre, todo lo cree
- Todo lo espera, todo lo soporta
- Nunca deja de ser

</v-clicks>`),
      m("b-votos", "Votos", "i-tabler-message-heart", `---
layout: two-cols
---

## Los votos

### [[Ana]]

[[Su promesa.]]

::right::

### [[Daniel]]

[[Su promesa.]]`),
      more(m("b-anillos", "Anillos", "i-tabler-circles", `---
layout: statement
---

# Vestíos de amor, que es el vínculo perfecto

Colosenses 3:14`)),
      more(m("b-historia", "Su historia", "i-tabler-timeline", `---
layout: timeline
---

## Su historia

- [[2021]]: [[Se conocieron]]
- [[2023]]: [[Empezaron a caminar juntos]]
- [[2025]]: [[Se comprometieron]]
- [[Hoy]]: [[Se casan]]`)),
      m("b-cierre", "Bendición", "i-tabler-confetti", `---
layout: end
---

# ¡Felicidades!

[[Dónde sigue la celebración]]`),
    ],
  },
  {
    id: "ninos-presentacion",
    label: "Presentación de niños",
    kind: "celebration",
    icon: "i-tabler-baby-carriage",
    description: "Para dedicar un niño al Señor: su nombre, su familia, los textos y el compromiso de los padres y de la iglesia.",
    looks: [
      look("nubes", "Nubes", "nubes", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
      look("ovejas", "Las ovejas", "ovejas", { "deck-style-title": "figtree", "deck-animate": "fade" }, true),
    ],
    models: [
      m("y-portada", "Portada", "i-tabler-layout-board", `---
layout: cover
eyebrow: Presentación al Señor
---

# [[Nombre del niño o la niña]]

[[Nombres de los padres]]`),
      m("y-dejad", "Dejad a los niños venir", "i-tabler-quote", `> Dejad a los niños venir a mí, y no se lo impidáis; porque de los tales es el reino de Dios.
> — Marcos 10:14`),
      more(verse("y-herencia", "Herencia de Jehová", "He aquí, herencia de Jehová son los hijos; cosa de estima el fruto del vientre.", "Salmos 127:3")),
      m("y-nombre", "Su nombre", "i-tabler-id-badge-2", `---
layout: cards
---

## [[Nombre]]

- Nació: [[fecha]]
- Significa: [[qué quiere decir su nombre]]
- Su familia: [[padres y hermanos]]`),
      m("y-compromiso", "Compromiso", "i-tabler-heart-handshake", `---
layout: compare
---

## Nos comprometemos

### Los padres

- [[Enseñarle la Palabra]]
- [[Orar con él y por él]]

::right::

### La iglesia

- [[Acompañar a la familia]]
- [[Ser ejemplo]]`),
      verse("y-instruye", "Instruye al niño", "Instruye al niño en su camino, y aun cuando fuere viejo no se apartará de él.", "Proverbios 22:6"),
      m("y-cierre", "Bendición", "i-tabler-flag", `---
layout: end
---

# [[Que Dios te bendiga y te guarde]]

[[Nombre]]`),
    ],
  },
  {
    id: "aniversario",
    label: "Aniversario",
    kind: "celebration",
    icon: "i-tabler-award",
    description: "Los años de la iglesia o de un ministerio: el número en grande, la historia, las cifras, la gratitud y lo que viene.",
    looks: [
      look("oro", "Hilo de oro", "oro", { "deck-style-title": "literata", "deck-style-eyebrow": "gold", "deck-animate": "rise" }),
      look("confeti", "Confeti", "confeti", { "deck-style-title": "figtree", "deck-style-eyebrow": "gold", "deck-animate": "pop" }),
      look("trigal", "Trigal claro", "trigal", { "deck-style-title": "literata", "deck-animate": "rise" }, true),
    ],
    models: [
      m("h-portada", "Los años", "i-tabler-number", `---
layout: fact
eyebrow: Aniversario
---

# [[25]]

[[años de la fidelidad de Dios]]`),
      m("h-ebenezer", "Hasta aquí", "i-tabler-quote", `---
layout: statement
---

# Hasta aquí nos ayudó Jehová

1 Samuel 7:12`),
      m("h-historia", "Nuestra historia", "i-tabler-timeline", `---
layout: timeline
---

## Nuestra historia

- [[1999]]: [[La primera reunión]]
- [[2005]]: [[El terreno]]
- [[2012]]: [[El templo]]
- [[Hoy]]: [[Lo que Dios sigue haciendo]]`),
      m("h-foto", "Un recuerdo", "i-tabler-photo", `---
layout: image-right
image: puerta-abierta
---

## [[Los comienzos]]

[[Quiénes estaban y cómo empezó todo.]]`),
      m("h-cifras", "En cifras", "i-tabler-chart-bar", `---
layout: stats
---

## Gracias a Dios

- [[210]]: [[bautismos]]
- [[34]]: [[bodas]]
- [[5]]: [[iglesias hijas]]`),
      more(m("h-gracias", "Gracias a", "i-tabler-users", `---
layout: cards
---

## Damos gracias por

- [[Los fundadores]]: [[Nombres]]
- [[Los pastores]]: [[Nombres]]
- [[Los que sirven]]: [[Ministerios]]`)),
      more(common("proyecto")),
      m("h-viene", "Lo que viene", "i-tabler-arrow-right", `---
layout: center
eyebrow: Seguimos adelante
---

# [[El sueño para los próximos años]]`),
    ],
  },
  {
    id: "memorial",
    label: "Culto memorial",
    kind: "celebration",
    icon: "i-tabler-flower",
    description: "Una despedida serena: el nombre y las fechas, la esperanza en Cristo, su vida, lo que nos deja y palabras de consuelo.",
    looks: [
      look("mar", "Mar dorado", "mar-dorado", { "deck-style-title": "literata", "deck-animate": "fade" }),
      look("abedules", "Abedules", "abedules", { "deck-style-title": "literata", "deck-animate": "fade" }, true),
      look("vela", "Una vela", "vela", { "deck-style-title": "literata", "deck-animate": "fade" }),
    ],
    models: [
      m("u-portada", "Su nombre", "i-tabler-layout-board", `---
layout: cover
eyebrow: En memoria de
---

# [[Nombre]]

[[1948 – 2026]]`),
      verse("u-resurreccion", "La resurrección y la vida", "Yo soy la resurrección y la vida; el que cree en mí, aunque esté muerto, vivirá.", "Juan 11:25"),
      m("u-vida", "Su vida", "i-tabler-timeline", `---
layout: timeline
---

## Su vida

- [[1948]]: [[Dónde nació]]
- [[1970]]: [[Su familia]]
- [[1985]]: [[Su encuentro con Cristo]]
- [[2026]]: [[En la presencia del Señor]]`),
      more(m("u-foto", "Un recuerdo", "i-tabler-photo", `---
layout: image-left
image: atardecer
---

## [[Cómo le recordamos]]

[[Dos o tres frases.]]`)),
      m("u-deja", "Lo que nos deja", "i-tabler-heart", `---
layout: cards
---

## Lo que nos deja

- [[Su fe]]: [[Un recuerdo]]
- [[Su familia]]: [[Un recuerdo]]
- [[Su servicio]]: [[Un recuerdo]]`),
      m("u-salmo", "Salmos 23:4", "i-tabler-quote", `> Aunque ande en valle de sombra de muerte, no temeré mal alguno, porque tú estarás conmigo.
> — Salmos 23:4`),
      verse("u-lagrima", "Apocalipsis 21:4", "Enjugará Dios toda lágrima de los ojos de ellos; y ya no habrá muerte, ni habrá más llanto, ni clamor, ni dolor; porque las primeras cosas pasaron.", "Apocalipsis 21:4"),
      more(m("u-despues", "Después del culto", "i-tabler-map-pin", `---
layout: cards
---

## La familia agradece

- [[Dónde seguimos]]: [[Lugar y hora]]
- [[Cómo acompañar]]: [[Visitas, comidas, oración]]`)),
    ],
  },
];
