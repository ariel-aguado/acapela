// A presentation made as a web page (an .html with a <section> per slide,
// as reveal.js and the decks written by hand or by an AI do) as a Markdown
// talk: its words, its structure and the names of its pictures. Its own
// fonts and colours stay behind: on the projector, the church's look.
// The page is only read (DOMParser runs none of its scripts).

/** Things that are never words of a slide. */
const SKIP = "script,style,noscript,template,svg,canvas,button,nav,iframe,video,audio,input,select,textarea,form,.shade,.hint-bar,#bar,#grid,.controls,.progress";
/** A small line over the title. */
const EYEBROW = ".tag,.kick,.kicker,.eyebrow,.overline,.label,.pretitle";
/** A reference under a text (a verse, a quote). */
const REFERENCE = ".r,.reference,.ref-line,cite,.cite,.source";
/** Two (or more) boxes side by side. */
const COLUMNS = ".cols,.columns,.grid-2,.two-cols,.row";

const SUPERSCRIPT: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
  ",": ",",
};

type Meta = Record<string, string>;
type Slide = { meta: Meta; body: string[] };

const clean = (s: string) => s.replace(/\s+/g, " ");

/** Text that Markdown would read as marks, written as itself. */
function escape(s: string): string {
  return s.replace(/([*`\\]|==|~~|\[\[)/g, m => m.length > 1
    ? m.split("").map(c => `\\${c}`).join("")
    : `\\${m}`);
}

/** A line written at the start that Markdown would read as a list, a heading or a quote. */
function safeStart(line: string): string {
  return line.replace(/^(\s*)([#>+-]|\d+[.)])(\s)/, "$1\\$2$3");
}

function wrap(mark: string, inner: string): string {
  const core = inner.trim();
  if (!core)
    return inner;
  const at = inner.indexOf(core);
  return `${inner.slice(0, at)}${mark}${core}${mark}${inner.slice(at + core.length)}`;
}

/** An element's words as inline Markdown: bold, italics, highlights, references. */
function inline(node: Node): string {
  let out = "";
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      out += escape(clean(child.textContent ?? ""));
      continue;
    }
    if (child.nodeType !== 1)
      continue;
    const el = child as Element;
    if (el.matches(SKIP) || el.tagName === "IMG")
      continue;
    const tag = el.tagName;
    const inner = inline(el);
    if (tag === "BR") {
      out += "\n";
    }
    else if (tag === "SUP" && /^[\d\s,-]+$/.test(el.textContent ?? "")) {
      out += [
        ...(el.textContent ?? "").trim(),
      ].map(c => SUPERSCRIPT[c] ?? c).join("");
    }
    else if (el.matches(".ref,.cite-inline")) {
      out += /\S/.test(inner)
        ? `[${inner.trim().replace(/[[\]]/g, "")}]{.suave}`
        : inner;
    }
    else if (tag === "B" || tag === "STRONG") {
      out += wrap("**", inner);
    }
    else if (tag === "EM" || tag === "I") {
      out += wrap("*", inner);
    }
    else if (tag === "U" || tag === "MARK" || el.matches(".hl,.highlight")) {
      out += wrap("==", inner.replace(/==/g, ""));
    }
    else if (tag === "S" || tag === "DEL") {
      out += wrap("~~", inner);
    }
    else if (tag === "SMALL" || /^(?:DIV|P)$/.test(tag)) {
      out += `\n${inner.trim()}`;
    }
    else {
      out += inner;
    }
  }
  return out;
}

/** Inline Markdown on its own lines: trimmed, none empty, none read as another mark. */
function lines(text: string): string {
  return text.split("\n").map(l => safeStart(l.replace(/[ \t]+/g, " ").trim())).filter(Boolean).join("\n");
}

function textOf(el: Element): string {
  return lines(inline(el));
}

function listItem(li: Element): string {
  const text = textOf(li).replace(/\n/g, " ");
  // A highlighted point: the whole of it with the marker (its reference after it),
  // unless it has its own marks inside.
  if (!li.matches(".hl,.highlight") || text.includes("=="))
    return text;
  const ref = /\[[^[\]]+\]\{\.suave\}$/.exec(text)?.[0] ?? "";
  const main = text.slice(0, text.length - ref.length).trim();
  return main
    ? `==${main}==${ref
      ? ` ${ref}`
      : ""}`
    : text;
}

function list(el: Element, items = [...el.children].filter(c => c.tagName === "LI")): string {
  const ordered = el.tagName === "OL";
  const text = items.map((li, i) => `${ordered
    ? `${i + 1}.`
    : "-"} ${listItem(li)}`).join("\n");
  // Points that come one by one (reveal.js's fragments): one per click.
  return items.some(li => li.matches(".fragment"))
    ? `<v-clicks>\n\n${text}\n\n</v-clicks>`
    : text;
}

/** A picture's file name as written in the page (img/cruz.png); none for one inside the page itself. */
function pictureSrc(src: string | null | undefined): string | null {
  const s = src?.trim();
  if (!s || /^(?:data|blob|javascript):/i.test(s))
    return null;
  return s.replace(/\s/g, "%20");
}

function styleBackground(el: Element): { image?: string; color?: string } {
  const style = el.getAttribute("style") ?? "";
  const url = /background(?:-image)?\s*:[^;]*url\(([^)]+)\)/i.exec(style)?.[1]?.trim().replace(/^["']|["']$/g, "");
  const color = /--c\s*:\s*(#[\da-f]{3,8})\b/i.exec(style)?.[1]
    ?? /background(?:-color)?\s*:\s*(#[\da-f]{3,8})\b/i.exec(style)?.[1]
    ?? el.getAttribute("data-background-color")?.match(/^#[\da-f]{3,8}$/i)?.[0];
  return {
    image: pictureSrc(url ?? el.getAttribute("data-background-image") ?? el.getAttribute("data-background")) ?? undefined,
    color: color && color.length === 4
      ? `#${[
        ...color.slice(1),
      ].map(c => c + c).join("")}`
      : color ?? undefined,
  };
}

/** The page's notes for whoever preaches (reveal.js <aside class="notes">). */
function notesOf(section: Element): string {
  const notes = section.querySelector("aside.notes,.notes");
  notes?.remove();
  const text = notes
    ? textOf(notes).replace(/-->/g, "→")
    : "";
  return text
    ? `<!-- ${text} -->`
    : "";
}

/**
 * The blocks of a part of a slide, in order: headings, paragraphs, lists,
 * quotes, pictures and boxes side by side.
 */
function blocks(root: Element, used: Set<Element>, out: string[], level = 2): void {
  for (const el of root.children) {
    if (used.has(el) || el.matches(SKIP))
      continue;
    const tag = el.tagName;
    if (/^H[1-6]$/.test(tag)) {
      const text = textOf(el).replace(/\n/g, " ");
      if (text)
        out.push(`${"#".repeat(Math.max(level, Math.min(+tag[1]!, 3)))} ${text}`);
    }
    else if (tag === "UL" || tag === "OL") {
      if (el.children.length)
        out.push(list(el));
    }
    else if (tag === "BLOCKQUOTE") {
      out.push(quote(el, null));
    }
    else if (tag === "IMG") {
      const src = pictureSrc(el.getAttribute("src"));
      if (src)
        out.push(`![${clean(el.getAttribute("alt") ?? "").replace(/[[\]]/g, "")}](${src})`);
    }
    else if (tag === "TABLE") {
      for (const row of el.querySelectorAll("tr"))
        out.push(`- ${[...row.children].map(c => textOf(c).replace(/\n/g, " ")).filter(Boolean).join(" · ")}`);
    }
    else if (el.querySelector("h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,img,table,div,section,article,figure") && !/^P$/.test(tag)) {
      blocks(el, used, out, level);
    }
    else {
      const text = textOf(el);
      if (text)
        out.push(text);
    }
  }
}

function quote(el: Element, reference: Element | null): string {
  const cite = reference ?? el.querySelector(REFERENCE);
  cite?.remove();
  const text = textOf(el);
  const ref = cite
    ? textOf(cite).replace(/\n/g, " ").replace(/^[—–-]\s*/, "")
    : "";
  return [
    ...text.split("\n").map(l => `> ${l}`),
    ...(ref
      ? [`> — ${ref}`]
      : []),
  ].join("\n");
}

function frontmatter(meta: Meta): string {
  const keys = Object.entries(meta).filter(([, v]) => v);
  return keys.length
    ? `---\n${keys.map(([k, v]) => `${k}: ${/^[#"'[{&*!|>%@`]/.test(v)
      ? `"${v.replace(/\n/g, " ")}"`
      : v.replace(/\n/g, " ")}`).join("\n")}\n---\n\n`
    : "";
}

/** One <section> as one slide (or two, when a click changes its picture). */
function convertSection(section: Element, first: boolean): Slide[] {
  section = section.cloneNode(true) as Element;
  const note = notesOf(section);
  section.querySelectorAll(SKIP).forEach(e => e.remove());
  const meta: Meta = {};
  const body: string[] = [];
  const used = new Set<Element>();
  const own = styleBackground(section);
  const classes = section.classList;

  // A picture as the slide's background: an <img class="bg">, or one in its style.
  const bgImg = section.querySelector("img.bg,img.background,img.cover,img[data-background]");
  const background = own.image ?? pictureSrc(bgImg?.getAttribute("src"));
  bgImg?.remove();

  // A picture that a click turns into another (the room in the dark, then lit):
  // a slide for each.
  const lit = section.querySelector("img.lit,img.after,img.fragment");
  if (lit && section.querySelectorAll("img").length >= 2) {
    const before = section.querySelector("img:not(.lit):not(.after):not(.fragment)");
    const hint = section.querySelector(".hint,.before");
    const cap = section.querySelector(".cap,.caption,.after-text,figcaption");
    const small = cap?.querySelector("small");
    small?.remove();
    const slides: Slide[] = [];
    const one = (img: Element | null, title: Element | null, line: Element | null | undefined): Slide => ({
      meta: {
        layout: "center",
        background: pictureSrc(img?.getAttribute("src")) ?? "",
      },
      body: [
        ...(title
          ? [`## ${textOf(title).replace(/\n/g, " ")}`]
          : []),
        ...(line
          ? [
              textOf(line).replace(/\n/g, " "),
            ]
          : []),
      ],
    });
    slides.push(one(before, hint, null), one(lit, cap, small));
    if (note)
      slides[1]!.body.push(note);
    return slides;
  }

  const heading = section.querySelector("h1,h2,h3");
  const eyebrow = section.querySelector(EYEBROW);
  // The line over the title (only when it comes before it).
  if (eyebrow && (!heading || eyebrow.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING)) {
    meta.eyebrow = textOf(eyebrow).replace(/\n/g, " ").replace(/\\/g, "");
    used.add(eyebrow);
    eyebrow.remove();
  }

  // A quote or a verse with its reference, and nothing else: the quote layout.
  const blockquote = section.querySelector("blockquote");
  const reference = [
    ...section.querySelectorAll(REFERENCE),
  ].find(r => !r.closest("blockquote,li,p,.card")) ?? null;
  const paragraphs = [
    ...section.querySelectorAll("p"),
  ].filter(p => !p.closest("blockquote"));
  if (!heading && blockquote) {
    body.push(quote(blockquote, section.querySelector(":scope > cite, :scope > .cite") ?? null));
    meta.layout = "quote";
  }
  else if (!heading && reference && paragraphs.length === 1 && !section.querySelector("ul,ol,img")) {
    const p = paragraphs[0]!;
    const q = section.ownerDocument.createElement("blockquote");
    q.append(...p.childNodes);
    body.push(quote(q, reference));
    meta.layout = "quote";
  }

  if (!meta.layout) {
    // A picture beside the text (not the background): image-left or image-right.
    const pictures = [
      ...section.querySelectorAll("img"),
    ].filter(img => pictureSrc(img.getAttribute("src")));
    const side = pictures.length === 1 && heading
      ? pictures[0]!
      : null;
    if (side) {
      const box = [...section.children].find(c => c === side || c.contains(side));
      const words = [...section.children].find(c => c !== box && c.contains(heading));
      meta.layout = box && words && (box.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING)
        ? "image-left"
        : "image-right";
      meta.image = pictureSrc(side.getAttribute("src"))!;
      (box ?? side).remove();
    }

    // Boxes side by side (two cards, two columns): Acapela's two columns.
    const columns = section.querySelector(COLUMNS);
    const halves = columns
      ? [...columns.children].filter(c => !c.matches(SKIP))
      : [];
    const twoList = section.querySelector("ul.two,ol.two,ul.cols-2,ul.columns");
    if (!side && halves.length >= 2) {
      meta.layout = "two-cols";
      const top: string[] = [];
      if (heading) {
        top.push(`## ${textOf(heading).replace(/\n/g, " ")}`);
        heading.remove();
      }
      // What comes before the boxes goes at the top of the left one; what comes after, under the right one.
      const before: string[] = [];
      const after: string[] = [];
      let past = false;
      for (const el of [...section.children]) {
        if (el === columns || el.contains(columns)) {
          past = true;
          continue;
        }
        const tmp = section.ownerDocument.createElement("div");
        tmp.append(el.cloneNode(true));
        blocks(tmp, used, past ? after : before);
      }
      const left: string[] = [];
      const right: string[] = [];
      const cut = Math.ceil(halves.length / 2);
      halves.forEach((h, i) => {
        const tmp = section.ownerDocument.createElement("div");
        tmp.append(h.cloneNode(true));
        blocks(tmp, used, i < cut
          ? left
          : right, 3);
      });
      body.push(...top, ...before, ...left, "::right::", ...right, ...after);
    }
    else if (!side && twoList) {
      meta.layout = "two-cols";
      const items = [...twoList.children].filter(c => c.tagName === "LI");
      const cut = Math.ceil(items.length / 2);
      const parts: string[] = [];
      blocks(section, new Set([twoList]), parts);
      const at = parts.findIndex(p => !p.startsWith("#"));
      const head = parts.slice(0, at < 0
        ? parts.length
        : at);
      const rest = at < 0
        ? []
        : parts.slice(at);
      body.push(...head, ...rest, list(twoList, items.slice(0, cut)), "::right::", list(twoList, items.slice(cut)));
    }
    else {
      blocks(section, used, body, first ? 1 : 2);
    }
  }

  // Only a title and a line: a cover, a section or a title over its picture.
  const onlyTitle = body.length >= 1 && body.length <= 2 && /^#{1,2} /.test(body[0]!) && (body.length === 1 || !/^(?:[-#>!]|\d+\.)/.test(body[1]!));
  if (first) {
    meta.layout = meta.layout ?? "cover";
    if (body[0]?.startsWith("## "))
      body[0] = body[0].slice(1);
  }
  else if (!meta.layout && onlyTitle) {
    meta.layout = background || own.color || classes.contains("dark") || classes.contains("section")
      ? "center"
      : "statement";
    if (classes.contains("section") || classes.contains("divider"))
      meta.layout = "section";
  }
  if (background)
    meta.background = background;
  else if (own.color)
    meta.background = own.color;
  if (note)
    body.push(note);
  return [
    { meta, body },
  ];
}

/** The slides of the page: its <section class="slide">s, reveal.js's sections, or one per heading. */
function sectionsOf(doc: Document): Element[] {
  const marked = [
    ...doc.querySelectorAll("section.slide,.slide:is(section,div,article)"),
  ];
  if (marked.length)
    return marked.filter(s => !s.parentElement?.closest(".slide"));
  const sections = [
    ...doc.querySelectorAll("section"),
  ];
  // reveal.js: a section inside another is a slide of a vertical stack.
  const leaves = sections.filter(s => !s.querySelector("section"));
  if (leaves.length)
    return leaves;
  // A page with no sections: a slide from each heading to the next.
  const body = doc.body;
  const out: Element[] = [];
  let current: Element | null = null;
  for (const el of [
    ...body.querySelectorAll("main > *, article > *, body > *"),
  ].filter(e => !e.matches("main,article"))) {
    if (el.matches("h1,h2") || !current) {
      current = doc.createElement("section");
      out.push(current);
    }
    current.append(el.cloneNode(true));
  }
  return out.filter(s => s.textContent?.trim() || s.querySelector("img"));
}

/** A presentation made as an .html page, as a Markdown talk (its pictures by the names it gives them). */
export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const slides = sectionsOf(doc).flatMap((s, i) => convertSection(s, i === 0)).filter(s => s.body.length || s.meta.background || s.meta.image);
  return `${slides.map((s, i) => {
    const head = frontmatter(s.meta);
    const text = s.body.join("\n\n");
    // The first slide's settings open the file; the others' go in place of the «---».
    return i === 0
      ? `${head}${text}`
      : head
        ? `${head}${text}`
        : `---\n\n${text}`;
  }).join("\n\n")}\n`;
}

export const isHtmlFile = (f: File) => /\.html?$/i.test(f.name) || f.type === "text/html";
