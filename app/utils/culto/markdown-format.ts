// La barra de formato del texto de las diapositivas (el mismo juego en
// SúperBiblia y Acapela, como la barra del editor con formato de los
// talleres): cada herramienta escribe Markdown en el texto, en vez de dar
// formato. Aquí, solo el cálculo: qué tramo del texto se reemplaza, por qué
// y qué queda elegido después. Quien la usa lo aplica en el textarea con
// `insertText`, para que «Deshacer» del sistema siga andando.

export type MarkdownEdit = {
  /** Desde dónde se reemplaza. */
  from: number;
  /** Hasta dónde (sin incluirlo). */
  to: number;
  text: string;
  /** Lo elegido después: [inicio, fin], en el texto ya cambiado. */
  select: [number, number];
};

export type MarkdownTool
  = | "bold" | "italic" | "strike" | "highlight"
    | "title" | "bigTitle" | "subtitle"
    | "bulletList" | "numberedList" | "quote"
    | "clicks" | "note" | "columns" | "slide";

const MARKS: Partial<Record<MarkdownTool, string>> = {
  bold: "**",
  italic: "*",
  strike: "~~",
  highlight: "==",
};
const HEADINGS: Partial<Record<MarkdownTool, string>> = { bigTitle: "# ", title: "## ", subtitle: "### " };
const PREFIX = /^(?:#{1,6} |[-*+] |\d+[.)] |> ?)/;

/** Las líneas enteras que toca lo elegido. */
function lineSpan(value: string, start: number, end: number): [number, number] {
  const from = value.lastIndexOf("\n", start - 1) + 1;
  // Elegido hasta el principio de una línea: esa no cuenta.
  const last = end > start && value[end - 1] === "\n"
    ? end - 1
    : end;
  const nl = value.indexOf("\n", last);
  return [
    from,
    nl < 0
      ? value.length
      : nl,
  ];
}

/** **negrita**, *cursiva*, ~~tachado~~ o ==resaltado== (otra vez: se quita). */
function wrap(value: string, start: number, end: number, mark: string): MarkdownEdit {
  const n = mark.length;
  const before = value.slice(start - n, start);
  const after = value.slice(end, end + n);
  // `*` no es la mitad de un `**`.
  const lone = (i: number) => mark !== "*" || (value[i] !== "*");
  if (before === mark && after === mark && lone(start - n - 1) && lone(end + n)) {
    return {
      from: start - n,
      to: end + n,
      text: value.slice(start, end),
      select: [start - n, end - n],
    };
  }
  const chosen = value.slice(start, end);
  if (chosen.length > 2 * n && chosen.startsWith(mark) && chosen.endsWith(mark)) {
    return {
      from: start,
      to: end,
      text: chosen.slice(n, -n),
      select: [start, end - 2 * n],
    };
  }
  // Los espacios de los bordes, afuera: «**hola **» no es negrita.
  const inner = chosen.trim() || (mark === "~~"
    ? "texto"
    : mark === "**"
      ? "importante"
      : "texto");
  const lead = chosen.length - chosen.trimStart().length;
  const trail = chosen.trim()
    ? chosen.length - chosen.trimEnd().length
    : 0;
  const text = `${chosen.slice(0, lead)}${mark}${inner}${mark}${chosen.slice(chosen.length - trail)}`;
  const at = start + lead + n;
  return {
    from: start,
    to: end,
    text,
    select: [at, at + inner.length],
  };
}

/** Un prefijo en cada línea (título, lista, cita); si todas ya lo tienen, se quita. */
function prefix(value: string, start: number, end: number, tool: MarkdownTool): MarkdownEdit {
  const [from, to] = lineSpan(value, start, end);
  const lines = value.slice(from, to).split("\n");
  const want = (i: number) => tool === "numberedList"
    ? `${i + 1}. `
    : tool === "bulletList"
      ? "- "
      : tool === "quote"
        ? "> "
        : HEADINGS[tool]!;
  const has = (line: string, i: number) => tool === "numberedList"
    ? /^\d+[.)] /.test(line)
    : line.startsWith(want(i)) && (tool !== "subtitle" || !line.startsWith("####"));
  const filled = lines.filter(l => l.trim());
  const off = filled.length > 0 && lines.every((l, i) => !l.trim() || has(l, i));
  let k = 0;
  const out = lines.map((line) => {
    if (!line.trim() && lines.length > 1)
      return line;
    const bare = line.replace(PREFIX, "");
    return off
      ? bare
      : `${want(k++)}${bare}`;
  });
  const text = out.join("\n");
  // Una línea: el cursor, al final de lo escrito; varias: todas elegidas.
  return lines.length === 1
    ? {
        from,
        to,
        text,
        select: [from + text.length, from + text.length],
      }
    : {
        from,
        to,
        text,
        select: [from, from + text.length],
      };
}

/** Un bloque: de uno en uno, nota, columna derecha, diapositiva nueva. */
function block(value: string, start: number, end: number, tool: MarkdownTool): MarkdownEdit {
  if (tool === "clicks") {
    const [from, to] = lineSpan(value, start, end);
    const inner = value.slice(from, to) || "- ";
    const text = `<v-clicks>\n\n${inner}\n\n</v-clicks>`;
    const at = from + "<v-clicks>\n\n".length;
    return {
      from,
      to,
      text,
      select: [at, at + inner.length],
    };
  }
  const [, lineEnd] = lineSpan(value, start, end);
  const atEnd = lineEnd;
  const before = value.slice(0, atEnd).trim()
    ? "\n\n"
    : "";
  if (tool === "note") {
    const chosen = value.slice(start, end).trim();
    if (chosen) {
      const text = `<!-- ${chosen} -->`;
      return {
        from: start,
        to: end,
        text,
        select: [start + 5, start + 5 + chosen.length],
      };
    }
    const text = `${before}<!--  -->`;
    const at = atEnd + before.length + 5;
    return {
      from: atEnd,
      to: atEnd,
      text,
      select: [at, at],
    };
  }
  const piece = tool === "columns"
    ? "::right::\n\n"
    : "---\n\n";
  const text = `${before}${piece}`;
  const at = atEnd + text.length;
  return {
    from: atEnd,
    to: atEnd,
    text,
    select: [at, at],
  };
}

/** Lo que hace una herramienta sobre el texto, con lo elegido de `start` a `end`. */
export function markdownEdit(value: string, start: number, end: number, tool: MarkdownTool): MarkdownEdit {
  if (MARKS[tool])
    return wrap(value, start, end, MARKS[tool]!);
  if (HEADINGS[tool] || tool === "bulletList" || tool === "numberedList" || tool === "quote")
    return prefix(value, start, end, tool);
  return block(value, start, end, tool);
}

/** Si la línea del cursor ya tiene ese formato (la herramienta, encendida). */
export function markdownActive(value: string, start: number, tool: MarkdownTool): boolean {
  const [from, to] = lineSpan(value, start, start);
  const line = value.slice(from, to);
  if (HEADINGS[tool])
    return line.startsWith(HEADINGS[tool]!) && !line.startsWith(`${HEADINGS[tool]!.trim()}#`);
  if (tool === "bulletList")
    return /^[-*+] /.test(line);
  if (tool === "numberedList")
    return /^\d+[.)] /.test(line);
  if (tool === "quote")
    return line.startsWith(">");
  return false;
}

/** Las herramientas, por modo: la Ligera y la Avanzada (como la barra de los talleres). */
export const MARKDOWN_TOOLS: { light: MarkdownTool[][]; advanced: MarkdownTool[][] } = {
  light: [
    ["title", "bold", "italic", "highlight"],
    ["bulletList", "numberedList", "quote"],
  ],
  advanced: [
    ["bigTitle", "title", "subtitle"],
    [
      "bold",
      "italic",
      "strike",
      "highlight",
    ],
    ["bulletList", "numberedList", "quote"],
    ["clicks", "note", "columns", "slide"],
  ],
};

export const MARKDOWN_TOOL_LABELS: Record<MarkdownTool, string> = {
  bold: "Negrita",
  italic: "Cursiva",
  strike: "Tachado",
  highlight: "Resaltar con marcador",
  title: "Título",
  bigTitle: "Título grande",
  subtitle: "Subtítulo",
  bulletList: "Lista",
  numberedList: "Lista numerada",
  quote: "Cita",
  clicks: "Los puntos de uno en uno",
  note: "Nota para quien predica",
  columns: "Columna de la derecha",
  slide: "Diapositiva nueva aquí",
};
