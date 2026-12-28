// Acapela's gallery of backgrounds for the moments of a service (Culto ›
// a screen's or the theme's «Fondo» › Galería). Original illustrations
// drawn here as SVG (silhouettes, light and grain), rendered at 1920×1080
// with headless Chrome and saved as WebP, with a 480×270 thumbnail for the
// picker. They are dark and calm in the middle, so white text reads on
// them; the subject sits low or on a side.
//
// Run: node scripts/culto-backgrounds.mjs  (needs Google Chrome and cwebp)
// Out: public/img/culto/fondos/<id>.webp and public/img/culto/fondos/mini/<id>.webp
// The list the app reads is app/utils/culto/backgrounds.ts: keep it in step.

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import process from "node:process"
import { CHROME, CHROME_FLAGS } from "./lib/check-env.mjs"

const OUT = path.resolve("public/img/culto/fondos")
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

// ------------------------------------------------------------ shared pieces

const defs = `
  <filter id="soft" filterUnits="userSpaceOnUse" x="-100" y="-100" width="${W + 200}" height="${H + 200}"><feGaussianBlur stdDeviation="2.5"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.07 0"/>
  </filter>
  <filter id="blur20" filterUnits="userSpaceOnUse" x="-400" y="-400" width="${W + 800}" height="${H + 800}"><feGaussianBlur stdDeviation="20"/></filter>
  <filter id="blur60" filterUnits="userSpaceOnUse" x="-400" y="-400" width="${W + 800}" height="${H + 800}"><feGaussianBlur stdDeviation="60"/></filter>
  <filter id="blur120" filterUnits="userSpaceOnUse" x="-400" y="-400" width="${W + 800}" height="${H + 800}"><feGaussianBlur stdDeviation="120"/></filter>
  <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
    <stop offset="55%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.65"/>
  </radialGradient>`

/** Grain and vignette on top of every picture. */
const finish = `<rect width="${W}" height="${H}" fill="url(#vignette)"/><rect width="${W}" height="${H}" filter="url(#grain)"/>`

function linear(id, stops, x2 = 0, y2 = 1) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`
}
function radial(id, stops, cx = "50%", cy = "50%", r = "50%") {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`
}
const glow = (cx, cy, r, color, opacity, blur = "blur120") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="${opacity}" filter="url(#${blur})"/>`

function bokeh(seed, n, area, colors) {
  const r = rng(seed)
  let out = ""
  for (let i = 0; i < n; i++) {
    const x = area[0] + r() * (area[2] - area[0])
    const y = area[1] + r() * (area[3] - area[1])
    const size = 10 + r() * 40
    out += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${size.toFixed(0)}" fill="${colors[i % colors.length]}" opacity="${(0.08 + r() * 0.18).toFixed(2)}" filter="url(#blur20)"/>`
  }
  return out
}

/** A stalk of wheat: a curved stem and its grains. */
function wheat(x, baseY, height, lean, color, opacity = 1) {
  const topX = x + lean
  const topY = baseY - height
  const s = height / 420
  let out = `<g opacity="${opacity}"><path d="M${x} ${baseY} Q${x + lean * 0.3} ${baseY - height * 0.6} ${topX} ${topY}" stroke="${color}" stroke-width="${(2.5 * s + 0.8).toFixed(1)}" fill="none"/>`
  const angle = Math.atan2(-height, lean) * 180 / Math.PI + 90
  for (let i = 0; i < 9; i++) {
    const gx = topX - lean * 0.045 * i
    const gy = topY + i * 13 * s
    const off = 6 * s
    out += `<ellipse cx="${(gx - off).toFixed(1)}" cy="${gy.toFixed(1)}" rx="${(4.2 * s).toFixed(1)}" ry="${(11 * s).toFixed(1)}" transform="rotate(${(angle - 28).toFixed(0)} ${(gx - off).toFixed(1)} ${gy.toFixed(1)})" fill="${color}"/>`
    out += `<ellipse cx="${(gx + off).toFixed(1)}" cy="${gy.toFixed(1)}" rx="${(4.2 * s).toFixed(1)}" ry="${(11 * s).toFixed(1)}" transform="rotate(${(angle + 28).toFixed(0)} ${(gx + off).toFixed(1)} ${gy.toFixed(1)})" fill="${color}"/>`
  }
  out += `<path d="M${topX} ${topY - 8 * s} l${(-lean * 0.08).toFixed(1)} ${(-60 * s).toFixed(1)}" stroke="${color}" stroke-width="1.2"/></g>`
  return out
}

// ------------------------------------------------------------ the scenes

const SCENES = {
  // The Lord's supper
  "cena-copa-pan": () => `
    <defs>${defs}${linear("bg", [[0, "#2c0f15"], [1, "#0b0405"]], 1, 1)}${linear("table", [[0, "#2a1209"], [1, "#0a0403"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1460, 640, 420, "#e08a3a", 0.42)}
    ${glow(1460, 700, 160, "#ffc27a", 0.35, "blur60")}
    ${bokeh(3, 18, [1050, 250, 1900, 750], ["#ffb36b", "#ff8a4a", "#ffd9a0"])}
    <rect x="0" y="868" width="${W}" height="${H - 868}" fill="url(#table)"/>
    <rect x="0" y="866" width="${W}" height="3" fill="#ff9a50" opacity="0.18"/>
    <g fill="#080303">
      <path d="M1360 600 Q1362 760 1450 778 Q1538 760 1540 600 Z"/>
      <rect x="1442" y="776" width="16" height="70"/>
      <ellipse cx="1450" cy="852" rx="78" ry="18"/>
      <ellipse cx="1665" cy="842" rx="125" ry="46"/>
    </g>
    <path d="M1362 604 Q1364 758 1450 776 Q1536 758 1538 604" fill="none" stroke="#ffb067" stroke-width="3" opacity="0.55"/>
    <path d="M1548 828 Q1665 772 1782 828" fill="none" stroke="#ffb067" stroke-width="3" opacity="0.4"/>
    <path d="M1600 812 l30 22 M1660 802 l30 26 M1720 812 l26 22" stroke="#ffb067" stroke-width="3" opacity="0.25"/>
    ${finish}`,

  "cena-trigo-uvas": () => {
    const r = rng(7)
    let stalks = ""
    for (let i = 0; i < 9; i++)
      stalks += wheat(40 + i * 34 + r() * 20, 1100, 330 + r() * 180, 60 + r() * 80, "#c99a4a", 0.42 + r() * 0.2)
    let grapes = ""
    const g = rng(11)
    const widths = [4, 5, 5, 4, 4, 3, 2, 1]
    widths.forEach((n, row) => {
      for (let k = 0; k < n; k++) {
        const cx = 1700 + (k - (n - 1) / 2) * 40 + (g() - 0.5) * 10 + row * 4
        const cy = 760 + row * 34 + (g() - 0.5) * 8
        grapes += `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${(21 + g() * 4).toFixed(0)}" fill="#4d1c3d" opacity="${(0.75 + g() * 0.2).toFixed(2)}"/><circle cx="${(cx - 7).toFixed(0)}" cy="${(cy - 8).toFixed(0)}" r="6" fill="#c58ab0" opacity="0.18"/>`
      }
    })
    return `
    <defs>${defs}${radial("bg", [[0, "#3a1530"], [1, "#0b0409"]], "50%", "45%", "80%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(250, 900, 360, "#d2a04e", 0.22)}
    ${glow(1760, 820, 360, "#8a3a70", 0.3)}
    ${stalks}
    <path d="M1712 744 C1650 690 1600 700 1560 650 C1625 640 1700 660 1740 735 Z" fill="#33502a" opacity="0.6"/>
    <path d="M1712 744 C1716 712 1730 690 1752 672" stroke="#5a3d22" stroke-width="6" fill="none" opacity="0.7"/>
    ${grapes}
    ${finish}`
  },

  // The offering
  "ofrenda-trigo-dorado": () => {
    const r = rng(21)
    let back = ""
    for (let i = 0; i < 160; i++)
      back += wheat(-40 + r() * (W + 80), H + 30, 160 + r() * 140, -30 + r() * 60, "#6b4214", 0.55)
    let field = ""
    for (let i = 0; i < 110; i++)
      field += wheat(-40 + r() * (W + 80), H + 60, 230 + r() * 230, -40 + r() * 80, i % 3 ? "#160d04" : "#22150a", 1)
    field = `<g filter="url(#soft)">${back}</g>${field}`
    return `
    <defs>${defs}${linear("sky", [[0, "#140d05"], [0.55, "#3d2508"], [0.82, "#a8681e"], [1, "#e2a24a"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 900, 420, "#ffcf6b", 0.45)}
    ${glow(960, 930, 140, "#fff0c0", 0.5, "blur60")}
    ${field}
    ${finish}`
  },

  "ofrenda-semilla": () => `
    <defs>${defs}${linear("bg", [[0, "#04120f"], [1, "#0f2d25"]])}${linear("soil", [[0, "#0a1a14"], [1, "#020806"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(960, 860, 300, "#9ddc4c", 0.22)}
    ${bokeh(5, 16, [200, 200, 1720, 760], ["#b7eb76", "#73d9ed", "#e8ffd0"])}
    <path d="M0 930 Q480 880 960 905 T1920 915 V1080 H0 Z" fill="url(#soil)"/>
    <path d="M960 905 C958 860 962 820 960 770" stroke="#8cc96a" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M960 800 C915 760 860 770 838 742 C880 732 935 745 960 800 Z" fill="#7ab95d"/>
    <path d="M961 785 C1000 735 1060 735 1086 705 C1040 700 985 725 961 785 Z" fill="#9ad271"/>
    <ellipse cx="960" cy="912" rx="30" ry="9" fill="#2a1a0c"/>
    ${finish}`,

  // The sermon, the Word
  "palabra-libro-luz": () => {
    let rays = ""
    for (let i = -6; i <= 6; i++)
      rays += `<path d="M960 880 L${960 + i * 170 - 70} -40 L${960 + i * 170 + 70} -40 Z" fill="url(#ray)" opacity="${(0.12 - Math.abs(i) * 0.012).toFixed(3)}"/>`
    return `
    <defs>${defs}${linear("bg", [[0, "#050a18"], [1, "#132447"]])}${linear("ray", [[0, "#cfe0ff", 0], [1, "#cfe0ff", 1]], 0, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <g filter="url(#blur20)">${rays}</g>
    ${glow(960, 860, 300, "#9fb7ff", 0.35)}
    <path d="M560 930 Q760 860 960 900 Q1160 860 1360 930 L1360 960 Q1160 900 960 940 Q760 900 560 960 Z" fill="#070c1a"/>
    <path d="M560 930 Q760 860 960 900 Q1160 860 1360 930" fill="none" stroke="#b9cbff" stroke-width="3" opacity="0.5"/>
    <path d="M960 900 L960 940" stroke="#b9cbff" stroke-width="2" opacity="0.4"/>
    <rect x="0" y="955" width="${W}" height="${H - 955}" fill="#03060e"/>
    ${finish}`
  },

  "palabra-lampara": () => `
    <defs>${defs}${linear("bg", [[0, "#0d0b16"], [1, "#05040a"]], 1, 0)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(462, 640, 460, "#ff9a3c", 0.32)}
    ${glow(462, 680, 90, "#ffd27a", 0.7, "blur60")}
    <path d="M454 718 C434 686 448 654 462 628 C476 654 490 686 470 718 Z" fill="#ffe2a0"/>
    <path d="M458 715 C450 698 456 684 462 672 C468 684 473 698 466 715 Z" fill="#fff6d8"/>
    <path d="M170 772 C170 728 250 706 330 712 C380 716 420 724 452 716 L470 726 C440 752 400 770 350 784 C280 804 170 808 170 772 Z" fill="#0a0604"/>
    <ellipse cx="300" cy="712" rx="36" ry="9" fill="#140b06"/>
    <path d="M176 760 C130 760 122 712 160 716" stroke="#0a0604" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="M250 812 L370 812 L350 790 L270 790 Z" fill="#0a0604"/>
    <path d="M200 726 C250 708 330 708 452 716" stroke="#ffb067" stroke-width="3" fill="none" opacity="0.45"/>
    <rect x="0" y="820" width="${W}" height="${H - 820}" fill="#040205"/>
    <rect x="0" y="818" width="760" height="3" fill="#ff9a50" opacity="0.15"/>
    ${finish}`,

  // Welcome
  "bienvenida-amanecer": () => `
    <defs>${defs}${linear("sky", [[0, "#160d2a"], [0.45, "#4a2440"], [0.72, "#b5583f"], [0.86, "#f09a55"], [1, "#f6c27a"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 800, 380, "#ffd08a", 0.55)}
    <circle cx="960" cy="820" r="95" fill="#ffe6b0" opacity="0.9" filter="url(#blur20)"/>
    <path d="M0 860 Q260 760 520 820 T1040 800 T1500 790 T1920 830 V1080 H0 Z" fill="#3a2036"/>
    <path d="M0 920 Q320 850 700 900 T1400 880 T1920 910 V1080 H0 Z" fill="#241426"/>
    <path d="M0 990 Q420 940 900 975 T1920 980 V1080 H0 Z" fill="#120a15"/>
    ${finish}`,

  "bienvenida-puerta": () => `
    <defs>${defs}${linear("bg", [[0, "#0d0b12"], [1, "#050407"]])}${linear("door", [[0, "#ffd99a"], [1, "#d1873f"]])}${linear("spill", [[0, "#ffc778", 0.45], [1, "#ffc778", 0]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1430, 600, 380, "#ffb35a", 0.3)}
    <rect x="1310" y="250" width="240" height="640" fill="url(#door)"/>
    <path d="M1310 250 L1250 210 L1250 930 L1310 890 Z" fill="#1a120a"/>
    <path d="M1310 890 L1550 890 L1900 1080 L1080 1080 Z" fill="url(#spill)" filter="url(#blur20)"/>
    <rect x="1300" y="240" width="260" height="660" fill="none" stroke="#2a1c10" stroke-width="18"/>
    ${finish}`,

  // Prayer
  "oracion-vela": () => `
    <defs>${defs}${radial("bg", [[0, "#2b1c3f"], [1, "#07050c"]], "50%", "70%", "75%")}${linear("wax", [[0, "#e9dcc4"], [1, "#8d7c63"]], 1, 0)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(960, 800, 420, "#ff9d42", 0.3)}
    ${glow(960, 820, 120, "#ffd889", 0.65, "blur60")}
    <rect x="928" y="870" width="64" height="230" rx="6" fill="url(#wax)"/>
    <path d="M948 868 C928 830 942 788 960 760 C978 788 992 830 972 868 Z" fill="#ffd27a"/>
    <path d="M953 866 C944 842 951 818 960 800 C969 818 976 842 967 866 Z" fill="#fff4d6"/>
    <path d="M960 870 L960 856" stroke="#2a1a10" stroke-width="3"/>
    ${finish}`,

  "oracion-estrellas": () => {
    const r = rng(31)
    let stars = ""
    for (let i = 0; i < 420; i++) {
      const s = r()
      stars += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 820).toFixed(0)}" r="${(0.6 + s * s * 2.4).toFixed(1)}" fill="#fff" opacity="${(0.25 + r() * 0.7).toFixed(2)}"/>`
    }
    return `
    <defs>${defs}${linear("sky", [[0, "#03040d"], [0.7, "#141238"], [1, "#2c2350"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <path d="M-100 700 Q700 200 2020 80" stroke="#7d86d6" stroke-width="220" fill="none" opacity="0.12" filter="url(#blur60)"/>
    ${stars}
    ${(() => {
      const m = rng(37)
      let y = 860
      let d = `M0 ${y}`
      for (let x = 40; x <= W; x += 40) {
        y = Math.max(720, Math.min(930, y + (m() - 0.5) * 70))
        d += ` L${x} ${y.toFixed(0)}`
      }
      return `<path d="${d} V1080 H0 Z" fill="#06060f"/>`
    })()}
    ${finish}`
  },

  // Notices
  "anuncios-geometrico": () => `
    <defs>${defs}${linear("bg", [[0, "#2a2163"], [1, "#120d2c"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(300, 220, 380, "#715de3", 0.55)}
    ${glow(1700, 900, 420, "#3cc2de", 0.28)}
    ${glow(1600, 180, 220, "#ff8730", 0.22)}
    <g fill="none" stroke="#baaef3" stroke-width="3" opacity="0.18">
      <rect x="1380" y="120" width="420" height="420" rx="90" transform="rotate(14 1590 330)"/>
      <rect x="1460" y="200" width="420" height="420" rx="90" transform="rotate(26 1670 410)"/>
      <circle cx="220" cy="900" r="180"/>
      <circle cx="220" cy="900" r="260"/>
    </g>
    ${finish}`,

  "anuncios-lineas": () => {
    let lines = ""
    for (let i = 0; i < 22; i++) {
      const y = 620 + i * 18
      lines += `<path d="M-50 ${y} C 400 ${y - 180 + i * 6}, 900 ${y + 160 - i * 4}, 1350 ${y - 60} S 1800 ${y - 200 + i * 5}, 1980 ${y - 120}" stroke="#73d9ed" stroke-width="2" fill="none" opacity="${(0.06 + i * 0.008).toFixed(3)}"/>`
    }
    return `
    <defs>${defs}${linear("bg", [[0, "#071820"], [1, "#0f3140"]], 0.6, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 700, 420, "#1fa6c4", 0.25)}
    ${lines}
    ${finish}`
  },

  // Farewell
  "despedida-atardecer": () => `
    <defs>${defs}${linear("sky", [[0, "#1d0f2b"], [0.5, "#5a2541"], [0.78, "#c25a3b"], [1, "#f2a253"]])}${linear("sea", [[0, "#3a1c2c"], [1, "#0b0610"]])}${linear("streak", [[0, "#ffd08a", 0.7], [1, "#ffd08a", 0]])}</defs>
    <rect width="${W}" height="720" fill="url(#sky)"/>
    ${glow(960, 700, 360, "#ffc070", 0.55)}
    <circle cx="960" cy="720" r="110" fill="#ffe3a8" opacity="0.92"/>
    <rect x="0" y="720" width="${W}" height="${H - 720}" fill="url(#sea)"/>
    <path d="M880 722 L1040 722 L1120 1080 L800 1080 Z" fill="url(#streak)" opacity="0.5" filter="url(#blur20)"/>
    <g stroke="#ffd59a" stroke-width="3" opacity="0.35">
      <path d="M900 760 h120 M880 800 h160 M860 850 h200 M840 910 h240"/>
    </g>
    ${finish}`,

  "despedida-camino": () => `
    <defs>${defs}${linear("sky", [[0, "#0f1530"], [0.6, "#3b3058"], [1, "#a06070"]])}${linear("road", [[0, "#6a5060"], [1, "#1a1218"]])}</defs>
    <rect width="${W}" height="740" fill="url(#sky)"/>
    ${glow(960, 720, 320, "#f0a070", 0.35)}
    <path d="M0 700 Q480 650 960 720 T1920 690 V1080 H0 Z" fill="#120c14"/>
    <path d="M948 722 L972 722 L1420 1080 L500 1080 Z" fill="url(#road)"/>
    <path d="M960 740 L960 1080" stroke="#f0d7a0" stroke-width="6" stroke-dasharray="40 50" opacity="0.35"/>
    ${finish}`,

  // A reading
  "lectura-pergamino": () => `
    <defs>${defs}
      <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.004" numOctaves="4" seed="4"/><feColorMatrix type="matrix" values="0 0 0 0 0.42  0 0 0 0 0.30  0 0 0 0 0.17  0 0 0 0.28 0"/></filter>
    </defs>
    <rect width="${W}" height="${H}" fill="#140f0a"/>
    <rect width="${W}" height="${H}" filter="url(#paper)"/>
    ${glow(960, 540, 600, "#6b4a2a", 0.25)}
    ${finish}`,

  // For any screen
  "general-suave": () => `
    <defs>${defs}${linear("bg", [[0, "#1c1832"], [1, "#0c0a17"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 300, 500, "#4e37bc", 0.35)}
    ${glow(300, 900, 420, "#1d6b86", 0.25)}
    ${finish}`,
}

// ------------------------------------------------------------ light scenes
// For dark text: luminous and calm in the middle, the subject in soft ink at
// an edge. The app knows them as light (app/utils/culto/backgrounds.ts).

const finishLight = `<rect width="${W}" height="${H}" fill="url(#vignetteLight)"/><rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.6"/>`
const defsLight = `${defs}
  <radialGradient id="vignetteLight" cx="50%" cy="50%" r="80%">
    <stop offset="60%" stop-color="#5a4a30" stop-opacity="0"/>
    <stop offset="100%" stop-color="#5a4a30" stop-opacity="0.16"/>
  </radialGradient>`

Object.assign(SCENES, {
  "claro-cena-lino": () => `
    <defs>${defsLight}${linear("bg", [[0, "#fbf6ec"], [1, "#efe3cc"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 300, 420, "#ffffff", 0.7)}
    <g fill="none" stroke="#9c7440" stroke-width="5" opacity="0.7" stroke-linecap="round">
      <path d="M1480 650 Q1482 790 1560 806 Q1638 790 1640 650 Z"/>
      <path d="M1560 806 V880 M1490 892 Q1560 872 1630 892"/>
      <ellipse cx="1760" cy="870" rx="115" ry="42"/>
      <path d="M1690 858 l26 18 M1745 850 l28 22 M1800 858 l24 18"/>
    </g>
    <rect x="0" y="928" width="${W}" height="${H - 928}" fill="#e6d6b8" opacity="0.6"/>
    ${finishLight}`,

  "claro-ofrenda-trigal": () => {
    const r = rng(41)
    let field = ""
    for (let i = 0; i < 130; i++)
      field += wheat(-40 + r() * (W + 80), H + 60, 200 + r() * 220, -40 + r() * 80, i % 3 ? "#d9b06a" : "#c99a4f", 0.75)
    return `
    <defs>${defsLight}${linear("sky", [[0, "#fdfaf2"], [0.7, "#f8ecd2"], [1, "#f1d9a6"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 760, 420, "#fff6dc", 0.8)}
    ${field}
    ${finishLight}`
  },

  "claro-palabra-pagina": () => `
    <defs>${defsLight}
      <filter id="paperLight"><feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves="4" seed="9"/><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.3  0 0 0 0.12 0"/></filter>
    </defs>
    <rect width="${W}" height="${H}" fill="#f7f1e4"/>
    <rect width="${W}" height="${H}" filter="url(#paperLight)"/>
    <path d="M560 960 Q760 900 960 935 Q1160 900 1360 960" fill="none" stroke="#8c6c3e" stroke-width="5" opacity="0.7"/>
    <path d="M960 935 L960 975" stroke="#8c6c3e" stroke-width="4" opacity="0.6"/>
    <path d="M600 990 Q780 940 960 970 Q1140 940 1320 990" fill="none" stroke="#8c6c3e" stroke-width="4" opacity="0.5"/>
    ${finishLight}`,

  "claro-bienvenida-manana": () => `
    <defs>${defsLight}${linear("sky", [[0, "#eef4fb"], [0.6, "#fbefe4"], [1, "#fde2c8"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(1450, 760, 360, "#fff3d6", 0.9)}
    <path d="M0 880 Q300 800 620 850 T1280 830 T1920 860 V1080 H0 Z" fill="#e6d3e6" opacity="0.8"/>
    <path d="M0 950 Q420 890 880 930 T1920 940 V1080 H0 Z" fill="#d9c2dc" opacity="0.8"/>
    <path d="M0 1010 Q520 975 1000 1000 T1920 1005 V1080 H0 Z" fill="#cbb1d0"/>
    ${finishLight}`,

  "claro-oracion-nubes": () => `
    <defs>${defsLight}${linear("sky", [[0, "#f1eefb"], [1, "#e4ddf5"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(380, 260, 260, "#ffffff", 0.9, "blur60")}
    ${glow(620, 300, 220, "#ffffff", 0.8, "blur60")}
    ${glow(1500, 860, 300, "#ffffff", 0.9, "blur60")}
    ${glow(1760, 820, 220, "#ffffff", 0.8, "blur60")}
    ${glow(960, 120, 300, "#fff4dc", 0.6)}
    ${finishLight}`,

  "claro-anuncios-formas": () => `
    <defs>${defsLight}${linear("bg", [[0, "#ffffff"], [1, "#f4f2fe"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(260, 200, 300, "#d7cff9", 0.8)}
    ${glow(1700, 920, 340, "#d5f4fa", 0.9)}
    ${glow(1650, 160, 200, "#ffe9d4", 0.9)}
    <g fill="none" stroke="#9583ea" stroke-width="3" opacity="0.25">
      <rect x="1400" y="120" width="380" height="380" rx="80" transform="rotate(14 1590 310)"/>
      <circle cx="220" cy="900" r="170"/>
    </g>
    ${finishLight}`,

  "claro-despedida-mar": () => `
    <defs>${defsLight}${linear("sky", [[0, "#fbf3ee"], [0.6, "#fbe2d2"], [1, "#f7cdb3"]])}${linear("sea", [[0, "#dfe8f0"], [1, "#cfdbe6"]])}</defs>
    <rect width="${W}" height="740" fill="url(#sky)"/>
    ${glow(960, 720, 300, "#fff1d8", 0.9)}
    <circle cx="960" cy="740" r="90" fill="#fff3dd" opacity="0.95"/>
    <rect x="0" y="740" width="${W}" height="${H - 740}" fill="url(#sea)"/>
    <g stroke="#ffffff" stroke-width="3" opacity="0.7"><path d="M880 780 h160 M860 830 h200 M840 890 h240"/></g>
    ${finishLight}`,

  "claro-suave": () => `
    <defs>${defsLight}${linear("bg", [[0, "#fbfaf7"], [1, "#f1efe8"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 260, 420, "#efe8ff", 0.8)}
    ${glow(300, 900, 380, "#e6f4f6", 0.8)}
    ${finishLight}`,

  // A second light one for each moment, pairing the dark gallery.
  "claro-cena-trigo-uvas": () => {
    const r = rng(43)
    let stalks = ""
    for (let i = 0; i < 9; i++)
      stalks += wheat(40 + i * 34 + r() * 20, 1100, 330 + r() * 180, 60 + r() * 80, "#c9a265", 0.5 + r() * 0.2)
    let grapes = ""
    const g = rng(47)
    const widths = [4, 5, 5, 4, 4, 3, 2, 1]
    widths.forEach((n, row) => {
      for (let k = 0; k < n; k++) {
        const cx = 1700 + (k - (n - 1) / 2) * 40 + (g() - 0.5) * 10 + row * 4
        const cy = 760 + row * 34 + (g() - 0.5) * 8
        grapes += `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${(21 + g() * 4).toFixed(0)}" fill="#b58aa8" opacity="${(0.45 + g() * 0.2).toFixed(2)}" stroke="#8d5f80" stroke-width="2" stroke-opacity="0.35"/>`
      }
    })
    return `
    <defs>${defsLight}${linear("bg", [[0, "#fbf7f2"], [1, "#f1e6ee"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(960, 420, 460, "#ffffff", 0.8)}
    ${glow(1760, 820, 320, "#f0d6e6", 0.7)}
    ${stalks}
    <path d="M1712 744 C1650 690 1600 700 1560 650 C1625 640 1700 660 1740 735 Z" fill="#a9c49a" opacity="0.7"/>
    <path d="M1712 744 C1716 712 1730 690 1752 672" stroke="#a88a6a" stroke-width="6" fill="none" opacity="0.7"/>
    ${grapes}
    ${finishLight}`
  },

  "claro-ofrenda-brote": () => `
    <defs>${defsLight}${linear("bg", [[0, "#f6fbf3"], [1, "#e6f2e0"]])}${linear("soil", [[0, "#e4d7c2"], [1, "#d6c6aa"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(960, 820, 320, "#ffffff", 0.9)}
    ${bokeh(53, 14, [200, 200, 1720, 760], ["#cfeab0", "#c6eef5", "#ffffff"])}
    <path d="M0 930 Q480 880 960 905 T1920 915 V1080 H0 Z" fill="url(#soil)"/>
    <path d="M960 905 C958 860 962 820 960 770" stroke="#7fae63" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M960 800 C915 760 860 770 838 742 C880 732 935 745 960 800 Z" fill="#8fc172"/>
    <path d="M961 785 C1000 735 1060 735 1086 705 C1040 700 985 725 961 785 Z" fill="#a6d388"/>
    <ellipse cx="960" cy="912" rx="30" ry="9" fill="#b8a080" opacity="0.7"/>
    ${finishLight}`,

  "claro-palabra-lampara": () => `
    <defs>${defsLight}${linear("bg", [[0, "#fbf6ea"], [1, "#f3e8d2"]], 1, 0)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(462, 640, 420, "#ffe2b0", 0.8)}
    ${glow(462, 680, 90, "#ffd27a", 0.6, "blur60")}
    <path d="M454 718 C434 686 448 654 462 628 C476 654 490 686 470 718 Z" fill="#f4b45a"/>
    <path d="M458 715 C450 698 456 684 462 672 C468 684 473 698 466 715 Z" fill="#ffe6b0"/>
    <g fill="none" stroke="#9c7440" stroke-width="5" opacity="0.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M170 772 C170 728 250 706 330 712 C380 716 420 724 452 716 L470 726 C440 752 400 770 350 784 C280 804 170 808 170 772 Z"/>
      <path d="M176 760 C130 760 122 712 160 716"/>
      <path d="M250 812 L370 812 L350 790 L270 790 Z"/>
    </g>
    <rect x="0" y="830" width="${W}" height="${H - 830}" fill="#eadcc0" opacity="0.55"/>
    ${finishLight}`,

  "claro-lectura-rollo": () => `
    <defs>${defsLight}
      <filter id="paperRoll"><feTurbulence type="fractalNoise" baseFrequency="0.005" numOctaves="4" seed="12"/><feColorMatrix type="matrix" values="0 0 0 0 0.6  0 0 0 0 0.48  0 0 0 0 0.3  0 0 0 0.14 0"/></filter>
      ${linear("rod", [[0, "#d9c29a"], [0.5, "#f3e6cc"], [1, "#c9ae80"]], 1, 0)}
    </defs>
    <rect width="${W}" height="${H}" fill="#f6eedc"/>
    <rect width="${W}" height="${H}" filter="url(#paperRoll)"/>
    ${glow(960, 540, 560, "#fffaf0", 0.7)}
    <rect x="40" y="0" width="70" height="${H}" fill="url(#rod)" opacity="0.8"/>
    <rect x="${W - 110}" y="0" width="70" height="${H}" fill="url(#rod)" opacity="0.8"/>
    <path d="M110 0 V${H} M${W - 110} 0 V${H}" stroke="#a88a5c" stroke-width="3" opacity="0.4"/>
    ${finishLight}`,

  "claro-bienvenida-puerta": () => `
    <defs>${defsLight}${linear("bg", [[0, "#f7f3ee"], [1, "#ece4da"]])}${linear("door", [[0, "#fffaf0"], [1, "#ffe7c2"]])}${linear("spill", [[0, "#ffe2b0", 0.7], [1, "#ffe2b0", 0]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1430, 600, 380, "#fff1d6", 0.9)}
    <rect x="1310" y="250" width="240" height="640" fill="url(#door)"/>
    <path d="M1310 250 L1250 210 L1250 930 L1310 890 Z" fill="#d9c8b2" opacity="0.8"/>
    <path d="M1310 890 L1550 890 L1900 1080 L1080 1080 Z" fill="url(#spill)" filter="url(#blur20)"/>
    <rect x="1300" y="240" width="260" height="660" fill="none" stroke="#a88a6a" stroke-width="10" opacity="0.6"/>
    ${finishLight}`,

  "claro-oracion-vela": () => `
    <defs>${defsLight}${radial("bg", [[0, "#fbf6ef"], [1, "#ebe4f3"]], "50%", "70%", "75%")}${linear("wax", [[0, "#ffffff"], [1, "#e6dccb"]], 1, 0)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(960, 800, 380, "#ffe7c0", 0.8)}
    ${glow(960, 820, 110, "#ffd889", 0.5, "blur60")}
    <rect x="928" y="870" width="64" height="230" rx="6" fill="url(#wax)" stroke="#bba98c" stroke-width="3"/>
    <path d="M948 868 C928 830 942 788 960 760 C978 788 992 830 972 868 Z" fill="#f6b44e"/>
    <path d="M953 866 C944 842 951 818 960 800 C969 818 976 842 967 866 Z" fill="#ffe3a6"/>
    <path d="M960 870 L960 856" stroke="#6a5240" stroke-width="3"/>
    ${finishLight}`,

  "claro-anuncios-lineas": () => {
    let lines = ""
    for (let i = 0; i < 22; i++) {
      const y = 620 + i * 18
      lines += `<path d="M-50 ${y} C 400 ${y - 180 + i * 6}, 900 ${y + 160 - i * 4}, 1350 ${y - 60} S 1800 ${y - 200 + i * 5}, 1980 ${y - 120}" stroke="#2aa3bf" stroke-width="2" fill="none" opacity="${(0.08 + i * 0.01).toFixed(3)}"/>`
    }
    return `
    <defs>${defsLight}${linear("bg", [[0, "#ffffff"], [1, "#e9f6f9"]], 0.6, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 700, 420, "#cdeef5", 0.8)}
    ${lines}
    ${finishLight}`
  },

  "claro-despedida-camino": () => `
    <defs>${defsLight}${linear("sky", [[0, "#eef2fa"], [0.6, "#f6ecf0"], [1, "#fbe3d6"]])}${linear("road", [[0, "#efe2d6"], [1, "#dccab8"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 720, 320, "#fff1dc", 0.9)}
    <path d="M0 700 Q480 650 960 720 T1920 690 V1080 H0 Z" fill="#dbe5d2"/>
    <path d="M948 722 L972 722 L1420 1080 L500 1080 Z" fill="url(#road)"/>
    <path d="M960 740 L960 1080" stroke="#ffffff" stroke-width="6" stroke-dasharray="40 50" opacity="0.8"/>
    ${finishLight}`,
})

// ------------------------------------------------------------ more pieces

/** A rough ridge from left to right, closed down to the bottom. */
function ridge(seed, baseY, amp, step = 60, color = "#000", opacity = 1) {
  const r = rng(seed)
  let y = baseY
  let d = `M-20 ${y}`
  for (let x = step - 20; x <= W + step; x += step) {
    y = Math.max(baseY - amp, Math.min(baseY + amp * 0.4, y + (r() - 0.5) * amp * 0.9))
    d += ` L${x} ${y.toFixed(0)}`
  }
  return `<path d="${d} L${W + 40} ${H + 20} L-20 ${H + 20} Z" fill="${color}" opacity="${opacity}"/>`
}

/** A smooth hill line through the given heights, closed down to the bottom. */
function hills(points, color, opacity = 1) {
  const step = (W + 200) / (points.length - 1)
  let d = `M-100 ${points[0]}`
  for (let i = 1; i < points.length; i++) {
    const x0 = -100 + (i - 1) * step
    const x1 = -100 + i * step
    d += ` C${(x0 + step / 2).toFixed(0)} ${points[i - 1]} ${(x1 - step / 2).toFixed(0)} ${points[i]} ${x1.toFixed(0)} ${points[i]}`
  }
  return `<path d="${d} L${W + 100} ${H + 20} L-100 ${H + 20} Z" fill="${color}" opacity="${opacity}"/>`
}

/** Beams of light that fan out downward from a point (above the picture). */
function beams(cx, cy, n, spread, length, color, opacity, width = 70) {
  let out = ""
  for (let i = 0; i < n; i++) {
    const a = (90 - spread / 2 + (spread * i) / Math.max(1, n - 1)) * Math.PI / 180
    const ex = cx + Math.cos(a) * length
    const ey = cy + Math.sin(a) * length
    const px = -Math.sin(a) * width
    const py = Math.cos(a) * width
    out += `<path d="M${cx} ${cy} L${(ex + px).toFixed(0)} ${(ey + py).toFixed(0)} L${(ex - px).toFixed(0)} ${(ey - py).toFixed(0)} Z" fill="${color}" opacity="${(opacity * (0.6 + 0.4 * Math.sin((i + 1) * 1.7) ** 2)).toFixed(3)}"/>`
  }
  return `<g filter="url(#blur20)">${out}</g>`
}

/** A pine tree. */
function pine(x, baseY, h, color, opacity = 1) {
  const w = h * 0.36
  let d = ""
  for (let k = 0; k < 4; k++) {
    const top = baseY - h + k * h * 0.2
    const bottom = top + h * 0.38
    const half = w * (0.45 + k * 0.18)
    d += `M${x} ${top.toFixed(0)} L${(x + half).toFixed(0)} ${bottom.toFixed(0)} L${(x - half).toFixed(0)} ${bottom.toFixed(0)} Z `
  }
  return `<path d="${d}" fill="${color}" opacity="${opacity}"/><rect x="${x - h * 0.02}" y="${baseY - h * 0.12}" width="${h * 0.04}" height="${h * 0.14}" fill="${color}" opacity="${opacity}"/>`
}

/** A branch with leaves (olive, vine): a curved stem and pointed leaves along it. */
function branch(seed, x0, y0, x1, y1, bend, n, leaf, color, opacity = 1, stroke = 4) {
  const r = rng(seed)
  const cx = (x0 + x1) / 2 + bend[0]
  const cy = (y0 + y1) / 2 + bend[1]
  let out = `<path d="M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round"/>`
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1)
    const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1
    const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1
    const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx)
    const dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy)
    const along = Math.atan2(dy, dx) * 180 / Math.PI
    const side = i % 2 ? 1 : -1
    const angle = along + side * (35 + r() * 20)
    const len = leaf * (0.75 + r() * 0.4)
    out += `<path d="M0 0 C${(len * 0.3).toFixed(0)} ${(-len * 0.22).toFixed(0)} ${(len * 0.75).toFixed(0)} ${(-len * 0.18).toFixed(0)} ${len.toFixed(0)} 0 C${(len * 0.75).toFixed(0)} ${(len * 0.18).toFixed(0)} ${(len * 0.3).toFixed(0)} ${(len * 0.22).toFixed(0)} 0 0 Z" transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${angle.toFixed(0)})" fill="${color}"/>`
  }
  return `<g opacity="${opacity}">${out}</g>`
}

/** A bunch of grapes hanging from (x, y). */
function grapes(seed, x, y, size, color, shine, opacity = 1) {
  const g = rng(seed)
  let out = ""
  ;[4, 5, 4, 4, 3, 2, 1].forEach((n, row) => {
    for (let k = 0; k < n; k++) {
      const cx = x + (k - (n - 1) / 2) * size * 1.9 + (g() - 0.5) * size * 0.4
      const cy = y + row * size * 1.6 + (g() - 0.5) * size * 0.3
      out += `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${(size * (0.95 + g() * 0.2)).toFixed(0)}" fill="${color}"/>`
      if (shine)
        out += `<circle cx="${(cx - size * 0.3).toFixed(0)}" cy="${(cy - size * 0.35).toFixed(0)}" r="${(size * 0.28).toFixed(0)}" fill="${shine}" opacity="0.22"/>`
    }
  })
  return `<g opacity="${opacity}">${out}</g>`
}

/** A dove in flight, its beak toward the right; (x, y) its body, s its scale. */
function dove(x, y, s, color, opacity = 1, flip = false) {
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})" opacity="${opacity}" fill="${color}">
    <path d="M-120 10 C-90 -6 -40 -14 10 -8 C40 -20 62 -24 80 -18 C92 -14 100 -8 104 -2 L120 2 L102 6 C96 18 80 26 60 28 C20 40 -30 36 -70 26 L-130 44 L-112 18 Z"/>
    <path d="M-30 -6 C-40 -70 -10 -140 60 -190 C50 -130 40 -70 30 -10 Z"/>
    <path d="M-10 -8 C-60 -50 -110 -80 -170 -90 C-120 -50 -80 -20 -40 0 Z" opacity="0.75"/>
  </g>`
}

/** An anchor; (x, y) the ring at the top, h its height. */
function anchor(x, y, h, color, opacity = 1, width = 14) {
  const s = h / 400
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${opacity}" fill="none" stroke="${color}" stroke-width="${width / s}" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="0" cy="0" r="30"/>
    <path d="M0 30 V390 M-90 90 H90"/>
    <path d="M-170 270 C-150 360 -80 395 0 395 C80 395 150 360 170 270"/>
    <path d="M-170 270 L-205 300 M-170 270 L-150 312 M170 270 L205 300 M170 270 L150 312"/>
  </g>`
}

/** A sheep looking left; (x, y) the middle of its body. */
function sheep(seed, x, y, s, wool, face, opacity = 1) {
  const r = rng(seed)
  let puffs = ""
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    puffs += `<circle cx="${(Math.cos(a) * 70 + (r() - 0.5) * 10).toFixed(0)}" cy="${(Math.sin(a) * 40 + (r() - 0.5) * 8).toFixed(0)}" r="${(28 + r() * 8).toFixed(0)}"/>`
  }
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${opacity}">
    <g fill="${face}"><rect x="-50" y="30" width="12" height="62" rx="5"/><rect x="-20" y="34" width="12" height="60" rx="5"/><rect x="25" y="34" width="12" height="60" rx="5"/><rect x="52" y="30" width="12" height="62" rx="5"/></g>
    <g fill="${wool}"><ellipse cx="0" cy="0" rx="80" ry="48"/>${puffs}</g>
    <ellipse cx="-104" cy="-22" rx="26" ry="36" transform="rotate(28 -104 -22)" fill="${face}"/>
    <ellipse cx="-86" cy="-48" rx="16" ry="7" transform="rotate(-20 -86 -48)" fill="${face}"/>
  </g>`
}

/** A cross; (x, y) where the beams meet, h its height. */
function cross(x, y, h, color, opacity = 1) {
  const w = h * 0.065
  return `<g fill="${color}" opacity="${opacity}"><rect x="${x - w / 2}" y="${y - h * 0.28}" width="${w}" height="${h}"/><rect x="${x - h * 0.3}" y="${y - w / 2}" width="${h * 0.6}" height="${w}"/></g>`
}

/** Furrows in perspective toward a point on the horizon. */
function furrows(vx, vy, n, color, opacity, width = 3) {
  let out = ""
  for (let i = 0; i <= n; i++) {
    const x = -600 + (i * (W + 1200)) / n
    out += `<path d="M${vx} ${vy} L${x.toFixed(0)} ${H + 20}" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`
  }
  return out
}

/** Stars over the upper part. */
function stars(seed, n, bottom, color = "#fff") {
  const r = rng(seed)
  let out = ""
  for (let i = 0; i < n; i++) {
    const s = r()
    out += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * bottom).toFixed(0)}" r="${(0.6 + s * s * 2.2).toFixed(1)}" fill="${color}" opacity="${(0.2 + r() * 0.7).toFixed(2)}"/>`
  }
  return out
}

// ------------------------------------------------------------ more scenes, dark

Object.assign(SCENES, {
  "bienvenida-ventana": () => `
    <defs>${defs}${linear("bg", [[0, "#120d0a"], [1, "#060404"]], 1, 1)}${linear("beam", [[0, "#ffd9a0", 0.55], [1, "#ffd9a0", 0]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <path d="M1560 120 L1820 120 L1400 1080 L760 1080 Z" fill="url(#beam)" filter="url(#blur60)" opacity="0.5"/>
    ${glow(1690, 300, 260, "#ffcf87", 0.35)}
    <g fill="#ffe3b0" opacity="0.85">
      <rect x="1580" y="140" width="100" height="160"/><rect x="1700" y="140" width="100" height="160"/>
      <rect x="1580" y="320" width="100" height="160"/><rect x="1700" y="320" width="100" height="160"/>
    </g>
    <path d="M1580 140 Q1690 40 1800 140" fill="#ffe3b0" opacity="0.7"/>
    ${bokeh(51, 22, [900, 300, 1700, 1000], ["#ffd59a", "#ffe9c8"])}
    ${finish}`,

  "general-ondas": () => {
    let lines = ""
    for (let i = 0; i < 34; i++) {
      const y = 760 + i * 9
      lines += `<path d="M-50 ${y} C 380 ${y - 160 + i * 4}, 820 ${y + 120 - i * 3}, 1240 ${y - 40} S 1760 ${y - 170 + i * 3}, 1990 ${y - 90}" stroke="${i % 2 ? "#f0b25a" : "#d96a8a"}" stroke-width="2" fill="none" opacity="${(0.06 + i * 0.008).toFixed(3)}"/>`
    }
    return `
    <defs>${defs}${linear("bg", [[0, "#140c1c"], [1, "#07050c"]], 0.4, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 860, 420, "#c2507a", 0.25)}
    ${glow(380, 900, 360, "#d79a3a", 0.18)}
    ${lines}
    ${finish}`
  },

  "oracion-aurora": () => `
    <defs>${defs}${linear("sky", [[0, "#020611"], [0.75, "#08182a"], [1, "#0c2433"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${stars(61, 260, 700)}
    <path d="M-100 520 C 300 300, 700 640, 1100 380 S 1700 260, 2050 420" stroke="#3ee0a8" stroke-width="160" fill="none" opacity="0.16" filter="url(#blur60)"/>
    <path d="M-100 440 C 400 260, 800 520, 1200 320 S 1800 200, 2050 330" stroke="#6a7bff" stroke-width="120" fill="none" opacity="0.13" filter="url(#blur60)"/>
    ${ridge(63, 930, 90, 50, "#040a10")}
    ${finish}`,

  "cena-pan-partido": () => `
    <defs>${defs}${radial("bg", [[0, "#2b1a0e"], [1, "#080403"]], "75%", "70%", "80%")}${linear("table", [[0, "#1e0f07"], [1, "#070302"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 760, 380, "#e7a04c", 0.3)}
    <rect x="0" y="880" width="${W}" height="${H - 880}" fill="url(#table)"/>
    <g fill="#0b0503">
      <path d="M1290 880 C1290 790 1360 760 1450 770 L1470 880 Z"/>
      <path d="M1500 880 L1520 772 C1610 770 1680 800 1680 880 Z"/>
    </g>
    <g fill="none" stroke="#f0b46a" stroke-width="3" opacity="0.5">
      <path d="M1290 878 C1290 790 1360 760 1450 770"/><path d="M1520 772 C1610 770 1680 800 1680 878"/>
      <path d="M1340 810 q30 -14 60 -10 M1560 800 q36 -4 70 14"/>
    </g>
    <path d="M1450 770 l6 20 l-10 18 l14 20 l-8 22 l18 30 M1520 772 l-6 22 l10 16 l-12 22 l8 20 l-10 28" stroke="#f0b46a" stroke-width="2" fill="none" opacity="0.35"/>
    ${finish}`,

  "ofrenda-olivo": () => `
    <defs>${defs}${linear("bg", [[0, "#0b130c"], [1, "#030604"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1650, 260, 380, "#b9c96a", 0.2)}
    ${branch(71, 1960, 60, 1380, 420, [60, 120], 18, 90, "#5d7340", 0.95, 6)}
    ${branch(73, 1900, 260, 1560, 640, [-20, 80], 10, 74, "#4a5d33", 0.8, 5)}
    <g fill="#2b351c">${[[1500, 380], [1610, 330], [1700, 520], [1440, 450]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="20"/>`).join("")}</g>
    ${finish}`,

  "anuncios-puntos": () => {
    let dots = ""
    for (let y = 60; y < H; y += 48) {
      for (let x = 60; x < W; x += 48) {
        const d = Math.hypot(x - 1700, y - 200) / 900
        if (d < 1)
          dots += `<circle cx="${x}" cy="${y}" r="${(4 * (1 - d) + 1).toFixed(1)}" fill="#7fd1e8" opacity="${(0.5 * (1 - d)).toFixed(2)}"/>`
      }
    }
    return `
    <defs>${defs}${linear("bg", [[0, "#0a1420"], [1, "#05080f"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1700, 200, 360, "#2a8fb4", 0.3)}
    ${glow(220, 960, 300, "#7b4fd0", 0.2)}
    ${dots}
    ${finish}`
  },

  "despedida-montes": () => `
    <defs>${defs}${linear("sky", [[0, "#140f2a"], [0.5, "#3c2346"], [0.85, "#a24d52"], [1, "#e08a5a"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(560, 780, 300, "#ffb27a", 0.4)}
    ${ridge(81, 760, 160, 70, "#3a2140", 0.9)}
    ${ridge(83, 850, 130, 60, "#24152c")}
    ${ridge(85, 960, 80, 50, "#110a16")}
    ${finish}`,

  "general-bosque": () => {
    const r = rng(91)
    let back = ""
    let front = ""
    for (let i = 0; i < 40; i++)
      back += pine(-40 + r() * (W + 80), 900 + r() * 40, 220 + r() * 160, "#14262a", 0.85)
    for (let i = 0; i < 24; i++) {
      const x = r() < 0.5 ? r() * 520 : W - r() * 520
      front += pine(x, 1080, 380 + r() * 260, "#050b0c")
    }
    return `
    <defs>${defs}${linear("sky", [[0, "#0b1518"], [0.7, "#1d3236"], [1, "#2b4448"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 760, 520, "#8fb7b4", 0.2)}
    ${back}
    <rect x="0" y="780" width="${W}" height="220" fill="#9fc2bd" opacity="0.1" filter="url(#blur60)"/>
    ${front}
    ${finish}`
  },

  "general-mar-de-noche": () => `
    <defs>${defs}${linear("sky", [[0, "#030714"], [1, "#0e1b36"]])}${linear("sea", [[0, "#0b1730"], [1, "#02050c"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${stars(97, 200, 640)}
    ${glow(1500, 260, 200, "#cfdcff", 0.35)}
    <circle cx="1500" cy="260" r="62" fill="#eef2ff" opacity="0.92"/>
    <rect x="0" y="760" width="${W}" height="${H - 760}" fill="url(#sea)"/>
    <g stroke="#dfe7ff" stroke-linecap="round">${Array.from({ length: 14 }, (_, i) => `<path d="M${1500 - 30 - i * 9} ${780 + i * 20} h${60 + i * 18}" stroke-width="3" opacity="${(0.5 - i * 0.03).toFixed(2)}"/>`).join("")}</g>
    ${finish}`,

  "general-oro": () => `
    <defs>${defs}${linear("bg", [[0, "#0e0a05"], [1, "#050302"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <path d="M-100 900 C 400 700, 900 1080, 1400 820 S 1900 700, 2050 760" stroke="#d8a444" stroke-width="140" fill="none" opacity="0.18" filter="url(#blur60)"/>
    <path d="M-100 980 C 500 820, 1000 1060, 1500 900 S 1900 820, 2050 860" stroke="#f3cf7a" stroke-width="3" fill="none" opacity="0.45"/>
    <path d="M-100 1010 C 500 860, 1000 1090, 1500 940 S 1900 860, 2050 900" stroke="#f3cf7a" stroke-width="2" fill="none" opacity="0.25"/>
    ${glow(1700, 180, 300, "#b8862e", 0.18)}
    ${finish}`,

  // ---------------------------------------------- for preaching: big calm
  // middle for a title and a verse; the subject low or on one side.

  "predica-cruz": () => `
    <defs>${defs}${linear("sky", [[0, "#0a0a1a"], [0.6, "#2a1a33"], [0.9, "#7a3a3a"], [1, "#c46a42"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(1560, 820, 420, "#ff9e5a", 0.35)}
    ${hills([1000, 960, 930, 920, 900, 820, 880, 960], "#120a14")}
    ${cross(1560, 560, 380, "#0b060c")}
    ${finish}`,

  "predica-monte": () => `
    <defs>${defs}${linear("sky", [[0, "#06101c"], [0.7, "#183650"], [1, "#3f6a78"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 820, 520, "#9ad0d8", 0.2)}
    ${hills([1000, 900, 800, 760, 790, 880, 960, 1000], "#102332", 0.9)}
    ${hills([1080, 1000, 960, 950, 980, 1010, 1060], "#060f16")}
    ${finish}`,

  "predica-rayos": () => `
    <defs>${defs}${radial("bg", [[0, "#1d2440"], [1, "#05060d"]], "50%", "0%", "110%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${beams(960, -80, 9, 70, 1400, "#dfe6ff", 0.09, 60)}
    ${glow(960, 0, 380, "#b8c6ff", 0.3)}
    ${finish}`,

  "predica-cayado": () => `
    <defs>${defs}${linear("sky", [[0, "#0b0a16"], [0.7, "#2b2340"], [1, "#5b3a4a"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(1580, 760, 360, "#e1a06e", 0.25)}
    ${hills([1000, 980, 960, 950, 930, 900, 920, 980], "#0d0911")}
    <path d="M1600 940 V520 C1600 430 1700 430 1700 500 C1700 540 1665 548 1650 530" stroke="#0d0911" stroke-width="16" fill="none" stroke-linecap="round"/>
    ${sheep(101, 1420, 900, 0.7, "#0d0911", "#0d0911")}
    ${finish}`,

  "predica-vid": () => `
    <defs>${defs}${radial("bg", [[0, "#1c1022"], [1, "#07040a"]], "50%", "45%", "85%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1720, 300, 320, "#7a3a6e", 0.3)}
    ${branch(111, 1980, -20, 1560, 300, [80, -40], 9, 120, "#2d4a26", 0.9, 9)}
    ${branch(113, 1700, 120, 1860, 460, [-80, 0], 5, 100, "#24391f", 0.85, 6)}
    ${grapes(115, 1640, 330, 22, "#4a1b3c", "#d590c0", 0.9)}
    ${finish}`,

  "predica-roca": () => `
    <defs>${defs}${linear("sky", [[0, "#060b14"], [0.7, "#142538"], [1, "#25384a"]])}${linear("sea", [[0, "#0e1c2b"], [1, "#03070c"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(380, 700, 380, "#7aa0c0", 0.18)}
    <rect x="0" y="860" width="${W}" height="${H - 860}" fill="url(#sea)"/>
    <path d="M120 1080 L160 860 L240 760 L360 720 L470 760 L560 820 L640 900 L700 1080 Z" fill="#05080c"/>
    <path d="M240 760 L360 720 L470 760" stroke="#9fb8d0" stroke-width="3" fill="none" opacity="0.3"/>
    <g stroke="#cfe0f0" stroke-linecap="round" opacity="0.3"><path d="M720 900 q60 -20 120 0 t120 0" stroke-width="3" fill="none"/><path d="M880 960 q60 -20 120 0 t120 0" stroke-width="3" fill="none"/></g>
    ${finish}`,

  "predica-sembrador": () => {
    const r = rng(121)
    let seeds = ""
    for (let i = 0; i < 60; i++)
      seeds += `<ellipse cx="${(r() * W).toFixed(0)}" cy="${(900 + r() * 180).toFixed(0)}" rx="4" ry="2.5" fill="#e8c27a" opacity="${(0.3 + r() * 0.4).toFixed(2)}"/>`
    return `
    <defs>${defs}${linear("sky", [[0, "#0d0a12"], [0.75, "#352234"], [1, "#8a5240"]])}${linear("soil", [[0, "#1a0f0a"], [1, "#060302"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 850, 400, "#e89a5a", 0.3)}
    <rect x="0" y="860" width="${W}" height="${H - 860}" fill="url(#soil)"/>
    ${furrows(960, 860, 26, "#3a2416", 0.7, 4)}
    ${seeds}
    ${finish}`
  },

  "predica-ancla": () => `
    <defs>${defs}${linear("bg", [[0, "#04101a"], [1, "#020509"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(320, 760, 360, "#2f7aa0", 0.22)}
    ${anchor(320, 600, 400, "#6aa2c0", 0.45, 12)}
    ${bokeh(131, 26, [100, 500, 700, 1050], ["#8ccbe6", "#cfefff"])}
    ${finish}`,

  "predica-paloma": () => `
    <defs>${defs}${radial("bg", [[0, "#17233a"], [1, "#04060c"]], "80%", "20%", "100%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${beams(1600, -100, 5, 40, 1300, "#e8eeff", 0.06, 50)}
    ${glow(1580, 260, 300, "#c8d6ff", 0.25)}
    ${dove(1580, 300, 1.1, "#e9eefc", 0.85, true)}
    ${finish}`,

  "predica-tumba-vacia": () => `
    <defs>${defs}${linear("sky", [[0, "#0a0b18"], [0.6, "#3a2a44"], [0.88, "#c77a52"], [1, "#f2b06a"]])}${radial("inside", [[0, "#fff0c8"], [0.6, "#ffc77e"], [1, "#d98a48"]], "50%", "80%", "70%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(1560, 860, 360, "#ffc078", 0.35)}
    ${hills([1040, 1020, 1000, 990, 980, 970, 980, 1000], "#120b10")}
    <path d="M1260 1080 C1280 820 1380 650 1600 630 C1800 640 1900 760 1960 860 V1080 Z" fill="#160d12"/>
    <path d="M1500 960 V840 C1500 780 1540 750 1580 750 C1620 750 1660 780 1660 840 V960 Z" fill="url(#inside)"/>
    <path d="M1500 960 L1440 1080 L1720 1080 L1660 960 Z" fill="#ffc77e" opacity="0.22" filter="url(#blur20)"/>
    <circle cx="1790" cy="890" r="92" fill="#0c0709"/>
    <circle cx="1790" cy="890" r="92" fill="none" stroke="#ffb874" stroke-width="3" opacity="0.35"/>
    ${finish}`,
})

// ------------------------------------------------------------ more scenes, light

Object.assign(SCENES, {
  "claro-bienvenida-ventana": () => `
    <defs>${defsLight}${linear("bg", [[0, "#fbf7f0"], [1, "#f1e6d4"]], 1, 1)}${linear("beam", [[0, "#ffffff", 0.9], [1, "#ffffff", 0]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <path d="M1560 120 L1820 120 L1400 1080 L760 1080 Z" fill="url(#beam)" filter="url(#blur60)" opacity="0.7"/>
    <g fill="none" stroke="#a88456" stroke-width="5" opacity="0.6">
      <path d="M1580 480 V140 Q1690 40 1800 140 V480 Z"/><path d="M1690 70 V480 M1580 300 H1800"/>
    </g>
    ${finishLight}`,

  "claro-general-ondas": () => {
    let lines = ""
    for (let i = 0; i < 30; i++) {
      const y = 780 + i * 9
      lines += `<path d="M-50 ${y} C 380 ${y - 160 + i * 4}, 820 ${y + 120 - i * 3}, 1240 ${y - 40} S 1760 ${y - 170 + i * 3}, 1990 ${y - 90}" stroke="${i % 2 ? "#e0a04a" : "#d0688a"}" stroke-width="2" fill="none" opacity="${(0.1 + i * 0.01).toFixed(3)}"/>`
    }
    return `
    <defs>${defsLight}${linear("bg", [[0, "#fffaf6"], [1, "#fbeef0"]], 0.4, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 900, 380, "#f8d4df", 0.8)}
    ${lines}
    ${finishLight}`
  },

  "claro-oracion-cielo": () => `
    <defs>${defsLight}${linear("sky", [[0, "#e9f0fb"], [0.7, "#f7f1f4"], [1, "#fdf0e0"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${beams(960, -80, 7, 60, 1400, "#ffffff", 0.35, 70)}
    ${glow(960, 0, 360, "#ffffff", 0.9)}
    ${glow(300, 1000, 260, "#ffffff", 0.9, "blur60")}
    ${glow(1650, 1010, 280, "#ffffff", 0.9, "blur60")}
    ${finishLight}`,

  "claro-cena-pan": () => `
    <defs>${defsLight}${linear("bg", [[0, "#fcf7ee"], [1, "#f1e3c8"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 760, 360, "#ffffff", 0.7)}
    <rect x="0" y="900" width="${W}" height="${H - 900}" fill="#e7d4b2" opacity="0.6"/>
    <g fill="#ecd3a6" opacity="0.9"><path d="M1300 898 C1300 810 1370 780 1460 790 L1476 898 Z"/><path d="M1512 898 L1528 792 C1618 790 1688 820 1688 898 Z"/></g>
    <g fill="none" stroke="#9a6e38" stroke-width="5" opacity="0.7" stroke-linecap="round">
      <path d="M1300 898 C1300 810 1370 780 1460 790 L1476 898"/>
      <path d="M1512 898 L1528 792 C1618 790 1688 820 1688 898"/>
      <path d="M1350 830 q30 -14 60 -10 M1570 820 q36 -4 70 14"/>
    </g>
    ${finishLight}`,

  "claro-ofrenda-olivo": () => `
    <defs>${defsLight}${linear("bg", [[0, "#f8faf1"], [1, "#eaf0dc"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1650, 260, 380, "#ffffff", 0.8)}
    ${branch(171, 1960, 60, 1380, 420, [60, 120], 18, 90, "#8ea26a", 0.75, 5)}
    ${branch(173, 1900, 260, 1560, 640, [-20, 80], 10, 74, "#a5b884", 0.65, 4)}
    <g fill="#6f7f4e" opacity="0.6">${[[1500, 380], [1610, 330], [1700, 520], [1440, 450]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="19"/>`).join("")}</g>
    ${finishLight}`,

  "claro-anuncios-puntos": () => {
    let dots = ""
    for (let y = 60; y < H; y += 48) {
      for (let x = 60; x < W; x += 48) {
        const d = Math.hypot(x - 1700, y - 200) / 900
        if (d < 1)
          dots += `<circle cx="${x}" cy="${y}" r="${(4 * (1 - d) + 1).toFixed(1)}" fill="#3a9fc0" opacity="${(0.35 * (1 - d)).toFixed(2)}"/>`
      }
    }
    return `
    <defs>${defsLight}${linear("bg", [[0, "#ffffff"], [1, "#eef6fb"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(220, 960, 300, "#e5dcfb", 0.8)}
    ${dots}
    ${finishLight}`
  },

  "claro-despedida-colinas": () => `
    <defs>${defsLight}${linear("sky", [[0, "#f2f0fa"], [0.65, "#fbeee6"], [1, "#fde0c8"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(560, 760, 320, "#fff3dc", 0.9)}
    ${hills([800, 760, 790, 740, 780, 760, 800], "#e6d6e2")}
    ${hills([880, 900, 860, 880, 850, 880, 870], "#d8c3d4")}
    ${hills([980, 960, 990, 970, 980, 960, 990], "#c8afc4")}
    ${finishLight}`,

  "claro-general-abedules": () => {
    const r = rng(191)
    let trunks = ""
    for (let i = 0; i < 9; i++) {
      const x = i < 5 ? 40 + i * 90 + r() * 40 : W - 60 - (i - 5) * 100 - r() * 40
      const w = 18 + r() * 16
      trunks += `<rect x="${x.toFixed(0)}" y="-20" width="${w.toFixed(0)}" height="${H + 40}" fill="#ffffff" stroke="#c9c2b4" stroke-width="2"/>`
      for (let k = 0; k < 12; k++)
        trunks += `<rect x="${(x + r() * w * 0.4).toFixed(0)}" y="${(r() * H).toFixed(0)}" width="${(w * (0.3 + r() * 0.5)).toFixed(0)}" height="${(3 + r() * 6).toFixed(0)}" fill="#6a6358" opacity="0.6"/>`
    }
    return `
    <defs>${defsLight}${linear("bg", [[0, "#f6f8f0"], [1, "#e9efdd"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(960, 540, 600, "#ffffff", 0.8)}
    <g opacity="0.8">${trunks}</g>
    ${finishLight}`
  },

  "claro-general-lago": () => `
    <defs>${defsLight}${linear("sky", [[0, "#eef4fa"], [1, "#f9f3ea"]])}${linear("water", [[0, "#dfeaf2"], [1, "#eef3f7"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${ridge(201, 760, 120, 60, "#c9d6e0", 0.9)}
    <rect x="0" y="800" width="${W}" height="${H - 800}" fill="url(#water)"/>
    <g stroke="#ffffff" stroke-width="3" opacity="0.8" stroke-linecap="round"><path d="M300 860 h220 M1300 900 h300 M700 960 h260 M1500 1010 h180"/></g>
    ${finishLight}`,

  "claro-general-acuarela": () => `
    <defs>${defsLight}</defs>
    <rect width="${W}" height="${H}" fill="#fdfbf7"/>
    ${glow(200, 160, 320, "#f6cfd8", 0.7)}
    ${glow(1750, 940, 360, "#cfe3f6", 0.8)}
    ${glow(1700, 140, 220, "#fbe4c4", 0.7)}
    ${glow(260, 960, 240, "#dcefd8", 0.7)}
    ${finishLight}`,

  // ---------------------------------------------- for preaching, light

  "claro-predica-cruz": () => `
    <defs>${defsLight}${linear("sky", [[0, "#f6f2ec"], [0.7, "#fbe9da"], [1, "#f8d8bc"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(1560, 700, 400, "#ffffff", 0.9)}
    ${hills([1000, 980, 960, 950, 930, 860, 900, 980], "#e8d6c4")}
    ${cross(1560, 600, 340, "#8c6a50", 0.75)}
    ${finishLight}`,

  "claro-predica-monte": () => `
    <defs>${defsLight}${linear("sky", [[0, "#eef5f8"], [1, "#f9f5ea"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${hills([1000, 900, 810, 770, 800, 880, 960, 1000], "#d6e4dc")}
    ${hills([1080, 1010, 970, 960, 990, 1020, 1060], "#c4d6c8")}
    ${finishLight}`,

  "claro-predica-rayos": () => `
    <defs>${defsLight}${radial("bg", [[0, "#ffffff"], [1, "#efe9dc"]], "50%", "0%", "110%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${beams(960, -80, 9, 70, 1400, "#fff6e0", 0.55, 60)}
    ${glow(960, 0, 380, "#fff3d0", 0.9)}
    ${finishLight}`,

  "claro-predica-oveja": () => `
    <defs>${defsLight}${linear("sky", [[0, "#f3f6f9"], [1, "#f6f1e6"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${hills([1000, 990, 970, 960, 940, 920, 940, 990], "#dfe6cf")}
    ${sheep(211, 1480, 880, 0.8, "#ffffff", "#6b5e52")}
    ${sheep(213, 1720, 930, 0.6, "#fbf8f2", "#6b5e52", 0.9)}
    ${finishLight}`,

  "claro-predica-vid": () => `
    <defs>${defsLight}${linear("bg", [[0, "#fbf8f4"], [1, "#f2eaf0"]], 1, 1)}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${branch(221, 1980, -20, 1560, 300, [80, -40], 9, 120, "#a3b58a", 0.75, 7)}
    ${branch(223, 1700, 120, 1860, 460, [-80, 0], 5, 100, "#b9c8a3", 0.7, 5)}
    ${grapes(225, 1640, 330, 22, "#b78aa8", "#ffffff", 0.75)}
    ${finishLight}`,

  "claro-predica-roca": () => `
    <defs>${defsLight}${linear("sky", [[0, "#f1f5f9"], [1, "#f8f4ec"]])}${linear("sea", [[0, "#dce8f0"], [1, "#eaf1f5"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <rect x="0" y="860" width="${W}" height="${H - 860}" fill="url(#sea)"/>
    <path d="M120 1080 L160 860 L240 760 L360 720 L470 760 L560 820 L640 900 L700 1080 Z" fill="#b8b2a8" opacity="0.8"/>
    <path d="M240 760 L360 720 L470 760" stroke="#ffffff" stroke-width="3" fill="none" opacity="0.7"/>
    <g stroke="#ffffff" stroke-linecap="round" opacity="0.8" fill="none" stroke-width="3"><path d="M720 900 q60 -20 120 0 t120 0"/><path d="M880 960 q60 -20 120 0 t120 0"/></g>
    ${finishLight}`,

  "claro-predica-surcos": () => {
    const r = rng(231)
    let seeds = ""
    for (let i = 0; i < 60; i++)
      seeds += `<ellipse cx="${(r() * W).toFixed(0)}" cy="${(900 + r() * 180).toFixed(0)}" rx="4" ry="2.5" fill="#8a6a40" opacity="${(0.3 + r() * 0.4).toFixed(2)}"/>`
    return `
    <defs>${defsLight}${linear("sky", [[0, "#f7f4ee"], [1, "#fbe7d2"]])}${linear("soil", [[0, "#e6d2b6"], [1, "#d6bd9a"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${glow(960, 850, 360, "#ffffff", 0.9)}
    <rect x="0" y="860" width="${W}" height="${H - 860}" fill="url(#soil)"/>
    ${furrows(960, 860, 26, "#b89a72", 0.6, 3)}
    ${seeds}
    ${finishLight}`
  },

  "claro-predica-ancla": () => `
    <defs>${defsLight}${linear("bg", [[0, "#f3f8fb"], [1, "#e6f0f5"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(320, 760, 360, "#ffffff", 0.9)}
    ${anchor(320, 600, 400, "#5a8aa6", 0.5, 12)}
    ${finishLight}`,

  "claro-predica-paloma": () => `
    <defs>${defsLight}${radial("bg", [[0, "#ffffff"], [1, "#eef1f8"]], "80%", "20%", "100%")}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${beams(1600, -100, 5, 40, 1300, "#ffffff", 0.6, 50)}
    ${dove(1580, 300, 1.1, "#7f8bab", 0.55, true)}
    ${finishLight}`,

  "claro-predica-fuente": () => {
    let rings = ""
    for (let i = 0; i < 7; i++)
      rings += `<ellipse cx="1500" cy="930" rx="${60 + i * 70}" ry="${14 + i * 16}" fill="none" stroke="#6aa6c4" stroke-width="3" opacity="${(0.55 - i * 0.07).toFixed(2)}"/>`
    return `
    <defs>${defsLight}${linear("bg", [[0, "#f6fafb"], [1, "#e3f0f4"]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${glow(1500, 900, 380, "#ffffff", 0.9)}
    ${rings}
    <path d="M1500 820 C1488 800 1490 780 1500 760 C1510 780 1512 800 1500 820 Z" fill="#6aa6c4" opacity="0.6"/>
    ${finishLight}`
  },
})

// ------------------------------------------------------------ rendering

const only = process.argv.slice(2)
const work = mkdtempSync(path.join(tmpdir(), "acapela-fondos-"))
mkdirSync(path.join(OUT, "mini"), { recursive: true })
for (const [id, draw] of Object.entries(SCENES)) {
  if (only.length && !only.includes(id))
    continue
  const html = path.join(work, `${id}.html`)
  const png = path.join(work, `${id}.png`)
  writeFileSync(html, `<!doctype html><html><body style="margin:0;background:#000"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${draw()}</svg></body></html>`)
  execFileSync(CHROME, ["--headless=new", ...CHROME_FLAGS, "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--window-size=${W},${H}`, `--screenshot=${png}`, `file://${html}`], { stdio: "ignore" })
  execFileSync("cwebp", ["-quiet", "-q", "78", "-m", "6", png, "-o", path.join(OUT, `${id}.webp`)])
  execFileSync("cwebp", ["-quiet", "-q", "70", "-m", "6", "-resize", "480", "270", png, "-o", path.join(OUT, "mini", `${id}.webp`)])
  const kb = n => `${Math.round(statSync(n).size / 1024)} KB`
  console.log(`${id.padEnd(24)} ${kb(path.join(OUT, `${id}.webp`)).padStart(7)}  mini ${kb(path.join(OUT, "mini", `${id}.webp`))}`)
}
rmSync(work, { recursive: true, force: true })
