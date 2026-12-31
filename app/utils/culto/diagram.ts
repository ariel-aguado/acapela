import type { Look } from "~~/lib/culto";

import type { PageItem } from "./paginate";

import { plateColors } from "./plates";
import { escapeHtml } from "./screens";

// Slidev's diagrams: a ```mermaid block drawn as an SVG while the screens
// are worked out, in the colours and letter of the screen it goes on, so the
// projector, the TV and the phones only draw it. Mermaid (large) is only
// loaded when a talk has a diagram. «strict»: labels are text, nothing in
// a shared program runs.

/** The piece a ```mermaid block becomes before it is drawn: its code, in an attribute. */
export function diagramPlaceholder(code: string): string {
  return `<div class="md-diagram" data-mermaid="${escapeHtml(code)}"></div>`;
}

const PLACEHOLDER = /<div class="md-diagram" data-mermaid="([^"]*)"><\/div>/;

function unescape(text: string): string {
  return text
    .replace(/&quot;/g, "\"")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

type Mermaid = typeof import("mermaid")["default"];
let loading: Promise<Mermaid> | null = null;
function loadMermaid(): Promise<Mermaid> {
  loading ??= import("mermaid").then(m => m.default);
  return loading;
}

// One at a time: the configuration is global to Mermaid.
let queue: Promise<unknown> = Promise.resolve();
const drawn = new Map<string, string>();
let count = 0;

/** The colours of a look for Mermaid: light lines on a dark screen, dark on a light one. */
function themeVariables(look: Look) {
  const ink = look.darkText
    ? "#1b1a22"
    : "#ffffff";
  // On a plate, its family's colours.
  const plate = plateColors(look.background);
  const panel = plate?.panel ?? (look.darkText
    ? "#ffffff"
    : "#2a2933");
  // A mind map's branches: a colour each in Mermaid, here all of them alike.
  const branches = plate
    ? Object.fromEntries([
        ["git0", panel],
        ["gitBranchLabel0", ink],
        ...Array.from({ length: 12 }, (_, i) => [
          [`cScale${i}`, panel],
          [`cScaleLabel${i}`, ink],
          [`cScaleInv${i}`, plate.ink],
          [`cScalePeer${i}`, plate.ink],
        ]).flat(),
      ])
    : {};
  return {
    ...branches,
    fontFamily: look.font,
    fontSize: "30px",
    background: look.darkText
      ? "#f4f1ea"
      : "#1c1b22",
    primaryColor: panel,
    primaryTextColor: ink,
    primaryBorderColor: plate?.ink ?? look.accent,
    secondaryColor: look.darkText
      ? "#ece7dc"
      : "#33323d",
    tertiaryColor: look.darkText
      ? "#f7f4ee"
      : "#24232c",
    lineColor: plate?.ink ?? ink,
    textColor: ink,
    titleColor: ink,
    edgeLabelBackground: look.darkText
      ? "#ffffff"
      : "#2a2933",
  };
}

async function draw(code: string, look: Look): Promise<string> {
  const key = `${look.darkText}|${look.accent}|${look.font}|${plateColors(look.background)?.ink}|${code}`;
  const known = drawn.get(key);
  if (known)
    return known;
  const run = queue.then(async () => {
    const mermaid = await loadMermaid();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      htmlLabels: false,
      suppressErrorRendering: true,
      theme: "base",
      // Wider than its own: a word is not cut in two.
      flowchart: { wrappingWidth: 420 },
      themeVariables: themeVariables(look),
    });
    const id = `md-diagram-${++count}`;
    try {
      const { svg } = await mermaid.render(id, code);
      return svg;
    }
    finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
  queue = run.catch(() => {});
  const svg = await run;
  drawn.set(key, svg);
  return svg;
}

/** The SVG to put on a screen: it fills its box (see .md-diagram), with no fixed size of its own. */
function fitted(svg: string): string {
  return svg
    .replace(/^<svg([^>]*)>/, (_, attrs: string) => `<svg${attrs
      .replace(/\s(?:width|height)="[^"]*"/g, "")
      .replace(/\sstyle="[^"]*"/, "")} width="100%" height="100%" preserveAspectRatio="xMidYMid meet">`)
    // Nothing that could run, whatever Mermaid lets through.
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "");
}

/** The pieces with their diagrams drawn; one with an error shows it, with its code. */
export async function drawDiagrams(pieces: PageItem[], look: Look): Promise<PageItem[]> {
  if (!pieces.some(p => PLACEHOLDER.test(p.html)))
    return pieces;
  return Promise.all(pieces.map(async (p) => {
    const found = PLACEHOLDER.exec(p.html);
    if (!found)
      return p;
    const code = unescape(found[1]!);
    let html: string;
    try {
      html = `<div class="md-diagram">${fitted(await draw(code, look))}</div>`;
    }
    catch (err) {
      const message = err instanceof Error
        ? err.message.split("\n")[0]!
        : String(err);
      html = `<p class="md-diagram-error">El diagrama tiene un error: ${escapeHtml(message)}</p><pre><code>${escapeHtml(code)}</code></pre>`;
    }
    return {
      ...p,
      html: p.html.replace(PLACEHOLDER, () => html),
    };
  }));
}
