// The plates of the Markdown slides: what goes behind each kind of slide,
// so the scene of a presentation (the open Bible, the lake…) is only its
// cover's and its closing's. One picture for each family of colours and kind
// of slide, original drawings as SVG rendered at 1920x1080 with headless
// Chrome and saved as WebP.
//
// They only set the place: what has to fit what is written (the title's
// band, a picture's frame, a list's box) is drawn around it by the app, in
// CSS (app/components/culto/page-slide.vue, «dress»).
//
// Run: node scripts/culto-plates.mjs [family | family-kind …]  (needs Google Chrome and ImageMagick)
// Out: public/img/culto/laminas/<family>-<kind>.webp
// What the app reads is app/utils/culto/plates.ts: keep it in step.

import { execFile } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import process from "node:process"
import { promisify } from "node:util"
import { CHROME, CHROME_FLAGS } from "./lib/check-env.mjs"

const run = promisify(execFile)
const OUT = path.resolve("public/img/culto/laminas")
const W = 1920
const H = 1080

// A small seeded random, so every run draws the same pictures.
function rng(seed) {
  let a = seed
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("")
const f1 = n => n.toFixed(1)

// ------------------------------------------------------------ families
// from, to: the ground; glow: its light; ink: the ornaments; spark: a second
// colour; motif: what is drawn at the edges.
const FAMILIES = {
  palabra: { from: "#140c07", to: "#3d2614", glow: "#a8672c", ink: "#e0b46c", spark: "#f3d9a4", motif: "pages" },
  gloria: { from: "#070a1c", to: "#1c2a5e", glow: "#4d63b8", ink: "#e3bb74", spark: "#f6e2b4", motif: "pages" },
  noche: { from: "#060b1c", to: "#182a55", glow: "#4a78c8", ink: "#a9c8f2", spark: "#e6f0ff", motif: "stars" },
  alba: { from: "#180b22", to: "#5a2a45", glow: "#e2794a", ink: "#f5b27c", spark: "#ffd9ac", motif: "hills" },
  trigal: { from: "#170c03", to: "#5c3a10", glow: "#d08a2a", ink: "#f0c668", spark: "#ffe9b0", motif: "wheat" },
  campo: { from: "#08120c", to: "#233a20", glow: "#93a044", ink: "#d9c56e", spark: "#f0e6a8", motif: "wheat" },
  fiesta: { from: "#1a0a2e", to: "#5a1c6e", glow: "#e0528e", ink: "#ffc861", spark: "#ff8ab4", motif: "ribbons" },
  cena: { from: "#17070c", to: "#4d1722", glow: "#b8452f", ink: "#e6b48a", spark: "#f2d3b4", motif: "vine" },
  papel: { light: true, from: "#efe3cc", to: "#fdf8ee", glow: "#ffffff", ink: "#a07a42", spark: "#c9a56a", motif: "pages" },
  cielo: { light: true, from: "#d9e6f4", to: "#f8fbff", glow: "#ffffff", ink: "#5c86b4", spark: "#9dbcdb", motif: "clouds" },
  jardin: { light: true, from: "#e2ead4", to: "#fbfbf1", glow: "#ffffff", ink: "#7a9156", spark: "#c2a84e", motif: "olive" },
  acuarela: { light: true, from: "#f0dfe6", to: "#fdf8fa", glow: "#ffffff", ink: "#a8688a", spark: "#8a86c4", motif: "washes" },
}

// ------------------------------------------------------------ motifs
// Each one drawn in a corner box: at (x, y), growing to the left and up,
// `s` its size; `flip` for the opposite corner.

function leaf(x, y, len, angle, color, opacity) {
  const w = len * 0.24
  return `<path d="M0 0 C${f1(len * 0.3)} ${f1(-w)} ${f1(len * 0.75)} ${f1(-w)} ${f1(len)} 0 C${f1(len * 0.75)} ${f1(w)} ${f1(len * 0.3)} ${f1(w)} 0 0 Z" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle)})" fill="${color}" opacity="${opacity}"/>`
}
/** A branch from the corner: a curved stem with leaves in pairs. */
function branch(p, s, { fruit = false } = {}) {
  const at = t => [-s * (0.05 + 0.95 * t), -s * (0.08 + 0.62 * t ** 1.7)]
  const n = 9
  let out = `<path d="M${at(0).map(f1).join(" ")} ${times(20, i => `L${at((i + 1) / 20).map(f1).join(" ")} `)}" fill="none" stroke="${p.ink}" stroke-width="${f1(s * 0.007)}" opacity="0.6" stroke-linecap="round"/>`
  for (let i = 1; i <= n; i++) {
    const [x, y] = at(i / n)
    const len = s * (0.2 - 0.008 * i)
    const lean = 200 + 22 * (i / n)
    out += leaf(x, y, len, lean + 40, p.ink, 0.4) + leaf(x, y, len * 0.92, lean - 42, i % 2 ? p.ink : p.spark, 0.28)
    if (fruit && i % 3 === 0)
      out += `<ellipse cx="${f1(x + s * 0.02)}" cy="${f1(y + s * 0.06)}" rx="${f1(s * 0.02)}" ry="${f1(s * 0.028)}" fill="${p.spark}" opacity="0.6"/>`
  }
  return out
}
function vine(p, s) {
  let grapes = ""
  const r = s * 0.044
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < 6 - row; i++) {
      const x = -s * 0.42 + (i - (5 - row) / 2) * r * 2.05
      const y = -s * 0.36 + row * r * 1.78
      grapes += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${p.glow}" opacity="0.5"/><circle cx="${f1(x - r * 0.3)}" cy="${f1(y - r * 0.32)}" r="${f1(r * 0.28)}" fill="${p.spark}" opacity="0.45"/>`
    }
  }
  return `${branch(p, s)}<path d="M${f1(-s * 0.42)} ${f1(-s * 0.4)} q ${f1(s * 0.03)} ${f1(-s * 0.08)} ${f1(-s * 0.02)} ${f1(-s * 0.12)}" stroke="${p.ink}" stroke-width="3" fill="none" opacity="0.6"/>${grapes}`
}
function wheat(p, s) {
  return times(5, (k) => {
    const lean = -s * (0.12 + 0.17 * k)
    const h = s * (0.95 - 0.1 * k)
    const x0 = -s * 0.06 * k
    const at = t => [x0 + lean * t * t, -h * t]
    let out = `<path d="M${at(0).map(f1).join(" ")} Q${f1(x0)} ${f1(-h * 0.5)} ${at(1).map(f1).join(" ")}" fill="none" stroke="${p.ink}" stroke-width="3" opacity="0.5"/>`
    for (let i = 0; i < 9; i++) {
      const t = 0.62 + i * 0.045
      const [x, y] = at(t)
      const tilt = -90 + (lean * t) / h * 70
      out += leaf(x, y, s * 0.085, tilt + 30, p.ink, 0.6) + leaf(x, y, s * 0.085, tilt - 30, p.spark, 0.45)
    }
    return out
  })
}
/** The leaves of an open book, seen from its corner. */
function pages(p, s) {
  return times(13, (i) => {
    const k = i / 12
    return `<path d="M0 ${f1(-s * 0.05 - k * s * 0.3)} C${f1(-s * 0.35)} ${f1(-s * 0.32 - k * s * 0.34)} ${f1(-s * 0.7)} ${f1(-s * 0.02 - k * s * 0.42)} ${f1(-s * 1.15)} ${f1(-s * 0.02 + k * s * 0.02)}" fill="none" stroke="${i % 4 ? p.ink : p.spark}" stroke-width="${i % 4 ? 2 : 3}" opacity="${(0.5 - k * 0.32).toFixed(2)}"/>`
  })
}
function ribbons(p, s, seed) {
  const r = rng(seed)
  const colors = [p.ink, p.spark, p.glow, "#8fd3ff"]
  return times(7, i => `<path d="M${f1(s * 0.1)} ${f1(-s * (0.02 + i * 0.05))} C${f1(-s * 0.3)} ${f1(-s * (0.3 + i * 0.05))} ${f1(-s * 0.6)} ${f1(s * (0.12 - i * 0.05))} ${f1(-s * 1.2)} ${f1(-s * 0.02 + i * 3)}" fill="none" stroke="${colors[i % 3]}" stroke-width="${8 - i}" opacity="0.34"/>`)
    + times(46, () => {
      const d = r()
      return `<rect x="${f1(-s * 1.2 * d)}" y="${f1(-s * 0.9 * r() * (1 - d * 0.6))}" width="${f1(8 + r() * 12)}" height="${f1(5 + r() * 7)}" rx="2" transform="rotate(${f1(r() * 50 - 25)})" fill="${colors[Math.floor(r() * 4)]}" opacity="${(0.3 + r() * 0.45).toFixed(2)}"/>`
    })
}
function sky(p, s, seed) {
  const r = rng(seed)
  return times(60, () => {
    const d = r()
    return `<circle cx="${f1(-s * 1.7 * r())}" cy="${f1(-s * 1.2 * d)}" r="${f1(1 + 2.6 * r() ** 3)}" fill="${p.spark}" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`
  }) + times(6, i => `<path d="M0 ${f1(-10 - i * 13)} q ${f1(-s * 0.2)} ${f1(-14 + i)} ${f1(-s * 0.4)} 0 t ${f1(-s * 0.4)} 0 t ${f1(-s * 0.4)} 0" fill="none" stroke="${p.ink}" stroke-width="2" opacity="${(0.36 - i * 0.05).toFixed(2)}"/>`)
}
function motif(p, s, seed = 7) {
  switch (p.motif) {
    case "olive": return branch(p, s, { fruit: true })
    case "vine": return vine(p, s)
    case "wheat": return wheat(p, s)
    case "pages": return pages(p, s)
    case "ribbons": return ribbons(p, s, seed)
    case "stars": return sky(p, s, seed)
    default: return ""
  }
}
/** What crosses the whole picture at the bottom, in the families that have it. */
function floor(p, h, strength = 1) {
  if (p.motif === "hills") {
    return times(4, (i) => {
      const y = H - h * (1 - i * 0.24)
      const a = h * 0.2
      return `<path d="M0 ${f1(y + a)} C${f1(260 + i * 90)} ${f1(y - a)} ${f1(520 + i * 60)} ${f1(y + a * 1.2)} ${f1(860 - i * 70)} ${f1(y + a * 0.2)} S${f1(1400 + i * 40)} ${f1(y - a * 1.3)} ${W} ${f1(y + a * (0.3 + i * 0.2))} V${H} H0 Z" fill="${i % 2 ? p.from : p.glow}" opacity="${((i % 2 ? 0.55 : 0.2) * strength).toFixed(2)}"/>`
    })
  }
  if (p.motif === "clouds")
    return times(9, i => `<ellipse cx="${f1(i * 250 - 40)}" cy="${f1(H - h * (0.1 + 0.22 * (i % 3)))}" rx="${260 + (i % 4) * 50}" ry="${f1(h * 0.34)}" fill="${i % 2 ? "#ffffff" : p.spark}" opacity="${((i % 2 ? 0.85 : 0.35) * strength).toFixed(2)}" filter="url(#b30)"/>`)
  if (p.motif === "washes")
    return times(8, i => `<ellipse cx="${f1(i * 290 - 60)}" cy="${f1(H - h * (0.05 + 0.2 * (i % 3)))}" rx="${230 + (i % 3) * 70}" ry="${f1(h * 0.42)}" fill="${[p.ink, p.spark, "#e8b48c"][i % 3]}" opacity="${(0.26 * strength).toFixed(2)}" filter="url(#b30)"/>`)
  return ""
}

// ------------------------------------------------------------ pieces

const place = (x, y, content, flip = "") => `<g transform="translate(${x} ${y})${flip ? ` scale(${flip})` : ""}">${content}</g>`
const diamond = (x, y, r, color, opacity = 1) => `<path d="M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z" fill="${color}" opacity="${opacity}"/>`
const glow = (cx, cy, rx, ry, color, opacity) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${opacity}" filter="url(#b120)"/>`

/** A corner's flourish: two scrolls and a leaf, for a frame's corners. */
function flourish(p, s) {
  return `<g fill="none" stroke="${p.ink}" stroke-linecap="round" stroke-width="4">
    <path d="M0 ${s} V${f1(s * 0.3)} Q0 0 ${f1(s * 0.3)} 0 H${s}"/>
    <path d="M${f1(s * 0.16)} ${f1(s * 0.78)} C${f1(s * 0.16)} ${f1(s * 0.4)} ${f1(s * 0.3)} ${f1(s * 0.3)} ${f1(s * 0.42)} ${f1(s * 0.4)} C${f1(s * 0.5)} ${f1(s * 0.5)} ${f1(s * 0.36)} ${f1(s * 0.6)} ${f1(s * 0.3)} ${f1(s * 0.48)}" stroke-width="3" opacity="0.8"/>
    <path d="M${f1(s * 0.78)} ${f1(s * 0.16)} C${f1(s * 0.4)} ${f1(s * 0.16)} ${f1(s * 0.3)} ${f1(s * 0.3)} ${f1(s * 0.4)} ${f1(s * 0.42)} C${f1(s * 0.5)} ${f1(s * 0.5)} ${f1(s * 0.6)} ${f1(s * 0.36)} ${f1(s * 0.48)} ${f1(s * 0.3)}" stroke-width="3" opacity="0.8"/>
  </g>${leaf(s * 0.14, s * 0.14, s * 0.26, 45, p.spark, 0.7)}`
}
/** A frame of the whole screen, with its flourishes. */
function frame(p, inset = 38, s = 150) {
  const r = W - inset
  const b = H - inset
  return `<g opacity="0.75"><g stroke="${p.ink}" stroke-width="3"><path d="M${inset + s} ${inset} H${r - s} M${inset + s} ${b} H${r - s} M${inset} ${inset + s} V${b - s} M${r} ${inset + s} V${b - s}"/></g>
    ${place(inset, inset, flourish(p, s))}${place(r, inset, flourish(p, s), "-1 1")}${place(inset, b, flourish(p, s), "1 -1")}${place(r, b, flourish(p, s), "-1 -1")}</g>`
}

// ------------------------------------------------------------ kinds

const KINDS = {
  // A divider: its title on the left, the motif large on the right.
  seccion: p => `${glow(1500, 620, 620, 460, p.glow, p.light ? 0.9 : 0.5)}${floor(p, 460)}
    <circle cx="1560" cy="540" r="330" fill="none" stroke="${p.ink}" stroke-width="3" opacity="0.4"/><circle cx="1560" cy="540" r="362" fill="none" stroke="${p.ink}" stroke-width="1.5" opacity="0.3" stroke-dasharray="4 14"/>
    <circle cx="1560" cy="540" r="318" fill="${p.glow}" opacity="${p.light ? 0.5 : 0.12}"/>
    ${place(1900, 1010, motif(p, 860, 3))}`,
  // One sentence, or a verse: framed.
  frase: p => `${glow(960, 540, 760, 360, p.glow, p.light ? 0.9 : 0.34)}${floor(p, 220, 0.7)}
    ${frame(p)}`,
  // A figure: its medal, with its rays.
  cifra: p => `${glow(960, 520, 520, 380, p.glow, p.light ? 1 : 0.55)}
    <g stroke="${p.ink}" stroke-linecap="round">${times(72, (i) => {
      const a = i * Math.PI / 36
      const r0 = 496
      const r1 = i % 2 ? 560 : i % 6 ? 640 : 820
      return `<path d="M${f1(960 + Math.cos(a) * r0)} ${f1(520 + Math.sin(a) * r0)} L${f1(960 + Math.cos(a) * r1)} ${f1(520 + Math.sin(a) * r1)}" stroke-width="${i % 6 ? 2 : 4}" opacity="${i % 6 ? 0.24 : 0.4}"/>`
    })}</g>
    <circle cx="960" cy="520" r="470" fill="none" stroke="${p.ink}" stroke-width="4" opacity="0.55"/><circle cx="960" cy="520" r="452" fill="none" stroke="${p.ink}" stroke-width="1.5" opacity="0.4"/>
    ${floor(p, 170, 0.7)}${place(1910, 1070, motif(p, 360, 5))}${place(10, 1070, motif(p, 360, 9), "-1 1")}`,
  // A title and its text: calm, the motif small in its corner.
  texto: p => `${glow(1300, 260, 800, 300, p.glow, p.light ? 0.9 : 0.26)}${floor(p, 200, 0.6)}
    <g opacity="0.75">${place(1910, 1072, motif(p, 470, 11))}</g>`,
  // A list: a page with its margin.
  lista: p => `${glow(1200, 540, 800, 420, p.glow, p.light ? 0.9 : 0.24)}${floor(p, 150, 0.5)}
    <rect x="0" y="0" width="52" height="${H}" fill="${p.ink}" opacity="${p.light ? 0.2 : 0.14}"/><path d="M52 0 V${H}" stroke="${p.ink}" stroke-width="4" opacity="0.6"/><path d="M61 0 V${H}" stroke="${p.ink}" stroke-width="1.5" opacity="0.4"/>
    ${times(9, i => diamond(26, 60 + i * 120, i % 2 ? 6 : 11, p.ink, 0.7))}
    <g opacity="0.6">${place(1910, 1072, motif(p, 380, 13))}</g>`,
  // Steps, or a story in moments: a way that goes on.
  camino: p => `${glow(1500, 880, 760, 300, p.glow, p.light ? 0.9 : 0.42)}${floor(p, 230, 0.7)}
    <path d="M-20 1010 C300 930 480 1070 800 1000 S1300 890 1520 850 S1800 700 1950 560" fill="none" stroke="${p.ink}" stroke-width="58" opacity="0.1"/>
    <path d="M-20 1010 C300 930 480 1070 800 1000 S1300 890 1520 850 S1800 700 1950 560" fill="none" stroke="${p.ink}" stroke-width="5" stroke-dasharray="2 26" stroke-linecap="round" opacity="0.7"/>
    ${[[150, 978], [800, 1000], [1520, 850], [1846, 666]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${20 + i * 3}" fill="${p.from}" stroke="${p.ink}" stroke-width="4" opacity="0.75"/><circle cx="${x}" cy="${y}" r="${7 + i}" fill="${p.spark}" opacity="0.9"/>`).join("")}`,
  // A picture: a wall with its lamps, where it hangs.
  imagen: p => `${[480, 1440].map(x => `<path d="M${x - 70} 0 L${x - 470} ${H} H${x + 470} L${x + 70} 0 Z" fill="${p.light ? "#ffffff" : p.glow}" opacity="${p.light ? 0.6 : 0.2}" filter="url(#b30)"/>`).join("")}
    <g stroke="${p.ink}" opacity="0.09" stroke-width="2">${times(25, i => `<path d="M${i * 80} 0 V946"/>`)}</g>
    <rect x="0" y="946" width="${W}" height="134" fill="${p.from}" opacity="0.6"/><path d="M0 946 H${W}" stroke="${p.ink}" stroke-width="4" opacity="0.5"/><path d="M0 960 H${W}" stroke="${p.ink}" stroke-width="1.5" opacity="0.4"/>`,
  // Two sides: two tones, and the seam between them.
  dos: p => `<rect x="960" y="0" width="960" height="${H}" fill="${p.glow}" opacity="${p.light ? 0.55 : 0.15}"/>${glow(1480, 620, 420, 340, p.glow, p.light ? 0.8 : 0.3)}${glow(420, 620, 420, 340, p.light ? p.spark : p.to, p.light ? 0.22 : 0.7)}
    ${floor(p, 150, 0.5)}
    <path d="M960 190 V1000" stroke="${p.ink}" stroke-width="3" opacity="0.4"/>${diamond(960, 1000, 14, p.ink, 0.8)}${diamond(960, 965, 6, p.ink, 0.6)}
    <g opacity="0.55">${place(1910, 1072, motif(p, 300, 17))}${place(10, 1072, motif(p, 300, 19), "-1 1")}</g>`,
}

function picture(p, kind) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="ground" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.from}"/><stop offset="0.55" stop-color="${p.to}"/><stop offset="1" stop-color="${p.from}"/></linearGradient>
    <radialGradient id="edge" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="${p.light ? p.ink : "#000"}" stop-opacity="${p.light ? 0.14 : 0.6}"/></radialGradient>
    <filter id="b30" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter>
    <filter id="b120" filterUnits="userSpaceOnUse" x="-500" y="-500" width="${W + 1000}" height="${H + 1000}"><feGaussianBlur stdDeviation="110"/></filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2"/><feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.05 0"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#ground)"/>
  ${KINDS[kind](p)}
  <rect width="${W}" height="${H}" fill="url(#edge)"/><rect width="${W}" height="${H}" filter="url(#grain)"/>
</svg>`
}

// ------------------------------------------------------------ rendering

const only = process.argv.slice(2)
const work = mkdtempSync(path.join(tmpdir(), "acapela-laminas-"))
mkdirSync(OUT, { recursive: true })
const queue = Object.keys(FAMILIES).flatMap(f => Object.keys(KINDS).map(k => [f, k]))
  .filter(([f, k]) => !only.length || only.includes(f) || only.includes(k) || only.includes(`${f}-${k}`))
let total = 0
async function draw([family, kind]) {
  const id = `${family}-${kind}`
  const html = path.join(work, `${id}.html`)
  const png = path.join(work, `${id}.png`)
  const file = path.join(OUT, `${id}.webp`)
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0">${picture(FAMILIES[family], kind)}</body>`)
  await run(CHROME, ["--headless=new", ...CHROME_FLAGS, "--disable-gpu", "--no-sandbox", `--user-data-dir=${path.join(work, id)}`, "--hide-scrollbars", `--window-size=${W},${H}`, `--screenshot=${png}`, `file://${html}`], { timeout: 60000 })
  await run("magick", [png, "-quality", "74", "-define", "webp:method=6", file])
  rmSync(path.join(work, id), { recursive: true, force: true, maxRetries: 5 })
  rmSync(png)
  total += statSync(file).size
}
const count = queue.length
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length)
    await draw(queue.shift())
}))
rmSync(work, { recursive: true, force: true, maxRetries: 5 })
console.log(`${count} láminas, ${Math.round(total / 1024)} KB`)
