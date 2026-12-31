// Generates every brand / install image from Acapela's mark (the A drawn as
// two beamed eighth notes, same paths as app/components/app/brand-mark.vue):
//
//   public/logo.svg, favicon.ico, apple-touch-icon.<v>.png
//   public/pwa-64x64.<v>.png, pwa-192x192.<v>.png, pwa-512x512.<v>.png,
//          maskable-icon-512x512.<v>.png, shortcut-{sing,search,favorites}.<v>.png
//          (<v>: ICONS_V below)
//   public/screenshots/*.png  (install dialog screenshots, from the real app)
//   public/img/inicio/{culto,orden,vivo,buscar,leer,letra}.webp
//                             (the app in the home page, dark)
//   public/og-image.jpg       (link preview, 1200×630)
//   public/img/android-og.jpg (the same for /android)
//
// Run after `pnpm build` (the screenshots come from .output):
//   node scripts/brand-assets.mjs            → everything
//   node scripts/brand-assets.mjs --icons    → icons only (no build needed)
//   node scripts/brand-assets.mjs --home     → the home page's images only
//   node scripts/brand-assets.mjs --android  → /android's images and its link preview

import { spawn } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome } from "./lib/check-env.mjs"

const BRAND = "#715DE3"
// The home hero's background (pages/index.vue).
const NIGHT = "#100d20"
// In the install icons' names (nuxt.config.ts too): a colour change gets new
// URLs, so an installed app fetches them again instead of keeping the old
// icon over the new launch colour. Raise it whenever BRAND changes.
const ICONS_V = "v2"
const ICONS_ONLY = process.argv.includes("--icons")
const HOME_ONLY = process.argv.includes("--home")
const ANDROID_ONLY = process.argv.includes("--android")
const PORT = 4000
const APP = `http://localhost:${PORT}`
const PROFILE = "/tmp/acapela-brand-assets"

const MARK = `<g transform="translate(5 -0.4)">
  <path d="M21 48 32 12 43 48" fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M23.6 34.5h16.8" fill="none" stroke="currentColor" stroke-width="7"/>
  <ellipse cx="15.2" cy="50.5" rx="7.6" ry="5.6" transform="rotate(-24 15.2 50.5)" fill="currentColor"/>
  <ellipse cx="37.4" cy="50.5" rx="7.6" ry="5.6" transform="rotate(-24 37.4 50.5)" fill="currentColor"/>
</g>`
const mark = (size, color = "#fff") => `<svg viewBox="0 0 64 64" width="${size}" height="${size}" style="color:${color};display:block">${MARK}</svg>`
const TABLER = {
  music: `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 17a3 3 0 1 0 6 0a3 3 0 0 0-6 0m10 0a3 3 0 1 0 6 0a3 3 0 0 0-6 0M9 17V4h10v13M9 8h10"/>`,
  search: `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0m18 11l-6-6"/>`,
  heart: `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.5 12.572L12 20l-7.5-7.428A5 5 0 1 1 12 6.006a5 5 0 1 1 7.5 6.572"/>`,
}
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Literata:ital,wght@0,600;0,700;1,400&display=block">`

// ------------------------------------------------------------------ chrome
rmSync(PROFILE, { recursive: true, force: true })
const server = ICONS_ONLY
  ? null
  : spawn("node", [".output/server/index.mjs"], { env: { ...process.env, PORT: String(PORT), NODE_ENV: "production" }, stdio: "ignore" })
const chrome = openChrome(["--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT + 1}`, "--remote-allow-origins=*", "about:blank"])

async function connect() {
  let targets
  for (let i = 0; i < 60 && !targets; i++) {
    try { targets = (await (await fetch(`http://localhost:${PORT + 1}/json`)).json()).filter(t => t.type === "page") }
    catch { await sleep(250) }
  }
  const ws = new WebSocket(targets[0].webSocketDebuggerUrl)
  await new Promise(r => ws.addEventListener("open", r, { once: true }))
  let id = 0
  const pending = new Map()
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data)
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) }
  })
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async e => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value
  await send("Page.enable")
  return { ws, send, ev }
}

async function waitUntil(cdp, condition, label, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    try { if (await cdp.ev(`(() => { try { return !!(${condition}) } catch { return false } })()`) === true) return }
    catch { /* navigating */ }
    await sleep(200)
  }
  throw new Error(`timed out waiting for ${label}`)
}

/** Renders an HTML snippet at width×height CSS px and returns PNG bytes (or a JPEG of that quality). */
async function render(cdp, html, width, height, { scale = 1, transparent = false, jpeg = 0 } = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false })
  await cdp.send("Emulation.setDefaultBackgroundColorOverride", transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {})
  await cdp.send("Page.navigate", { url: "about:blank" })
  await waitUntil(cdp, `location.href === "about:blank" && document.readyState === "complete"`, "blank page")
  const { result } = await cdp.send("Page.getFrameTree")
  await cdp.send("Page.setDocumentContent", {
    frameId: result.frameTree.frame.id,
    html: `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;${transparent ? "background:transparent" : ""}}</style></head><body>${html}</body></html>`,
  })
  // `document.fonts.status` reads "loaded" before the stylesheet has even
  // requested the faces (and display=block hides the text meanwhile), so
  // wait for the stylesheet and then load the faces explicitly.
  await cdp.ev(`Promise.all([...document.querySelectorAll("link[rel=stylesheet]")].map(l => l.sheet ? 0 : new Promise(r => { l.onload = r; l.onerror = r })))
    .then(() => Promise.all(["700 20px Literata", "600 20px Literata", "italic 400 20px Literata", "400 20px Inter", "600 20px Inter", "700 20px Inter"].map(f => document.fonts.load(f))))
    .then(() => document.fonts.ready).then(() => true)`)
  await waitUntil(cdp, `document.fonts.status === "loaded" && [...document.images].every(i => i.complete)`, "fonts and images")
  await sleep(100)
  const shot = await cdp.send("Page.captureScreenshot", { ...(jpeg ? { format: "jpeg", quality: jpeg } : { format: "png" }), clip: { x: 0, y: 0, width, height, scale: 1 } })
  return Buffer.from(shot.result.data, "base64")
}

/** ICO container holding PNG images (supported by every current browser). */
function ico(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  const dir = Buffer.alloc(16 * pngs.length)
  let offset = 6 + dir.length
  pngs.forEach(({ size, data }, i) => {
    const o = i * 16
    dir.writeUInt8(size >= 256 ? 0 : size, o)
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1)
    dir.writeUInt16LE(1, o + 4)
    dir.writeUInt16LE(32, o + 6)
    dir.writeUInt32LE(data.length, o + 8)
    dir.writeUInt32LE(offset, o + 12)
    offset += data.length
  })
  return Buffer.concat([header, dir, ...pngs.map(p => p.data)])
}

// ------------------------------------------------------------------ icons
const tile = (size, { radius = "23%", markScale = 0.7, bleed = false } = {}) =>
  `<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:${BRAND};border-radius:${bleed ? 0 : radius}">${mark(Math.round(size * markScale))}</div>`

async function icons(cdp) {
  // Browser tab icon: the tile (legible on light and dark tab strips).
  writeFileSync("public/logo.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="${BRAND}"/><g transform="translate(9.6 9.6) scale(.7)" color="#fff">${MARK}</g></svg>\n`)

  const out = {
    [`pwa-64x64.${ICONS_V}.png`]: [64, tile(64)],
    [`pwa-192x192.${ICONS_V}.png`]: [192, tile(192)],
    [`pwa-512x512.${ICONS_V}.png`]: [512, tile(512)],
    // Android masks it (circle, squircle…): full bleed, mark inside the
    // safe zone (the centred circle of 80% diameter).
    [`maskable-icon-512x512.${ICONS_V}.png`]: [512, tile(512, { bleed: true, markScale: 0.56 })],
    // iOS rounds the corners itself and does not allow transparency.
    [`apple-touch-icon.${ICONS_V}.png`]: [180, tile(180, { bleed: true, markScale: 0.64 })],
  }
  for (const [file, [size, html]] of Object.entries(out)) {
    writeFileSync(`public/${file}`, await render(cdp, html, size, size, { transparent: true }))
    console.log("✓", file)
  }
  for (const [name, body] of Object.entries(TABLER)) {
    const html = `<div style="width:96px;height:96px;display:grid;place-items:center;background:${BRAND};color:#fff"><svg viewBox="0 0 24 24" width="48" height="48">${body}</svg></div>`
    const file = `shortcut-${{ heart: "favorites", music: "sing" }[name] ?? name}.${ICONS_V}.png`
    writeFileSync(`public/${file}`, await render(cdp, html, 96, 96))
    console.log("✓", file)
  }
  const sizes = [16, 32, 48]
  const pngs = []
  for (const size of sizes)
    pngs.push({ size, data: await render(cdp, tile(size, { radius: size <= 16 ? "3px" : "22%", markScale: size <= 16 ? 0.86 : 0.76 }), size, size, { transparent: true }) })
  writeFileSync("public/favicon.ico", ico(pngs))
  console.log("✓ favicon.ico (16, 32, 48)")
}

// ------------------------------------------------------------------ app captures
const appReady = path => `location.pathname === ${JSON.stringify(path)} && document.readyState === "complete"
  && !document.querySelector(".boot-loader")
  && document.querySelector("header")?.getBoundingClientRect().height > 0
  && getComputedStyle(document.querySelector("#__nuxt main, #__nuxt > div") ?? document.body).opacity === "1"
  && (document.querySelector("#__nuxt")?.__vue_app__?.config.globalProperties.$pinia?._s.get("useSongStore")?.songs.length ?? 0) > 0`

async function capture(cdp, path, { width, height, scale = 3, mobile = true, setup = "", after = "", settle = 1200, image = { format: "png" }, ready = appReady(path.split("?")[0]) }) {
  await cdp.send("Emulation.setDefaultBackgroundColorOverride", {})
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile })
  await cdp.send("Page.navigate", { url: `${APP}/` })
  await waitUntil(cdp, `location.origin === ${JSON.stringify(APP)} && document.readyState === "complete"`, "app origin")
  await cdp.ev(`(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem("songbookId", "songbook-lavilla"); localStorage.setItem("songIdBySongbook", JSON.stringify({ "songbook-lavilla": 4 })); localStorage.setItem("recentBySongbook", JSON.stringify({ "songbook-lavilla": [4] })); ${setup}; return true })()`)
  await cdp.send("Page.navigate", { url: `${APP}${path}` })
  await sleep(300)
  await waitUntil(cdp, ready, path)
  if (after) {
    await cdp.ev(`(async () => { ${after}; return true })()`)
    await sleep(700)
  }
  // Let the page transition and fonts settle.
  await cdp.ev(`document.fonts.ready.then(() => true)`)
  await sleep(settle)
  const shot = await cdp.send("Page.captureScreenshot", image)
  return `data:image/${image.format};base64,${shot.result.data}`
}

const phone = (src, w) => `<div style="width:${w}px;border-radius:${w * 0.11}px;background:#0f0c22;padding:${w * 0.03}px;box-shadow:0 0 0 1.5px #4a4270"><img src="${src}" style="display:block;width:100%;border-radius:${w * 0.085}px"></div>`

// The service the captures show: this Sunday's, in a made-up church.
const sunday = new Date()
sunday.setDate(sunday.getDate() + (7 - sunday.getDay()) % 7)
const bg = id => ({ background: { kind: "gallery", id } })
const SERVICE = {
  id: "muestra",
  title: "Culto del domingo",
  date: `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, "0")}-${String(sunday.getDate()).padStart(2, "0")}`,
  time: "10:00",
  updatedAt: Date.now(),
  items: [
    { id: "a", kind: "screen", moment: "welcome", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "", ...bg("bienvenida-ventana") },
    { id: "b", kind: "hymn", songbookId: "songbook-lavilla", songId: 4, ...bg("bienvenida-amanecer") },
    { id: "c", kind: "screen", moment: "prayer", layout: "title", eyebrow: "", title: "Oremos", body: "", reference: "", ...bg("general-ondas") },
    { id: "d", kind: "screen", moment: "sermon", layout: "title", eyebrow: "Sermón", title: "El Sermón del monte", body: "", reference: "Mateo 5", ...bg("predica-monte") },
    { id: "e", kind: "screen", moment: "supper", layout: "quote", eyebrow: "Santa Cena", title: "«Haced esto en memoria de mí».", body: "", reference: "1 Corintios 11:24", ...bg("cena-pan-partido") },
    { id: "f", kind: "screen", moment: "offering", layout: "quote", eyebrow: "Ofrenda", title: "«Dios ama al dador alegre».", body: "", reference: "2 Corintios 9:7", ...bg("ofrenda-trigo-dorado") },
  ],
}
// The guided tours stay out of the captures.
const WITH_SERVICE = `localStorage.setItem("cultos", ${JSON.stringify(JSON.stringify([SERVICE]))}); localStorage.setItem("cultoId", "muestra"); localStorage.setItem("cultoTheme", JSON.stringify({ churchName: "Iglesia de Cristo", background: { kind: "acapela" }, accent: "#ffffff", font: "inter" })); localStorage.setItem("guideSeen", JSON.stringify(["cantar", "buscar", "favoritos", "ajustes", "culto", "vivo", "programa", "mando"]))`

// As with a mouse: without the buttons a touch screen always shows (headless
// Chrome has none).
const AS_WITH_MOUSE = `document.head.insertAdjacentHTML("beforeend", "<style>.order-remove{display:none!important}</style>")`
// Live, on to the hymn. With `settle: 4000`, past the change of screen.
const NEXT_SCREEN = `${AS_WITH_MOUSE}; document.querySelector("[data-guia=vivo-siguiente]").click()`

async function screenshots(cdp) {
  mkdirSync("public/screenshots", { recursive: true })
  const PHONE = { width: 390, height: 780 }
  const shots = {
    home: await capture(cdp, "/", { ...PHONE, setup: `localStorage.removeItem("recentBySongbook")` }),
    reading: await capture(cdp, "/cantar", PHONE),
    search: await capture(cdp, "/search?q=gracia", PHONE),
    dark: await capture(cdp, "/cantar", {
      ...PHONE,
      setup: `localStorage.setItem("nuxt-color-mode", "dark"); localStorage.setItem("acappellaFontSize", "20")`,
      after: `document.querySelector("[aria-label^='Apariencia']").click()`,
    }),
  }
  // The same words as in nuxt.config.ts (manifest.screenshots).
  const captions = {
    home: "Comparte la adoración en cada pantalla",
    reading: "Lee y canta cada himno con letra grande y clara",
    search: "Encuentra un himno por número, título o una frase",
    dark: "Tamaño, interlineado y letra a tu medida",
  }
  // Narrow: 360×640 CSS px at 3× = 1080×1920.
  for (const [name, src] of Object.entries(shots)) {
    const html = `<div style="width:360px;height:640px;background:${NIGHT};color:#fff;display:flex;flex-direction:column;align-items:center;overflow:hidden">
      <div style="padding:30px 26px 22px;font:700 25px/1.2 Literata,Georgia,serif;text-align:center;text-wrap:balance">${captions[name]}</div>
      ${phone(src, 270)}
    </div>`
    writeFileSync(`public/screenshots/${name}.png`, await render(cdp, html, 360, 640, { scale: 3 }))
    console.log(`✓ screenshots/${name}.png`)
  }
  // Wide: preparing the service and leading it, 1280×720 at 1.5× = 1920×1080.
  const COMPUTER = { width: 1440, height: 810, scale: 1.5, mobile: false, setup: WITH_SERVICE }
  const wides = {
    culto: ["Prepara el culto entero, en una sola ventana", await capture(cdp, "/culto", {
      ...COMPUTER,
      ready: `document.querySelectorAll(".culto-screen").length > 5`,
      after: AS_WITH_MOUSE,
    })],
    vivo: ["Dirígelo en vivo y siempre sabes qué sigue", await capture(cdp, "/culto/vivo", {
      ...COMPUTER,
      ready: `document.querySelector("[data-guia=vivo-siguiente]")`,
      after: NEXT_SCREEN,
      settle: 4000,
    })],
  }
  for (const [name, [caption, src]] of Object.entries(wides)) {
    const html = `<div style="width:1280px;height:720px;background:${NIGHT};color:#fff;display:flex;flex-direction:column;align-items:center;overflow:hidden">
      <div style="padding:34px 0 26px;font:700 36px/1.2 Literata,Georgia,serif">${caption}</div>
      <img src="${src}" style="width:1080px;border-radius:14px;box-shadow:0 30px 60px -30px rgb(0 0 0/.8)">
    </div>`
    writeFileSync(`public/screenshots/${name}.png`, await render(cdp, html, 1280, 720, { scale: 1.5 }))
    console.log(`✓ screenshots/${name}.png`)
  }
}

// The app in the home page (pages/index.vue, components/home), in its dark
// theme.
async function homeImages(cdp) {
  const DARK = `localStorage.setItem("nuxt-color-mode", "dark")`
  const image = { format: "webp", quality: 84 }
  const PHONE = { width: 390, height: 800, scale: 2, setup: DARK, image }
  const COMPUTER = { width: 1440, height: 860, scale: 1.5, mobile: false, setup: `${WITH_SERVICE}; ${DARK}`, image }
  const EDITOR = { ...COMPUTER, ready: `document.querySelectorAll(".culto-screen").length > 5`, after: AS_WITH_MOUSE }
  const save = (name, src) => {
    writeFileSync(`public/img/inicio/${name}.webp`, Buffer.from(src.split(",")[1], "base64"))
    console.log(`✓ img/inicio/${name}.webp`)
  }
  save("culto", await capture(cdp, "/culto", EDITOR))
  // Only the order of the service, at its left.
  save("orden", await capture(cdp, "/culto", { ...EDITOR, image: { ...image, clip: { x: 13, y: 73, width: 340, height: 553, scale: 1 } } }))
  save("vivo", await capture(cdp, "/culto/vivo", {
    ...COMPUTER,
    ready: `document.querySelector("[data-guia=vivo-siguiente]")`,
    after: NEXT_SCREEN,
    settle: 4000,
  }))
  save("buscar", await capture(cdp, "/search?q=gracia", PHONE))
  save("leer", await capture(cdp, "/cantar", PHONE))
  save("letra", await capture(cdp, "/cantar", {
    ...PHONE,
    setup: `${DARK}; localStorage.setItem("acappellaFontSize", "20")`,
    after: `document.querySelector("[aria-label^='Apariencia']").click()`,
  }))
}

// Link preview (WhatsApp, social networks): 1200×630, the home's front (the
// words and, under them, the app; its image comes from homeImages). WhatsApp
// may crop it to the centred square (x 285–915): the words and the projected
// screen fall inside. A JPEG: WhatsApp leaves out heavy pictures.
async function linkPreview(cdp) {
  const app = `data:image/webp;base64,${readFileSync("public/img/inicio/culto.webp").toString("base64")}`
  const og = `<div style="width:1200px;height:630px;color:#fff;overflow:hidden;display:flex;flex-direction:column;align-items:center;text-align:center;background:radial-gradient(520px 420px at 8% 36%,rgb(110 86 226/.42),transparent 70%),radial-gradient(520px 360px at 94% 0%,rgb(244 183 64/.26),transparent 70%),radial-gradient(760px 340px at 50% 70%,rgb(110 86 226/.34),transparent 70%),${NIGHT}">
    <div style="display:flex;align-items:center;gap:14px;margin-top:38px">
      <div style="width:54px;height:54px;border-radius:13px;background:${BRAND};display:grid;place-items:center">${mark(38)}</div>
      <div style="font:700 34px/1 Literata,Georgia,serif;letter-spacing:-.005em">Acapela</div>
    </div>
    <div style="margin-top:24px;font:700 57px/1.05 Literata,Georgia,serif;letter-spacing:-.02em">Comparte la adoración<br>en cada pantalla.</div>
    <div style="margin-top:34px;padding:9px 9px 0;border:1px solid #4a4270;border-radius:20px 20px 0 0;background:#1b1732">
      <img src="${app}" style="display:block;width:980px;border-radius:12px 12px 0 0">
    </div>
  </div>`
  writeFileSync("public/og-image.jpg", await render(cdp, og, 1200, 630, { jpeg: 86 }))
  console.log("✓ og-image.jpg")
}

// The phone that leads and what the TV shows (pages/android.vue), with the
// backgrounds each slide brings, and the page's link preview.
async function androidImages(cdp) {
  mkdirSync("public/img/android", { recursive: true })
  const scene = { b: "oracion-lago", d: "palabra-biblia" }
  const service = { ...SERVICE, items: SERVICE.items.map(i => (scene[i.id] ? { ...i, ...bg(scene[i.id]) } : i)) }
  const setup = `${WITH_SERVICE}; localStorage.setItem("cultos", ${JSON.stringify(JSON.stringify([service]))}); localStorage.setItem("nuxt-color-mode", "dark")`
  const image = { format: "webp", quality: 84 }
  const LIVE = { width: 390, height: 800, scale: 2, setup, image, ready: `document.querySelector("[data-guia=vivo-siguiente]")`, after: NEXT_SCREEN }
  const save = (name, data) => {
    writeFileSync(`public/img/android/${name}.webp`, Buffer.from(data, "base64"))
    console.log(`✓ img/android/${name}.webp`)
  }
  save("vivo", (await capture(cdp, "/culto/vivo", { ...LIVE, settle: 4000 })).split(",")[1])
  await cdp.ev(`document.querySelector("[data-guia=vivo-insertar]").click()`)
  await waitUntil(cdp, `document.querySelector("[data-insert-kind=screen]")`, "insert dialog")
  await sleep(500)
  await cdp.ev(`document.querySelector("[data-insert-kind=screen]").click()`)
  await sleep(800)
  save("insertar", (await cdp.send("Page.captureScreenshot", image)).result.data)
  // The slides, alone, from the editor.
  await capture(cdp, "/culto", { width: 1440, height: 900, scale: 1, mobile: false, setup, image, ready: `document.querySelectorAll(".culto-screen").length > 5` })
  for (const [id, name] of [["b", "tv-himno"], ["d", "tv-sermon"]]) {
    await cdp.ev(`document.querySelector("[data-item-id=${id}] [data-order-choose]").click()`)
    await sleep(1200)
    const [x, y, width, height] = await cdp.ev(`(() => { const r = document.querySelector(".edit-slide .culto-screen").getBoundingClientRect(); return [r.x, r.y, r.width, r.height] })()`)
    save(name, (await cdp.send("Page.captureScreenshot", { ...image, clip: { x, y, width, height, scale: 1600 / width } })).result.data)
  }

  // As linkPreview: the words and the phone fall inside the centred square.
  const file = name => `data:image/webp;base64,${readFileSync(`public/img/android/${name}.webp`).toString("base64")}`
  const og = `<div style="position:relative;width:1200px;height:630px;color:#fff;overflow:hidden;display:flex;flex-direction:column;align-items:center;text-align:center;background:radial-gradient(520px 420px at 8% 36%,rgb(110 86 226/.42),transparent 70%),radial-gradient(520px 360px at 94% 0%,rgb(244 183 64/.26),transparent 70%),radial-gradient(760px 340px at 50% 70%,rgb(110 86 226/.34),transparent 70%),${NIGHT}">
    <div style="display:flex;align-items:center;gap:14px;margin-top:34px">
      <div style="width:50px;height:50px;border-radius:12px;background:${BRAND};display:grid;place-items:center">${mark(35)}</div>
      <div style="font:700 30px/1 Literata,Georgia,serif;letter-spacing:-.005em">Acapela para Android</div>
    </div>
    <div style="margin-top:22px;font:700 54px/1.05 Literata,Georgia,serif;letter-spacing:-.02em">El culto en tu mano,<br>la Palabra en la pantalla.</div>
    <div style="position:absolute;top:246px;left:96px;padding:9px;border:1px solid #4a4270;border-radius:20px;background:#0b0917"><img src="${file("tv-himno")}" style="display:block;width:760px;border-radius:12px"></div>
    <div style="position:absolute;top:282px;left:752px">${phone(file("vivo"), 200)}</div>
  </div>`
  writeFileSync("public/img/android-og.jpg", await render(cdp, og, 1200, 630, { jpeg: 86 }))
  console.log("✓ img/android-og.jpg")
}

try {
  const cdp = await connect()
  if (!HOME_ONLY && !ANDROID_ONLY)
    await icons(cdp)
  if (!ICONS_ONLY && !ANDROID_ONLY)
    await homeImages(cdp)
  if (!ICONS_ONLY && !HOME_ONLY)
    await androidImages(cdp)
  if (!ICONS_ONLY && !HOME_ONLY && !ANDROID_ONLY) {
    // After the home's images: it shows one of them.
    await linkPreview(cdp)
    await screenshots(cdp)
  }
  cdp.ws.close()
}
catch (err) {
  console.error("ERROR:", err)
  process.exitCode = 1
}
finally {
  chrome.kill()
  server?.kill()
}
