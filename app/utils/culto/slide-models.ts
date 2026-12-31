import type { SlideModel, SlideModelGroup } from "~/utils/culto/slide-templates";

// The common models of slides: the ones any presentation can take, by what
// one wants to say with them. Each one is a design and texts to change
// (`[[like this]]`), never a look of its own (see slide-templates.ts).
//
// Those of `combined` put two things on one slide (a picture and steps, a
// verse and cards…): the list beside is drawn with `parts:`.
//
// In a list drawn in parts (steps, cards, timeline…), «Título: texto».

export const SLIDE_MODEL_GROUP_LABELS: Record<SlideModelGroup, string> = {
  open: "Abrir y cerrar",
  ideas: "Ideas",
  combined: "Completas",
  process: "Pasos y tiempo",
  compare: "Comparar",
  bible: "Biblia",
  picture: "Imagen",
  figures: "Datos y fechas",
  people: "Participar",
};

export function m(id: string, label: string, icon: string, markdown: string, each?: "point"): SlideModel {
  return {
    id,
    label,
    icon,
    markdown,
    ...(each
      ? { each }
      : {}),
  };
}

const GROUPS: [group: SlideModelGroup, models: SlideModel[]][] = [
  [
    "open",
    [
      m("portada", "Portada", "i-tabler-layout-board", `---
layout: cover
---

# [[Título]]

[[Una línea que lo presenta]]`),
      m("bienvenida", "Bienvenida", "i-tabler-door-enter", `---
layout: cover
eyebrow: Bienvenidos
---

# [[Qué alegría que estés aquí]]

[[Nombre de la iglesia]]`),
      m("indice", "Lo que veremos", "i-tabler-list-numbers", `---
layout: steps
---

## Lo que veremos hoy

1. [[Primera parte]]: [[de qué trata]]
2. [[Segunda parte]]: [[de qué trata]]
3. [[Tercera parte]]: [[de qué trata]]`),
      m("seccion", "Sección", "i-tabler-separator", `---
layout: section
---

# [[Nombre de la parte]]`),
      m("resumen", "Resumen", "i-tabler-checklist", `---
layout: checklist
eyebrow: Para recordar
---

## [[Lo que vimos hoy]]

<v-clicks>

- [[La primera idea]]
- [[La segunda idea]]
- [[La tercera idea]]

</v-clicks>`),
      m("cierre", "Cierre", "i-tabler-flag", `---
layout: end
---

# [[Gracias por estar hoy]]

[[Una invitación o una bendición para salir]]`),
    ],
  ],
  [
    "ideas",
    [
      m("puntos", "Lista de ideas", "i-tabler-list-details", `## [[Título de la diapositiva]]

<v-clicks>

- [[Una idea, en una línea]]
- [[Otra idea]]
- [[Una más]]

</v-clicks>`),
      m("texto", "Título y texto", "i-tabler-align-left", `## [[Título de la diapositiva]]

[[Un párrafo corto: lo que se dice, en pocas palabras.]]`),
      m("frase", "Frase grande", "i-tabler-letter-case", `---
layout: statement
---

# [[Una sola frase, grande]]`),
      m("tarjetas", "Tres tarjetas", "i-tabler-cards", `---
layout: cards
---

## [[Tres ideas que van juntas]]

- [[Primera]]: [[Una explicación de una o dos líneas.]]
- [[Segunda]]: [[Una explicación de una o dos líneas.]]
- [[Tercera]]: [[Una explicación de una o dos líneas.]]`),
      m("tarjetas-cuatro", "Cuatro tarjetas", "i-tabler-layout-grid", `---
layout: cards
---

## [[Cuatro partes de un tema]]

- [[Primera]]: [[Una línea que la explica.]]
- [[Segunda]]: [[Una línea que la explica.]]
- [[Tercera]]: [[Una línea que la explica.]]
- [[Cuarta]]: [[Una línea que la explica.]]`),
      m("tarjetas-seis", "Seis tarjetas", "i-tabler-grid-dots", `---
layout: cards
---

## [[Seis aspectos]]

- [[Uno]]: [[Pocas palabras]]
- [[Dos]]: [[Pocas palabras]]
- [[Tres]]: [[Pocas palabras]]
- [[Cuatro]]: [[Pocas palabras]]
- [[Cinco]]: [[Pocas palabras]]
- [[Seis]]: [[Pocas palabras]]`),
      m("acrostico", "Acróstico", "i-tabler-abc", `---
layout: acrostic
---

## [[Una palabra para recordar]]

<v-clicks>

- [[Fe]]: [[lo que significa]]
- [[Amor]]: [[lo que significa]]
- [[Rendición]]: [[lo que significa]]
- [[Obediencia]]: [[lo que significa]]

</v-clicks>`),
      m("mapa-ideas", "Mapa de ideas", "i-tabler-sitemap", `## [[Un tema y sus partes]]

\`\`\`mermaid
mindmap
  root((Tema))
    Primera idea
    Segunda idea
    Tercera idea
    Cuarta idea
\`\`\``),
    ],
  ],
  [
    "combined",
    [
      m("imagen-pasos", "Imagen y pasos", "i-tabler-photo-cog", `---
layout: image-left
image: camino
parts: steps
---

## [[Cómo se hace]]

1. [[Primer paso]]: [[qué se hace]]
2. [[Segundo paso]]: [[qué se hace]]
3. [[Tercer paso]]: [[qué se hace]]`),
      m("imagen-tarjetas", "Imagen y tarjetas", "i-tabler-photo-star", `---
layout: image-right
image: semilla
parts: cards
---

## [[Un tema con su imagen]]

- [[Una idea]]: [[Una línea que la explica.]]
- [[Otra idea]]: [[Una línea que la explica.]]
- [[Una más]]: [[Una línea que la explica.]]`),
      m("imagen-tiempo", "Imagen e historia", "i-tabler-photo-pin", `---
layout: image-left
image: montes-al-amanecer
parts: timeline
---

## [[Una historia en momentos]]

- [[Al principio]]: [[Lo que pasó]]
- [[Después]]: [[Lo que pasó]]
- [[Al final]]: [[Lo que pasó]]`),
      m("actividad-imagen", "Actividad con imagen", "i-tabler-calendar-star", `---
layout: image-right
image: atardecer
parts: cards
eyebrow: Reserva la fecha
---

## [[Nombre de la actividad]]

- Cuándo: [[Sábado 12, 18:00]]
- Dónde: [[Lugar o dirección]]
- Qué traer: [[Biblia y algo para compartir]]`),
      m("proyecto", "Proyecto con cifras", "i-tabler-building-community", `---
layout: image-left
image: puerta-abierta
parts: stats
eyebrow: Un proyecto de todos
---

## [[Nombre del proyecto]]

- [[120]]: [[personas a las que llega]]
- [[8]]: [[meses de trabajo]]
- [[$ 5.000]]: [[lo que hace falta]]`),
      m("versiculo-pasos", "Versículo y pasos", "i-tabler-book-upload", `---
layout: two-cols
parts: steps
---

## [[Vivir este texto]]

> [[El versículo, tal como se lee.]]

**[[Libro 0:0]]**

::right::

1. [[Creer]]: [[lo que Dios promete]]
2. [[Decidir]]: [[lo que cambia en mí]]
3. [[Hacer]]: [[el paso de esta semana]]`),
      m("versiculo-tarjetas", "Versículo por partes", "i-tabler-book-2", `---
layout: two-cols
parts: cards
---

## [[Libro 0:0]]

> [[El versículo, tal como se lee.]]

::right::

- «[[Primera frase]]»: [[Lo que significa.]]
- «[[Segunda frase]]»: [[Lo que significa.]]
- «[[Tercera frase]]»: [[Lo que significa.]]`),
      m("dos-programas", "Dos días de programa", "i-tabler-calendar-week", `---
layout: two-cols
parts: timeline
eyebrow: Programa
---

## [[Nombre del encuentro]]

**[[Sábado]]**

- [[9.00]]: [[Llegada y bienvenida]]
- [[10.00]]: [[Primera charla]]
- [[13.00]]: [[Almuerzo]]

::right::

**[[Domingo]]**

- [[9.00]]: [[Oración]]
- [[10.00]]: [[Culto]]
- [[12.30]]: [[Despedida]]`),
      m("hecho-falta", "Hecho y por hacer", "i-tabler-list-check", `---
layout: compare
parts: checklist
---

## [[Cómo vamos]]

**Ya está hecho**

- [[Una tarea terminada]]
- [[Otra tarea terminada]]
- [[Una más]]

::right::

**Falta por hacer**

- [[Una tarea]]: [[quién la lleva]]
- [[Otra tarea]]: [[quién la lleva]]
- [[Una más]]: [[quién la lleva]]`),
      m("problema-respuesta", "Problema y respuesta", "i-tabler-bulb", `---
layout: compare
parts: steps
---

## [[Una dificultad de todos]]

**[[Lo que nos pasa]]**

[[La situación, contada en dos o tres líneas para que todos se reconozcan en ella.]]

::right::

**[[Lo que podemos hacer]]**

1. [[Primero]]: [[una acción]]
2. [[Después]]: [[una acción]]
3. [[Siempre]]: [[una acción]]`),
      m("cifras-explicadas", "Cifras explicadas", "i-tabler-chart-dots", `---
layout: two-cols
parts: stats
---

## [[Lo que dicen los números]]

- [[120]]: [[personas en el culto]]
- [[18]]: [[bautismos]]

::right::

**[[Qué significa]]**

[[Lo que hay detrás de estas cifras, en dos o tres líneas.]]

**[[Qué sigue]]**

[[Lo que haremos con ellas.]]`),
      m("tabla-conclusion", "Tabla y conclusión", "i-tabler-table-plus", `## [[Lo que comparamos]]

| | [[Opción A]] | [[Opción B]] |
| --- | --- | --- |
| **[[Aspecto 1]]** | [[Dato]] | [[Dato]] |
| **[[Aspecto 2]]** | [[Dato]] | [[Dato]] |
| **[[Aspecto 3]]** | [[Dato]] | [[Dato]] |

**[[En resumen]]:** [[lo que se ve en la tabla, en una línea.]]`),
    ],
  ],
  [
    "process",
    [
      m("pasos", "Tres pasos", "i-tabler-stairs", `---
layout: steps
---

## [[Cómo se hace]]

<v-clicks>

1. [[Primer paso]]: [[Qué se hace y por qué.]]
2. [[Segundo paso]]: [[Qué se hace y por qué.]]
3. [[Tercer paso]]: [[Qué se hace y por qué.]]

</v-clicks>`),
      m("pasos-seis", "Seis pasos", "i-tabler-list-numbers", `---
layout: steps
---

## [[Un camino en seis pasos]]

1. [[Paso uno]]: [[Pocas palabras]]
2. [[Paso dos]]: [[Pocas palabras]]
3. [[Paso tres]]: [[Pocas palabras]]
4. [[Paso cuatro]]: [[Pocas palabras]]
5. [[Paso cinco]]: [[Pocas palabras]]
6. [[Paso seis]]: [[Pocas palabras]]`),
      m("linea-tiempo", "Línea de tiempo", "i-tabler-timeline", `---
layout: timeline
---

## [[Cómo ocurrió]]

- [[Fecha 1]]: [[Lo que pasó primero]]
- [[Fecha 2]]: [[Lo que pasó después]]
- [[Fecha 3]]: [[El momento decisivo]]
- [[Fecha 4]]: [[Cómo terminó]]`),
      m("cronologia", "Cronología larga", "i-tabler-history", `---
layout: timeline
---

## [[La historia, momento a momento]]

- [[Fecha 1]]: [[Lo que pasó]]
- [[Fecha 2]]: [[Lo que pasó]]
- [[Fecha 3]]: [[Lo que pasó]]
- [[Fecha 4]]: [[Lo que pasó]]
- [[Fecha 5]]: [[Lo que pasó]]
- [[Fecha 6]]: [[Lo que pasó]]`),
      m("proceso", "Esquema con flechas", "i-tabler-arrow-right-circle", `## [[De una cosa a la otra]]

\`\`\`mermaid
flowchart LR
  A[Causa] --> B[Lo que pasa] --> C[Resultado]
\`\`\``),
    ],
  ],
  [
    "compare",
    [
      m("dos-columnas", "Dos columnas", "i-tabler-columns-2", `---
layout: two-cols
---

## [[Comparación]]

- [[De un lado]]
- [[Otra cosa]]

::right::

- [[Del otro lado]]
- [[Otra cosa]]`),
      m("comparacion", "Frente a frente", "i-tabler-arrows-diff", `---
layout: compare
---

## [[Dos caminos]]

### [[El primero]]

- [[Cómo es]]
- [[Adónde lleva]]

::right::

### [[El segundo]]

- [[Cómo es]]
- [[Adónde lleva]]`),
      m("antes-ahora", "Antes y ahora", "i-tabler-switch-horizontal", `---
layout: compare
---

## [[Lo que Cristo cambió]]

### Antes

- [[Cómo era]]
- [[Cómo vivía]]

::right::

### Ahora

- [[Cómo es]]
- [[Cómo vive]]`),
      m("se-dice", "Se dice… la Biblia dice", "i-tabler-scale", `---
layout: compare
---

## [[Una idea muy repetida]]

### Se dice

[[Lo que mucha gente cree.]]

::right::

### La Biblia dice

<v-click>

[[Lo que enseña el texto.]]

**[[Libro 0:0]]**

</v-click>`),
      m("tabla", "Tabla", "i-tabler-table", `## [[Título de la tabla]]

| [[Columna 1]] | [[Columna 2]] | [[Columna 3]] |
| --- | --- | --- |
| [[Fila 1]] | [[Dato]] | [[Dato]] |
| [[Fila 2]] | [[Dato]] | [[Dato]] |
| [[Fila 3]] | [[Dato]] | [[Dato]] |`),
    ],
  ],
  [
    "bible",
    [
      m("cita", "Cita bíblica", "i-tabler-quote", `> [[El texto del versículo, tal como se lee.]]
> — [[Libro 0:0]]`),
      m("cita-explicada", "Versículo y explicación", "i-tabler-book-2", `---
layout: two-cols
---

## [[Libro 0:0]]

> [[El texto del versículo.]]

::right::

<v-clicks>

- [[Lo que dice]]
- [[Lo que significa]]
- [[Lo que pide de mí]]

</v-clicks>`),
      m("contexto", "Contexto del pasaje", "i-tabler-map-2", `---
layout: cards
eyebrow: El contexto
---

## [[Libro y capítulo]]

- Quién escribe: [[autor]]
- A quién: [[destinatarios]]
- Cuándo: [[época o año]]
- Por qué: [[la situación]]`),
      m("palabra", "Palabra original", "i-tabler-vocabulary", `---
layout: two-cols
eyebrow: Una palabra
---

## [[ágape]]

### [[Griego o hebreo]]

[[Cómo se pronuncia y dónde aparece.]]

::right::

### Significa

- [[Primer sentido]]
- [[Otro sentido]]
- [[Lo que aporta al pasaje]]`),
      m("versiones", "Dos traducciones", "i-tabler-language", `---
layout: compare
---

## [[Libro 0:0]]

### [[Reina-Valera 1960]]

[[El versículo en esta traducción.]]

::right::

### [[Otra traducción]]

[[El versículo en esta traducción.]]`),
      m("pasajes", "Pasajes relacionados", "i-tabler-books", `---
layout: cards
eyebrow: La Biblia lo repite
---

## [[Una misma verdad]]

- [[Libro 0:0]]: [[Lo que dice, en una línea.]]
- [[Libro 0:0]]: [[Lo que dice, en una línea.]]
- [[Libro 0:0]]: [[Lo que dice, en una línea.]]`),
    ],
  ],
  [
    "picture",
    [
      m("imagen", "Imagen y texto", "i-tabler-photo", `---
layout: image-right
image: semilla
---

## [[Título de la diapositiva]]

[[Lo que la imagen ayuda a decir.]]`),
      m("imagen-lista", "Imagen y lista", "i-tabler-photo-check", `---
layout: image-left
image: camino
---

## [[Título de la diapositiva]]

<v-clicks>

- [[Una idea]]
- [[Otra idea]]
- [[Una más]]

</v-clicks>`),
      m("imagen-cita", "Imagen y versículo", "i-tabler-photo-heart", `---
layout: image-left
image: lampara
---

> [[Un versículo corto.]]

**[[Libro 0:0]]**`),
      m("imagen-sola", "Solo la imagen", "i-tabler-photo-scan", `---
layout: image
image: montes-al-amanecer
---

## [[Lo que se ve]]`),
    ],
  ],
  [
    "figures",
    [
      m("dato", "Un dato", "i-tabler-number", `---
layout: fact
---

# [[3.000]]

[[Lo que significa ese número]]`),
      m("cifras", "Varias cifras", "i-tabler-chart-bar", `---
layout: stats
---

## [[Lo que Dios hizo este año]]

- [[120]]: [[personas en el culto]]
- [[18]]: [[bautismos]]
- [[7]]: [[grupos en casas]]`),
      m("meta", "Meta y avance", "i-tabler-target", `---
layout: stats
eyebrow: "[[Ofrenda para el templo]]"
---

## [[Vamos por la mitad]]

- [[$ 5.000]]: [[la meta]]
- [[$ 2.600]]: [[lo que ya reunimos]]`),
      m("agenda", "Agenda", "i-tabler-calendar-time", `---
layout: agenda
---

## [[Esta semana]]

- 19:00 [[Estudio bíblico]]
- 20:00 [[Ensayo del coro]]
- 10:00 [[Culto dominical]]`),
      m("calendario", "Calendario del mes", "i-tabler-calendar-month", `## [[Este mes]]

| Fecha | Actividad | Hora |
| --- | --- | --- |
| [[Sáb 4]] | [[Reunión de jóvenes]] | [[18:00]] |
| [[Dom 12]] | [[Santa Cena]] | [[10:00]] |
| [[Vie 24]] | [[Noche de oración]] | [[20:00]] |`),
      m("evento", "Evento", "i-tabler-calendar-event", `---
layout: cards
eyebrow: Reserva la fecha
---

## [[Nombre de la actividad]]

- Cuándo: [[Sábado 12, 18:00]]
- Dónde: [[Lugar o dirección]]
- Para quién: [[Toda la familia]]
- Qué traer: [[Biblia y algo para compartir]]`),
    ],
  ],
  [
    "people",
    [
      m("pregunta", "Pregunta", "i-tabler-help-hexagon", `---
layout: center
eyebrow: Para pensar
---

# [[¿Una pregunta para la congregación?]]`),
      m("dialogo", "Conversar en grupos", "i-tabler-messages", `---
layout: steps
eyebrow: En grupos
---

## Conversemos

1. [[¿Qué te llamó la atención?]]
2. [[¿Qué te cuesta creer o hacer?]]
3. [[¿Qué vas a cambiar esta semana?]]`),
      m("opciones", "Pregunta con opciones", "i-tabler-zoom-question", `---
layout: cards
---

## [[¿Cuál es la respuesta?]]

- A: [[Primera opción]]
- B: [[Segunda opción]]
- C: [[Tercera opción]]
- D: [[Cuarta opción]]

<v-click>

Respuesta: **[[B, y por qué]]**

</v-click>`),
      m("reto", "Reto de la semana", "i-tabler-mountain", `---
layout: checklist
eyebrow: Esta semana
---

## [[Un reto para vivirlo]]

- [[Algo para hacer solo]]
- [[Algo para hacer en familia]]
- [[Alguien a quien ayudar]]`),
      m("motivos", "Motivos de oración", "i-tabler-heart-handshake", `---
layout: cards
eyebrow: Oremos
---

## Motivos de oración

- [[Salud]]: [[Nombres de los hermanos]]
- [[Familias]]: [[Nombres o situación]]
- [[Iglesia]]: [[Un ministerio o una decisión]]
- [[Nuestra ciudad]]: [[Una necesidad]]`),
      m("equipo", "Quiénes sirven", "i-tabler-users", `## [[Quiénes sirven este mes]]

| Servicio | Domingo | Entre semana |
| --- | --- | --- |
| [[Dirección]] | [[Nombre]] | [[Nombre]] |
| [[Música]] | [[Nombre]] | [[Nombre]] |
| [[Niños]] | [[Nombre]] | [[Nombre]] |`),
      m("ofrendar", "Cómo ofrendar", "i-tabler-gift", `---
layout: cards
eyebrow: Ofrenda
---

## [[Damos con alegría]]

- En el culto: [[En la bandeja o en la caja de la entrada]]
- Por transferencia: [[Banco y número de cuenta]]
- Para qué: [[El destino de la ofrenda de hoy]]`),
      m("contacto", "Cómo encontrarnos", "i-tabler-address-book", `---
layout: cards
---

## Sigamos en contacto

- Dónde: [[Calle y número]]
- Cuándo: [[Domingos, 10:00]]
- Teléfono: [[Número]]
- En internet: [[Página o red social]]`),
    ],
  ],
];

/** For any presentation: the slides every talk has. */
export const COMMON_MODELS: SlideModel[] = GROUPS.flatMap(([group, models]) => models.map(x => ({ ...x, group })));

/** One of the common models by its id, copied (to change it in a template). */
export function common(id: string, change?: (markdown: string) => string): SlideModel {
  const { group: _, ...found } = COMMON_MODELS.find(x => x.id === id)!;
  return change
    ? {
        ...found,
        markdown: change(found.markdown),
      }
    : found;
}
