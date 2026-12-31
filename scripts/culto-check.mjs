// Culto, phase 1, in a real Chrome: a service with a welcome screen, a hymn,
// a reading, long announcements and a quote becomes its screens (long text
// split across screens); the live console goes through all of them in
// order; something inserted "now" is shown and → comes back to where the
// service was; the projector window draws what is live.
//
// Prereqs: pnpm generate (with the Bible data in data/biblias/), Google
// Chrome (or CHROME=<path>). SHOTS=<dir> also saves screenshots.
// Run: pnpm pwa:check:culto

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3230
// BIBLE_CHECK_ORIGIN=https://staging.acapela.app checks a deployed site instead.
const ORIGIN = process.env.BIBLE_CHECK_ORIGIN ?? `http://localhost:${PORT}`

function pass(msg) {
  console.log(`✓ ${msg}`)
}
function fail(msg) {
  console.log(`✗ ${msg}`)
  process.exitCode = 1
}

// The static site, as in production (Dockerfile: nuxt generate + nginx):
// files from .output/public, unknown paths fall back to the SPA shell.
const PUBLIC = path.resolve(".output/public")
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8" }
const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, ORIGIN).pathname)
  let file = path.join(PUBLIC, urlPath)
  if (!file.startsWith(PUBLIC))
    return res.writeHead(403).end()
  if (urlPath.endsWith("/"))
    file = path.join(file, "index.html")
  const exists = await stat(file).then(s => s.isFile()).catch(() => false)
  if (!exists) {
    if (path.extname(urlPath))
      return res.writeHead(404).end()
    file = path.join(PUBLIC, "200.html")
    if (!await stat(file).catch(() => false))
      file = path.join(PUBLIC, "index.html")
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Content-Length": (await stat(file)).size })
  createReadStream(file).pipe(res)
})
let serverReady = false
if (process.env.BIBLE_CHECK_ORIGIN)
  serverReady = true
else
  server.listen(PORT, () => {
    serverReady = true
  })

const PROFILE = "/tmp/pwa-chrome-validation-culto"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome([
  // Desktop width: Bibles and Culto are only shown on large screens.
  "--window-size=1280,900",
  "--disable-gpu",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`,
  `--remote-debugging-port=${PORT + 1}`,
  "--remote-allow-origins=*",
  "about:blank",
])

/** Minimal CDP session on one page target. */
async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data)
    if (process.env.DEBUG && (msg.method === "Runtime.exceptionThrown" || (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type))))
      console.log("  [page]", JSON.stringify(msg.params.exceptionDetails?.exception?.description ?? msg.params.args?.map(a => a.value ?? a.description)).slice(0, 400))
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error
        ? reject(new Error(msg.error.message))
        : resolve(msg.result)
    }
  })
  await new Promise(r => ws.addEventListener("open", r, { once: true }))
  // A page that stops answering fails the check instead of hanging it.
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id
    const timer = setTimeout(() => {
      pending.delete(msgId)
      reject(new Error(`${method}: la página no respondió en 30 s`))
    }, 30000)
    pending.set(msgId, { resolve: (v) => { clearTimeout(timer); resolve(v) }, reject: (e) => { clearTimeout(timer); reject(e) } })
    ws.send(JSON.stringify({ id: msgId, method, params }))
  })
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const waitFor = async (expression, timeoutMs = 60000) => {
    const end = Date.now() + timeoutMs
    while (Date.now() < end) {
      const value = await evaluate(expression).catch(() => null)
      if (value)
        return value
      await sleep(250)
    }
    throw new Error(`timeout esperando: ${expression}`)
  }
  const goto = async (url) => {
    // In front, as for the person using it: a hidden tab gets no animation
    // frames (dragging, pdf.js, screenshots wait on them).
    await send("Page.bringToFront")
    await send("Page.navigate", { url })
    await sleep(500)
    await waitFor("document.readyState === 'complete'")
  }
  await send("Page.enable")
  await send("Runtime.enable")
  await send("Network.enable")
  await send("DOM.enable")
  return { send, evaluate, waitFor, goto, close: () => ws.close() }
}

async function newPage(url) {
  const res = await fetch(`http://localhost:${PORT + 1}/json/new?about:blank`, { method: "PUT" })
  const target = await res.json()
  const page = await connect(target.webSocketDebuggerUrl)
  await page.goto(url)
  return page
}


const SHOTS = process.env.SHOTS
async function shot(page, name) {
  if (!SHOTS)
    return
  const s = await page.send("Page.captureScreenshot", { format: "png" })
  writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(s.data, "base64"))
}
async function key(page, k, code = k, vk = k.toUpperCase().charCodeAt(0)) {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k.length === 1 ? k : undefined })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk })
  await sleep(400)
}
const right = page => key(page, "ArrowRight", "ArrowRight", 39)
const liveLabel = page => page.evaluate(`(document.querySelector('#v-live')?.innerText ?? '').toUpperCase()`)
function check(ok, msg) {
  ok ? pass(msg) : fail(msg)
}

try {
  for (let i = 0; i < 40 && !serverReady; i++) await sleep(250)
  for (let i = 0; i < 40; i++) {
    if (await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.ok).catch(() => false))
      break
    await sleep(250)
  }
  const songs = await fetch(`${ORIGIN}/songs/manifest.json`).then(r => r.json())
  const books = songs.songbooks ?? songs
  const sb = books.find(s => s.id.includes("nogales")) ?? books[0]
  const page = await newPage(`${ORIGIN}/`)
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  const culto = {
    id: "check",
    title: "Culto de prueba",
    date: today(),
    updatedAt: Date.now(),
    // Already put in sections once: its welcome and notices stay loose, as
    // the rest of this check expects (the grouping is checked on its own).
    momentSections: 1,
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12, notes: "Cantarlo dos veces." },
      { id: "c", kind: "reading", reference: "Sal 46:1-7", versionId: "rvr1960", mode: "fit" },
      { id: "d", kind: "screen", layout: "text", eyebrow: "Anuncios", title: "Esta semana", reference: "", body: `Miércoles 19:30 · Estudio bíblico.\nSábado 10:00 · Limpieza del templo.\n\n${"La ofrenda especial de diciembre será para la obra en el interior del país. ".repeat(8)}` },
      { id: "e", kind: "screen", layout: "quote", eyebrow: "Santa Cena", title: "«Haced esto en memoria de mí».", body: "", reference: "1 Corintios 11:24" },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)

  // A service saved before: its loose welcome and notices go in their
  // sections, once; one of each, with their screens inside.
  {
    const old = { ...culto, id: "antes", title: "Culto anterior" }
    delete old.momentSections
    await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([old]))}); localStorage.setItem('cultoId', 'antes')`)
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor("document.querySelectorAll('section[aria-label^=\"Sección\"]').length === 2", 20000)
    const groups = await page.evaluate(`[...document.querySelectorAll('section[aria-label^="Sección"]')].map(s => s.getAttribute('aria-label') + ': ' + [...s.querySelectorAll('li[data-item-id]')].map(l => l.dataset.itemId).join(','))`)
    check(groups.join(" | ") === "Sección Bienvenida: a | Sección Anuncios: d", `al abrir un culto guardado, la bienvenida y los anuncios quedan en su sección (${groups.join(" | ")})`)
  }
  await page.evaluate(`localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)

  // Editor
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li').length === 5", 20000)
  await page.waitFor("!document.querySelector('[aria-label=Preparando]')", 30000)
  const counts = await page.evaluate(`[...document.querySelectorAll('ol li')].map(l => Number((l.innerText.match(/(\\d+) diapositivas?/) ?? [])[1] ?? 0))`)
  check(counts[0] === 1, `bienvenida: 1 pantalla (${counts[0]})`)
  check(counts[1] >= 2, `himno 12: ${counts[1]} pantallas, una por estrofa`)
  check(counts[2] >= 2, `Salmo 46:1-7 repartido en ${counts[2]} pantallas`)
  check(counts[3] >= 2, `anuncios largos repartidos en ${counts[3]} pantallas`)
  check(counts[4] === 1, `Santa Cena: 1 pantalla (${counts[4]})`)
  const total = counts.reduce((a, b) => a + b, 0)
  await shot(page, "editor")
  // One list, with each element's first slide; and the whole editor in the
  // window, whatever its size: the page never scrolls, each part does.
  const head = await page.evaluate(`({ total: document.querySelector('[data-slides-total]').innerText.trim(), all: !!document.querySelector('[data-all-slides]'), thumbs: document.querySelectorAll('.c-order li .order-thumb .culto-screen').length, map: !!document.querySelector('[data-strip-item]') })`)
  check(head.total === `${total} diapositivas` && head.all && head.thumbs === 5 && !head.map, `una sola lista, con una miniatura por elemento, el total y «Ver todas» (${JSON.stringify(head)})`)
  for (const [width, height] of [[1024, 768], [1280, 640], [1440, 900], [1920, 1080]]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
    await sleep(400)
    const fit = await page.evaluate(`(() => { const pg = document.querySelector('.page-scroll'); const inside = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return !!r?.width && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1 }; return { page: pg.scrollHeight - pg.clientHeight, slide: inside('.edit-slide'), add: inside('.add-bar'), row: new Set([...document.querySelectorAll('.add-bar__button')].map(b => Math.round(b.getBoundingClientRect().top))).size, order: inside('.c-order'), settings: inside('[data-settings]') } })()`)
    check(fit.page <= 1 && fit.slide && fit.add && fit.row === 1 && fit.order && fit.settings, `a ${width}×${height}, el orden, la diapositiva, «Añadir» y los ajustes caben sin desplazar la página (${JSON.stringify(fit)})`)
  }
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(300)

  // Every group of the two grids of the bar has its title.
  for (const [button, first] of [["[data-add-screen]", "momentos del culto"], ["[data-add-slides]", "plantillas"], ["[data-add-message]", "mensaje sobre la pantalla"]]) {
    await page.evaluate(`document.querySelector('${button}').click()`)
    await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
    await sleep(400)
    const heads = await page.evaluate("[...document.querySelectorAll('[data-add-grid] section')].map(s => s.querySelector('h3')?.innerText.trim().toLowerCase() ?? '')")
    check(heads[0] === first && heads.every(Boolean), `cada grupo del popover tiene su título (${heads.join(" · ")})`)
    await shot(page, `anadir-${button.slice(10, -1)}`)
    await key(page, "Escape", "Escape", 27)
    await page.waitFor("!document.querySelector('[data-add-grid]')", 5000)
  }

  // The editor's three parts: two lines to drag between them, the order
  // shrunk to its handles and tiles, and all of it kept on this device.
  await page.evaluate(`document.querySelector('ol li [data-order-choose]').click()`)
  await page.waitFor("document.querySelectorAll('[data-resize-handle]').length === 2", 5000)
  const widthOf = sel => page.evaluate(`Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().width)`)
  const orderBefore = await widthOf(".c-order")
  await page.evaluate(`document.querySelectorAll('[data-resize-handle]')[0].focus()`)
  for (let i = 0; i < 4; i++) await key(page, "ArrowRight", "ArrowRight", 39)
  const orderAfter = await widthOf(".c-order")
  check(orderAfter - orderBefore === 64, `el separador del orden lo ensancha desde el teclado (${orderBefore} → ${orderAfter} px)`)
  const settingsBox = "[data-settings]"
  const previewBox = "[data-guia=culto-pantallas]"
  const leftOf = sel => page.evaluate(`Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().left)`)
  const settingsBefore = await widthOf(settingsBox)
  const preview0 = await widthOf(previewBox)
  check(settingsBefore === 352 && preview0 > settingsBefore && await leftOf(previewBox) < await leftOf(settingsBox), `la vista previa en el centro, con el ancho; los ajustes a la derecha (${preview0} / ${settingsBefore} px)`)
  await page.evaluate(`document.querySelectorAll('[data-resize-handle]')[1].focus()`)
  for (let i = 0; i < 2; i++) await key(page, "ArrowLeft", "ArrowLeft", 37)
  const settingsAfter = await widthOf(settingsBox)
  check(settingsAfter - settingsBefore === 32, `el de los ajustes los ensancha hacia la izquierda, y la vista previa cede (${settingsBefore} → ${settingsAfter} px)`)
  // It cannot be shrunk; a device that had it shrunk shows it whole, as wide as it was.
  await page.evaluate(`(() => { const l = JSON.parse(localStorage.getItem('culto-editor-layout')); localStorage.setItem('culto-editor-layout', JSON.stringify({ ...l, orderCompact: true })) })()`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li [data-row-title]').length === 5", 15000)
  await sleep(400)
  check(await widthOf(".c-order") === orderAfter && await page.evaluate("!document.querySelector('[data-order-compact]')"), `el orden no se encoge: siempre entero, con el ancho que se le dio (${orderAfter} px)`)
  await page.evaluate(`document.querySelectorAll('[data-resize-handle]')[0].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`)
  await sleep(300)
  check(await widthOf(".c-order") === 312, "doble clic en el separador lo deja como al principio")
  await page.evaluate(`localStorage.removeItem('culto-editor-layout')`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li').length === 5", 20000)
  await page.waitFor("!document.querySelector('[aria-label=Preparando]')", 30000)

  // Live console
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('#v-live')", 20000)
  await page.waitFor(`document.querySelector('#v-live').innerText.toUpperCase().includes('NOS ALEGRA')`, 20000)
  pass("la consola empieza por la bienvenida")
  await right(page)
  check((await liveLabel(page)).includes("12"), `→ pasa al himno: ${await liveLabel(page)}`)
  // Movement: the background is a layer of its own, which stays from one
  // verse to the next; only the texts come in (rising, by default).
  const bgBefore = await page.evaluate("(() => { const b = document.querySelector('[data-live-present] .live-screen__bg'); if (b) b.dataset.mark = 'antes'; return { own: !!b?.querySelector('.projection-bg'), inner: getComputedStyle(document.querySelector('[data-live-present] .live-screen__layer .projection-bg') ?? document.body).display } })()")
  await right(page)
  await sleep(120)
  const entered = await page.evaluate("(() => { const l = document.querySelector('[data-live-present] .live-screen__layer--entering .projection-lyric'); return { anim: l ? getComputedStyle(l).animationName : '', same: document.querySelector('[data-live-present] .live-screen__bg')?.dataset.mark === 'antes' } })()")
  check(bgBefore.own && bgBefore.inner === "none", `el fondo va en su propia capa, bajo las pantallas (${JSON.stringify(bgBefore)})`)
  check(entered.anim === "text-rise" && entered.same, `de una estrofa a otra el fondo se queda y la letra entra subiendo (${JSON.stringify(entered)})`)
  await sleep(1800)
  check(await page.evaluate("!document.querySelector('[data-live-present] .live-screen__layer--entering')"), "pasada la entrada, la pantalla queda quieta (un clic después no vuelve a entrar)")
  const before = await liveLabel(page)
  const notes = await page.evaluate(`document.body.innerText.includes('Cantarlo dos veces.')`)
  check(notes, "se ven las notas del himno")

  // Insert "now" and come back
  await key(page, "i", "KeyI")
  await page.waitFor("document.querySelector('[role=dialog] textarea')", 5000)
  await page.evaluate(`(() => { const t = document.querySelector('[role=dialog] textarea'); t.value = 'jn 3:16'; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await page.waitFor(`[...document.querySelectorAll('[role=option]')].some(o => o.innerText.includes('Juan 3:16'))`, 10000)
  pass("«jn 3:16» se reconoce como Juan 3:16")
  await shot(page, "insertar")
  await page.evaluate(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Insertar').click()`)
  await page.waitFor(`document.querySelector('#v-live').innerText.toUpperCase().includes('JUAN 3:16')`, 20000)
  pass("insertado ahora: en pantalla Juan 3:16")
  // The console ignores keys while a dialog is open, and it is still
  // closing (its leave transition) right after "Insertar".
  await page.waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await right(page)
  const after = await liveLabel(page)
  check(after.includes("12") && after !== before, `→ vuelve al himno donde estaba: ${after}`)

  // «Presentar aquí»: no buttons over the screen; a tap on its right half
  // goes on, on its left half back; a swipe down leaves.
  {
    const box = sel => page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
    const press = async (x, y, to = { x, y }) => {
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
      await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 })
      for (let i = 1; i <= 6; i++)
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + (to.x - x) * i / 6, y: y + (to.y - y) * i / 6, button: "left", buttons: 1 })
      await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", buttons: 0, clickCount: 1 })
    }
    const middle = async (sel) => {
      const r = await box(sel)
      await press(r.x + r.w / 2, r.y + r.h / 2)
    }
    await middle("[data-options-button]")
    await page.waitFor("document.querySelector('[role=menuitem][data-present-here]')", 5000)
    await sleep(300)
    await middle("[role=menuitem][data-present-here]")
    await page.waitFor("!!document.fullscreenElement", 5000)
    // The menu lets go of the page once it has closed.
    await page.waitFor("!document.querySelector('[role=menu]')", 5000)
    await sleep(300)
    const start = await liveLabel(page)
    const live = await box("[data-live-present]")
    await press(live.x + live.w * 0.8, live.y + live.h / 2)
    await page.waitFor(`document.querySelector('#v-live') && ${JSON.stringify(start)} !== (document.querySelector('#v-live').innerText)`, 5000).catch(() => {})
    const onward = await liveLabel(page)
    await press(live.x + live.w * 0.2, live.y + live.h / 2)
    await sleep(500)
    const back = await liveLabel(page)
    check(onward !== start && back === start, `«Presentar aquí»: un toque a la derecha avanza, a la izquierda vuelve (${start} → ${onward} → ${back})`)
    await press(live.x + live.w / 2, live.y + live.h * 0.2, { x: live.x + live.w / 2, y: live.y + live.h * 0.8 })
    await page.waitFor("!document.fullscreenElement", 5000)
    pass("y deslizar hacia abajo lo deja")
  }

  // Projector window
  const proj = await newPage(`${ORIGIN}/projector`)
  await sleep(1500)
  const drawn = await proj.evaluate(`document.querySelector('.projection-lyric')?.innerText ?? document.querySelector('.page-host')?.innerText ?? ''`)
  check(drawn.length > 10, `el proyector dibuja la pantalla en vivo: «${drawn.slice(0, 40)}…»`)
  await shot(proj, "proyector")
  const status = await page.evaluate(`document.body.innerText.includes('Proyector conectado')`)
  check(status, "la consola ve el proyector conectado")

  // Its button again ends it: one opened by hand stays, with nothing on it;
  // one opened by the console closes, also after reloading the console.
  const projectorButton = async () => {
    await page.send("Page.bringToFront")
    const r = await page.evaluate("(() => { const r = document.querySelector('[data-guia=vivo-proyector]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()")
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
      await page.send("Input.dispatchMouseEvent", { type, ...r, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 })
  }
  const projectorSays = (text, ms = 10000) => page.waitFor(`document.querySelector('[data-guia=vivo-proyector]')?.innerText.includes('${text}')`, ms)
  const projectors = async () => (await fetch(`http://localhost:${PORT + 1}/json`).then(r => r.json())).filter(t => t.type === "page" && t.url.endsWith("/projector")).length
  await projectorButton()
  await projectorSays("Abrir proyector")
  await proj.waitFor("document.body.innerText.includes('La proyección terminó')", 5000)
  await sleep(3000)
  await projectorSays("Abrir proyector")
  pass("el botón del proyector lo desconecta, y no vuelve a conectarse solo")
  const byHand = await projectors()
  await projectorButton()
  await projectorSays("Proyector conectado")
  check(await projectors() === byHand + 1, "otra vez: abre su ventana y se conecta")
  await page.goto(`${ORIGIN}/culto/vivo`)
  await projectorSays("Proyector conectado", 20000)
  await projectorButton()
  await projectorSays("Abrir proyector")
  await sleep(1000)
  check(await projectors() === byHand, "conectado, el botón cierra la ventana, también tras recargar la consola")

  const totalNow = await page.evaluate(`[...document.querySelectorAll('nav[aria-label="Orden del culto"] .order-fix-row')].length`)
  check(totalNow === 6, `el orden tiene 6 elementos con el insertado (${totalNow}); ${total} pantallas antes de insertar`)

  // ---------------------------------------------------------- editor: drag and the screen manager
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li').length === 6", 20000)
  await page.waitFor("!document.querySelector('[aria-label=Preparando]')", 30000)
  const labels = () => page.evaluate(`[...document.querySelectorAll('ol li [data-row-title]')].map(l => l.innerText.trim())`)
  // Brought into the window first: the preview in the middle is taller, and its
  // strip may start under the window's edge.
  const center = sel => page.evaluate(`(() => { ${sel}.scrollIntoView({ block: 'nearest' }); const r = ${sel}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  // Just inside the top-left corner: dropping there puts it before.
  const corner = sel => page.evaluate(`(() => { const r = ${sel}.getBoundingClientRect(); return { x: r.x + 12, y: r.y + 6 } })()`)
  async function drag(from, to) {
    const move = (x, y, buttons = 1) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: buttons ? "left" : "none", buttons })
    await move(from.x, from.y, 0)
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: from.x, y: from.y, button: "left", buttons: 1, clickCount: 1 })
    await sleep(120)
    // A few pixels first (Sortable starts dragging after a small move), then the way there.
    await move(from.x + 3, from.y + 3)
    await sleep(60)
    for (let i = 1; i <= 20; i++) {
      await move(from.x + (to.x - from.x) * i / 20, from.y + (to.y - from.y) * i / 20)
      await sleep(30)
    }
    await sleep(250)
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", buttons: 0, clickCount: 1 })
    await sleep(900)
  }
  // Readings and texts are measured after the page opens; drag once the
  // list has settled, as a person would.
  await sleep(2000)
  // The last element (Santa Cena) dragged by its handle above the first.
  await drag(await center("document.querySelectorAll('ol li .block-handle .order-row__grip')[5]"), await corner("document.querySelectorAll('ol li')[0]"))
  const order = await labels()
  check(order[0]?.includes("Haced"), `arrastrar: Santa Cena pasa al primer lugar (${order.slice(0, 2).join(" · ")})`)

  // The stage shows the chosen screen; the strip below has one thumbnail
  // per screen ([data-screen]), and the actions work on the chosen one.
  const thumbs = "document.querySelectorAll('[data-screen]')"
  const pressStage = label => page.evaluate(`[...document.querySelectorAll('section[aria-label="Diapositivas del elemento"] button')].find(b => b.innerText.trim() === ${JSON.stringify(label)})?.click()`)

  // Hymn: hide its first screen; its verses keep the songbook's order.
  await page.evaluate(`[...document.querySelectorAll('ol li button')].find(b => b.innerText.includes('El nombre de Dios'))?.click()`)
  await page.waitFor(`${thumbs}.length >= 4`, 10000)
  const hymnScreens = await page.evaluate(`${thumbs}.length`)
  await page.evaluate(`${thumbs}[0].click()`)
  await sleep(300)
  await pressStage("Ocultar")
  await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes('El nombre de Dios') && l.innerText.includes('${hymnScreens - 1} diapositivas'))`, 10000)
  pass(`ocultar una estrofa: el himno queda con ${hymnScreens - 1} pantallas`)
  const hymnFirst = await page.evaluate(`${thumbs}[0].querySelector('.projection-lyric')?.innerText.slice(0, 20)`)
  await drag(await center(`${thumbs}[1]`), await corner(`${thumbs}[0]`))
  const hymnStill = await page.evaluate(`${thumbs}[0].querySelector('.projection-lyric')?.innerText.slice(0, 20)`)
  const hint = await page.evaluate(`document.querySelector('section[aria-label="Diapositivas del elemento"]').innerHTML.includes('Arrastra para cambiar el orden')`)
  check(hymnStill === hymnFirst && !hint, `un himno no se reordena al arrastrar sus estrofas («${hymnStill}»)`)
  await page.evaluate(`[...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? '').startsWith('Restablecer'))?.click()`)
  await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes('El nombre de Dios') && l.innerText.includes('${hymnScreens} diapositivas'))`, 10000)
  pass(`restablecer: el himno vuelve a sus ${hymnScreens} pantallas`)

  // Reading: start a new screen inside the first one.
  await page.evaluate(`[...document.querySelectorAll('ol li button')].find(b => b.innerText.includes('Salmos'))?.click()`)
  await page.waitFor("[...document.querySelectorAll('button')].some(b => b.innerText.includes('Partir'))", 15000)
  const readingBefore = await page.evaluate(`${thumbs}.length`)
  await page.evaluate(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('Partir')).click()`)
  await page.waitFor("document.querySelector('[role=menuitem]')", 5000)
  await page.evaluate(`document.querySelector('[role=menuitem]').click()`)
  await page.waitFor(`${thumbs}.length === ${readingBefore + 1}`, 15000)
  pass(`partir: la lectura pasa de ${readingBefore} a ${readingBefore + 1} pantallas`)
  await page.evaluate(`${thumbs}[1].click()`)
  await sleep(300)
  const canJoin = await page.evaluate(`[...document.querySelectorAll('button')].some(b => b.innerText.includes('Unir con la anterior'))`)
  check(canJoin, "la pantalla nueva ofrece «Unir con la anterior»")
  // A reading's screens can be dragged into another order.
  const readingSecond = await page.evaluate(`${thumbs}[1].innerText.trim().slice(0, 20)`)
  await drag(await center(`${thumbs}[1]`), await corner(`${thumbs}[0]`))
  const readingFirst = await page.evaluate(`${thumbs}[0].innerText.trim().slice(0, 20)`)
  check(readingFirst === readingSecond, `arrastrar una pantalla de la lectura: la segunda pasa adelante («${readingFirst}»)`)
  await shot(page, "gestor")

  // ---------------------------------------------------------- the church: in sight, invited once, in Ajustes
  const church = () => page.evaluate("!!document.querySelector('[data-church-invite]')")
  check(await church(), "sin nombre ni logo, una línea arriba invita a ponerlos")
  await page.evaluate(`[...document.querySelectorAll('[data-church-invite] button')].find(b => b.innerText.includes('Personalizar')).click()`)
  await page.waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d => d.innerText.includes('Tema de la iglesia'))`, 5000)
  pass("«Personalizar» abre el tema de la iglesia")
  await page.evaluate("document.querySelector('[data-theme-motion]').scrollIntoView()")
  await page.evaluate("document.querySelector('[data-motion-text=cascade]').click()")
  await page.evaluate("document.querySelector('[data-motion-background=zoom]').click()")
  await sleep(400)
  await shot(page, "movimiento")
  const motion = await page.evaluate("({ stored: JSON.parse(localStorage.getItem('cultoTheme') || '{}').motion, preview: document.querySelector('[data-motion-preview] .live-screen')?.className ?? '' })")
  check(motion.stored?.text === "cascade" && motion.stored?.background === "zoom" && /text-cascade/.test(motion.preview) && /bg-zoom/.test(motion.preview), `«Movimiento en las pantallas»: «Uno tras otro» y «Acercarse» se guardan en el tema y se ven en la prueba (${JSON.stringify(motion.stored)})`)
  await key(page, "Escape", "Escape", 27)
  await sleep(400)
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('[data-live-present] .live-screen__bg .projection-bg')", 20000)
  const liveMotion = await page.evaluate("(() => { const s = document.querySelector('[data-live-present] .live-screen'); return { cls: s.className, anim: getComputedStyle(s.querySelector('.live-screen__bg .projection-bg')).animationName } })()")
  check(/text-cascade/.test(liveMotion.cls) && liveMotion.anim === "bg-zoom", `y la pantalla en vivo los usa (${liveMotion.anim})`)
  await page.evaluate("(() => { const t = JSON.parse(localStorage.getItem('cultoTheme') || '{}'); delete t.motion; localStorage.setItem('cultoTheme', JSON.stringify(t)) })()")
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-church-invite] button')", 20000)
  await page.evaluate(`[...document.querySelectorAll('[data-church-invite] button')].find(b => b.innerText.includes('Ahora no')).click()`)
  await sleep(200)
  check(!await church(), "«Ahora no» quita la invitación")
  await page.evaluate("document.querySelector('[data-guia=culto-menu]').click()")
  await page.waitFor("[...document.querySelectorAll('[role=menuitem]')].some(m => m.innerText.includes('Tema de la iglesia'))", 5000)
  pass("y el tema de la iglesia sigue en «Opciones»")
  await page.goto(`${ORIGIN}/settings`)
  await page.waitFor("document.querySelector('[data-settings-church] button')", 15000)
  await page.evaluate(`document.querySelector('[data-settings-church] button').click()`)
  await page.waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d => d.innerText.includes('Tema de la iglesia'))`, 5000)
  await page.evaluate(`document.querySelector('[role=dialog] input').focus()`)
  await page.send("Input.insertText", { text: "Iglesia del Ajuste" })
  await sleep(300)
  await key(page, "Escape", "Escape", 27)
  await sleep(400)
  const settingsName = await page.evaluate(`document.querySelector('[data-settings-church]').innerText`)
  check(settingsName.includes("Iglesia del Ajuste"), "en Ajustes, «Tu iglesia» abre el mismo tema y muestra el nombre")
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-guia=culto-menu]')", 15000)
  check(!await church(), "con el nombre puesto, el editor ya no invita")
  await shot(page, "iglesia")

  // ---------------------------------------------------------- theme, slides from a PDF, logo
  await page.evaluate(`localStorage.setItem('cultoTheme', JSON.stringify({ churchName: 'Iglesia de Prueba', background: { kind: 'color', color: '#f0eadc' }, accent: '#a9a6fa', font: 'literata' }))`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li').length === 6", 20000)
  await page.evaluate(`[...document.querySelectorAll('ol li button')].find(b => b.innerText.includes('Esta semana'))?.click()`)
  await page.waitFor("document.querySelector('section[aria-label=\"Diapositivas del elemento\"] .page')", 15000)
  const themed = await page.evaluate(`(() => { const p = document.querySelector('section[aria-label="Diapositivas del elemento"] .page'); const cs = getComputedStyle(p); return { color: cs.color, font: cs.fontFamily, footer: p.querySelector('.page-footer')?.innerText ?? '' } })()`)
  check(themed.color === "rgb(27, 26, 34)", `tema claro: texto oscuro (${themed.color})`)
  check(themed.font.includes("Literata"), `tema: letra Literata (${themed.font.slice(0, 30)})`)
  check(themed.footer.includes("Iglesia de Prueba"), `tema: el nombre de la iglesia abajo («${themed.footer.trim()}»)`)

  // A two-page PDF becomes a "Diapositivas" element with two screens.
  const { root } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
  const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-slides-file]" })
  await page.send("DOM.setFileInputFiles", { nodeId, files: [path.resolve("scripts/fixtures/dos-diapositivas.pdf")] })
  await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes('Presentación') && l.innerText.includes('2 diapositivas'))`, 30000)
    .catch(async (err) => {
      console.log("  pantalla:", JSON.stringify(await page.evaluate("document.body.innerText.slice(0, 1500)")))
      throw err
    })
  pass("un PDF de 2 páginas se convierte en «Presentación» con 2 diapositivas")
  await page.waitFor("[...document.querySelectorAll('[data-screen] img')].filter(i => i.complete && i.naturalWidth > 0).length === 2", 15000)
  const size = await page.evaluate(`(() => { const i = document.querySelector('[data-screen] img'); return [i.naturalWidth, i.naturalHeight] })()`)
  check(size[0] === 1920, `cada página queda como imagen de ${size[0]}×${size[1]}`)
  await shot(page, "diapositivas")

  // A Markdown file, as in Slidev, becomes slides that are pages: a cover,
  // a quote and a list (the hidden one left out), with the church's look.
  const { root: rm } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
  const { nodeId: nm } = await page.send("DOM.querySelector", { nodeId: rm.nodeId, selector: "[data-slides-file]" })
  await page.send("DOM.setFileInputFiles", { nodeId: nm, files: [path.resolve("scripts/fixtures/diapositivas.md")] })
  await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes('La gracia de Dios') && l.innerText.includes('3 diapositivas'))`, 20000)
    .catch(async (err) => {
      console.log("  pantalla:", JSON.stringify(await page.evaluate("document.body.innerText.slice(0, 1500)")))
      throw err
    })
  pass("un .md al estilo Slidev se convierte en «La gracia de Dios» con 3 pantallas (la oculta no)")
  const mdPages = await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].map(p => p.className.match(/page--(\\w+)/)?.[1])`)
  check(mdPages.join() === "title,quote,text", `portada, cita y texto (${mdPages.join(", ")})`)
  const mdList = await page.evaluate(`(() => { const p = [...document.querySelectorAll('[data-screen] .page--text')].at(-1); return { items: p?.querySelectorAll('li').length ?? 0, script: !!p?.querySelector('script'), text: p?.innerText ?? '' } })()`)
  check(mdList.items === 3 && !mdList.script && mdList.text.includes("Para gloria de Dios"), `la lista con sus 3 puntos, sin el script (${mdList.items}, script: ${mdList.script})`)
  check(!(await page.evaluate("document.title")).includes("hackeado"), "el HTML del archivo no se ejecuta")
  const quoteRef = await page.evaluate(`document.querySelector('[data-screen] .page--quote .page-reference')?.innerText ?? ''`)
  check(quoteRef.includes("Efesios 2:8"), `la cita con su referencia («${quoteRef}»)`)
  // The slides are written in their own screen: the slides, the view of the
  // chosen one and the text, side by side (CultoMarkdownEditor).
  await page.evaluate(`document.querySelector('[data-markdown-open]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-editor] textarea[data-markdown-text]')`, 10000)
  await page.evaluate(`document.querySelector('[data-markdown-tab=text]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-band]')`, 5000)
  const editorParts = await page.evaluate(`(() => { const e = document.querySelector('[data-markdown-editor]'); return { rail: e.querySelectorAll('[data-markdown-rail-slide]').length, view: e.querySelectorAll('[data-markdown-preview] .page').length, band: !!e.querySelector('[data-markdown-band]') } })()`)
  check(editorParts.rail === 4 && editorParts.view >= 1 && editorParts.band, `«Editar las diapositivas»: la lista (${editorParts.rail}), la vista y el texto con la diapositiva marcada`)
  // Writing one more slide in the editor adds a screen.
  await page.evaluate(`(() => { const t = document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea'); t.value += '\\n\\n---\\n\\n## Una más\\n\\nTexto nuevo'; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await page.waitFor(`document.querySelectorAll('[data-screen] .page').length === 4`, 15000)
  pass("escribir «---» y otra diapositiva en el editor agrega una pantalla")
  // <v-clicks> (here without blank lines around the list) and <v-click>:
  // one more screen for each click, what comes later in its place, unseen.
  await page.evaluate(`(() => { const t = document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea'); t.value += '\\n\\n---\\n\\n## Paso a paso\\n\\n<v-clicks>\\n- Uno\\n- Dos\\n- Tres\\n</v-clicks>\\n\\n<v-click>\\n\\nAmén\\n\\n</v-click>'; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await page.waitFor(`document.querySelectorAll('[data-screen] .page').length === 9`, 15000)
    .catch(async (err) => {
      console.log("  pantallas:", await page.evaluate("document.querySelectorAll('[data-screen] .page').length"))
      throw err
    })
  pass("<v-clicks> con tres puntos y un <v-click>: cinco pantallas de la misma diapositiva")
  const clicks = await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].slice(4).map(p => [...p.querySelectorAll('.page-body > *')].filter(e => getComputedStyle(e).visibility === 'visible').length + '/' + p.querySelectorAll('.page-body > *').length)`)
  check(clicks.join() === "0/4,1/4,2/4,3/4,4/4", `cada clic muestra uno más, los demás ya en su lugar (${clicks.join(" ")})`)
  const clickTitle = await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].slice(4).every(p => p.querySelector('.page-title')?.innerText === 'Paso a paso' && !p.innerText.includes('v-click'))`)
  check(clickTitle, "todas con su título y sin las etiquetas a la vista")
  await shot(page, "markdown-clics")

  // The slide where the cursor is, set by hand: the preview goes to it, and
  // what is chosen is written above it, between two «---».
  const TEXTAREA = "document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea')"
  const stageTitle = `document.querySelector('.edit-slide .page-title')?.innerText ?? ''`
  await page.evaluate(`(() => { const t = ${TEXTAREA}; t.focus(); const at = t.value.indexOf('## Tres verdades') + 4; t.setSelectionRange(at, at); t.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })) })()`)
  // Its settings, in «Diapositiva», the panel's first tab.
  await page.evaluate(`document.querySelector('[data-markdown-tab=slide]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-settings-panel] [data-markdown-slide]')`, 5000)
  await page.waitFor(`(document.querySelector('[data-markdown-panel]')?.innerText ?? '').includes('Tres verdades') && (${stageTitle}) === 'Tres verdades'`, 10000)
    .catch(async (err) => {
      console.log("  panel:", JSON.stringify(await page.evaluate(`[document.querySelector('[data-markdown-slide]')?.innerText, ${stageTitle}]`)))
      throw err
    })
  pass("con el cursor en «Tres verdades», el panel y la vista previa van a esa diapositiva")
  await page.evaluate(`document.querySelector('[data-markdown-slide] [role=radio][aria-label=Centro]').click()`)
  await page.waitFor(`/---\\nalign: center\\n---\\n\\n## Tres verdades/.test(${TEXTAREA}.value)`, 10000)
  await page.waitFor(`!!document.querySelector('.edit-slide .page--align-center')`, 10000)
  pass("«Centro» escribe align: center arriba de ella y la vista previa la centra")
  await page.evaluate(`document.querySelector('[data-element=background-1]').click()`)
  await page.waitFor(`!!document.querySelector('[data-element-edit=background-1] [role=radio]')`, 5000)
  await page.evaluate(`[...document.querySelectorAll('[data-element-edit] [role=radio]')].find(b => b.innerText.trim() === 'Color' || b.textContent.trim() === 'Color')?.click() ?? [...document.querySelectorAll('[data-element-edit] label')].find(l => l.innerText.trim() === 'Color').click()`)
  await page.waitFor(`/align: center\\nbackground: "#[0-9a-f]{6}"\\n---\\n\\n## Tres verdades/.test(${TEXTAREA}.value)`, 10000)
    .catch(async (err) => {
      console.log("  texto:", JSON.stringify(await page.evaluate(`${TEXTAREA}.value.slice(0, 400)`)))
      throw err
    })
  pass("un color de fondo se escribe entre comillas, como lo lee Slidev")
  await page.evaluate(`document.querySelector('[data-element-back]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-slide] [role=switch]')`, 5000)
  const slideScreens = await page.evaluate("document.querySelectorAll('[data-screen] .page').length")
  await page.evaluate(`document.querySelector('[data-markdown-slide] [role=switch]').click()`)
  await page.waitFor(`document.querySelectorAll('[data-screen] .page').length === ${slideScreens - 1} && /hide: true\\n---\\n\\n## Tres verdades/.test(${TEXTAREA}.value)`, 10000)
  pass("«No proyectar» la quita de las pantallas (hide: true)")
  await shot(page, "markdown-panel")
  await page.evaluate(`document.querySelector('[data-markdown-slide] [role=switch]').click()`)
  await page.waitFor(`document.querySelectorAll('[data-screen] .page').length === ${slideScreens} && !${TEXTAREA}.value.includes('hide: true\\n---\\n\\n## Tres')`, 10000)
  pass("y vuelve al desmarcarla, sin dejar la línea")
  // «Letras»: touching the title in the view chooses it; a colour is written
  // for the whole presentation, at the top of the first slide.
  await page.evaluate(`document.querySelector('[data-markdown-preview] .page-title').click()`)
  await page.waitFor(`!!document.querySelector('[data-letters-of=title]')`, 5000)
  await page.evaluate(`document.querySelector('[data-letters-color=gold]').click()`)
  await page.waitFor(`${TEXTAREA}.value.split('# La gracia')[0].includes('deck-style-title: gold')`, 5000)
    .catch(async (err) => {
      console.log("  texto:", JSON.stringify(await page.evaluate(`${TEXTAREA}.value.slice(0, 300)`)))
      throw err
    })
  await page.waitFor(`getComputedStyle(document.querySelector('[data-markdown-preview] .page-title')).color === 'rgb(232, 196, 106)'`, 10000)
  pass("«Letras»: el título tocado en la vista se elige, y su color va a toda la presentación (deck-style-title)")
  await page.evaluate(`document.querySelector('[data-letters-reset]').click()`)
  await page.waitFor(`!${TEXTAREA}.value.includes('deck-style-title')`, 5000)
  await page.evaluate(`document.querySelector('[data-element-back]').click()`)

  // Two columns (two-cols): what is before «::right::» on the left; a long
  // column goes on to another screen while the short one stays on the first.
  const points = Array.from({ length: 16 }, (_, i) => `- Punto ${i + 1}`).join("\\n")
  await page.evaluate(`(() => { const t = ${TEXTAREA}; t.value += '\\n\\n---\\nlayout: two-cols\\n---\\n\\n## Dos columnas\\n\\nA la izquierda\\n\\n::right::\\n\\n${points}'; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await page.waitFor(`[...document.querySelectorAll('[data-screen] .page')].filter(p => p.querySelector('.page-body--cols')).length >= 2`, 15000)
    .catch(async (err) => {
      console.log("  columnas:", await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].map(p => p.querySelectorAll('.md-col').length).join()`))
      throw err
    })
  const cols = await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].filter(p => p.querySelector('.page-body--cols')).map(p => [...p.querySelectorAll('.md-col')].map(c => c.querySelectorAll('li').length + (c.innerText.includes('A la izquierda') ? 'i' : '')).join('|'))`)
  check(cols.length >= 2 && cols[0].startsWith("0i|") && cols.slice(1).every(c => c.startsWith("0|")) && cols.reduce((n, c) => n + Number(c.split("|")[1]), 0) === 16, `two-cols: la izquierda en la primera, los 16 puntos repartidos a la derecha en ${cols.length} pantallas (${cols.join(" · ")})`)
  await page.evaluate(`[...document.querySelectorAll('[data-screen]')].find(s => s.querySelector('.page-body--cols'))?.click()`)
  await sleep(600)
  await shot(page, "markdown-columnas")

  // A ```mermaid diagram is drawn (an SVG with its words), in the colours of
  // the screen; one with an error says so, with its code.
  await page.evaluate(`(() => { const t = ${TEXTAREA}; t.value += '\\n\\n---\\n\\n## El camino\\n\\n\`\`\`mermaid\\nflowchart LR\\n  A[Pecado] --> B[Cruz] --> C[Vida]\\n\`\`\`\\n\\n---\\n\\n## Roto\\n\\n\`\`\`mermaid\\nflowchart LR\\n  A[[[ --> \\n\`\`\`'; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await page.waitFor(`[...document.querySelectorAll('[data-screen] .md-diagram svg')].some(s => s.textContent.includes('Cruz'))`, 30000)
    .catch(async (err) => {
      console.log("  diagrama:", JSON.stringify(await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].slice(-3).map(p => p.innerText.slice(0, 200))`)))
      throw err
    })
  const diagram = await page.evaluate(`(() => { const s = [...document.querySelectorAll('[data-screen] .md-diagram svg')].find(s => s.textContent.includes('Cruz')); const r = s.getBoundingClientRect(); const text = s.querySelector('text'); return { w: r.width, h: r.height, words: ['Pecado', 'Cruz', 'Vida'].every(w => s.textContent.includes(w)), fill: text ? getComputedStyle(text).fill : '', foreign: !!s.querySelector('foreignObject'), ids: new Set([...document.querySelectorAll('.md-diagram svg')].map(x => x.id)).size === document.querySelectorAll('.md-diagram svg').length } })()`)
  check(diagram.words && diagram.w > 0 && diagram.h > 0 && !diagram.foreign, `un diagrama Mermaid se dibuja con sus palabras, sin HTML dentro (${Math.round(diagram.w)}×${Math.round(diagram.h)}, texto ${diagram.fill})`)
  check(diagram.ids, "cada copia del diagrama tiene sus propios ids")
  await page.waitFor(`[...document.querySelectorAll('[data-screen] .md-diagram-error')].length > 0`, 20000)
  pass("uno con un error lo dice, con su código")
  await page.evaluate(`[...document.querySelectorAll('[data-screen]')].find(s => s.querySelector('.md-diagram svg'))?.click()`)
  await sleep(800)
  await shot(page, "markdown-diagrama")
  await shot(page, "markdown")
  await page.evaluate(`document.querySelectorAll('[data-screen]')[2].click()`)
  await sleep(700)
  await shot(page, "markdown-lista")

  // A presentation made as a web page (.html, a <section> per slide), with
  // its picture: it becomes a Markdown talk, none of its scripts run.
  const { root: rh } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
  const { nodeId: nh } = await page.send("DOM.querySelector", { nodeId: rh.nodeId, selector: "[data-slides-file]" })
  await page.send("DOM.setFileInputFiles", { nodeId: nh, files: [path.resolve("scripts/fixtures/diapositivas.html"), path.resolve("scripts/fixtures/cruz.png")] })
  await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes('La luz') && l.innerText.includes('5 diapositivas'))`, 20000)
    .catch(async (err) => {
      console.log("  pantalla:", JSON.stringify(await page.evaluate("document.body.innerText.slice(0, 1500)")))
      throw err
    })
  pass("una presentación .html se convierte en «La luz» con 5 pantallas")
  await page.waitFor(`[...document.querySelectorAll('[data-screen] img[data-media]')].some(i => i.complete && i.naturalWidth > 0)`, 15000)
  const htmlPages = await page.evaluate(`[...document.querySelectorAll('[data-screen] .page')].map(p => p.className.match(/page--(\\w+)/)?.[1])`)
  check(htmlPages.join() === "title,text,text,text,quote", `portada, imagen al lado, lista, dos columnas y cita (${htmlPages.join(", ")})`)
  const htmlBits = await page.evaluate(`(() => { const s = [...document.querySelectorAll('[data-screen]')]; return { mark: !!s[2]?.querySelector('mark'), cols: s[3]?.querySelectorAll('.md-col').length ?? 0, ref: s[4]?.querySelector('.page-reference')?.innerText ?? '' } })()`)
  check(htmlBits.mark && htmlBits.cols === 2 && htmlBits.ref.includes("1 Juan 1:7"), `el punto resaltado, las tarjetas en dos columnas y la referencia de la cita (${JSON.stringify(htmlBits)})`)
  check(!(await page.evaluate("document.title")).includes("hackeado"), "los scripts del .html no se ejecutan")

  // A .md chosen with its pictures: they are matched by name and kept here.
  const { root: ri } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
  const { nodeId: ni } = await page.send("DOM.querySelector", { nodeId: ri.nodeId, selector: "[data-slides-file]" })
  await page.send("DOM.setFileInputFiles", { nodeId: ni, files: [path.resolve("scripts/fixtures/con-imagen.md"), path.resolve("scripts/fixtures/cruz.png")] })
  await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes('La cruz') && l.innerText.includes('2 diapositivas'))`, 20000)
  pass("un .md con su imagen: «La cruz» con 2 pantallas, sin quedar la imagen suelta como diapositiva")
  await page.waitFor(`!document.querySelector('[data-markdown-editor]') && !!document.querySelector('[data-markdown-open]')`, 10000)
  await page.evaluate(`document.querySelector('[data-markdown-open]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-editor] textarea[data-markdown-text]')`, 10000)
  await page.waitFor(`[...document.querySelectorAll('[data-screen] img[data-media]')].filter(i => i.complete && i.naturalWidth > 0).length === 2`, 15000)
    .catch(async (err) => {
      console.log("  imágenes:", JSON.stringify(await page.evaluate(`[...document.querySelectorAll('[data-screen] img')].map(i => [i.className, i.dataset.media, i.src.slice(0, 30)])`)))
      throw err
    })
  pass("la imagen se ve en la diapositiva de imagen y dentro del texto")
  const imageSlide = await page.evaluate(`(() => { const t = document.querySelector('[data-screen]'); return { layout: !!t.querySelector('.page--image .page-media'), bg: getComputedStyle(t.querySelector('.culto-screen')).getPropertyValue('--proj-bg').trim() } })()`)
  check(imageSlide.layout && imageSlide.bg === "#1b1a22", `layout: image la deja sola con su imagen, sobre su propio fondo (${imageSlide.bg})`)
  const mdText = await page.evaluate(`document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea').value`)
  check(!mdText.includes("cruz.png") && (mdText.match(/media:/g) ?? []).length === 2, "el texto nombra la imagen guardada (media:…), no el archivo")
  // «Agregar imagen» writes one more where the cursor was (here, at the end).
  // It opens the picker (gallery, «Tus imágenes», or a new photo).
  await page.evaluate(`document.querySelector('[data-markdown-tab=slide]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-add-image]')`, 5000)
  await page.evaluate(`document.querySelector('[data-markdown-add-image]').click()`)
  await page.waitFor(`!!document.querySelector('input[data-picture-upload]')`, 5000)
  const { root: ra } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
  const { nodeId: na } = await page.send("DOM.querySelector", { nodeId: ra.nodeId, selector: "input[data-picture-upload]" })
  await page.send("DOM.setFileInputFiles", { nodeId: na, files: [path.resolve("scripts/fixtures/cruz.png")] })
  await page.waitFor(`(document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea').value.match(/media:/g) ?? []).length === 3`, 15000)
  pass("«Agregar imagen» la escribe en el texto")
  const named = await page.evaluate(`document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea').value.match(/media:cruz-2\\)/) ? "cruz-2" : ""`)
  check(!!named, `con el nombre de su archivo; como ya había una «cruz», esta es media:${named || "?"}`)
  // Brought once, it stays in «Tus imágenes» with that name, for any slide.
  await page.waitFor(`!document.querySelector('input[data-picture-upload]')`, 5000)
  await page.evaluate(`document.querySelector('[data-markdown-tab=slide]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-add-image]')`, 5000)
  await page.evaluate(`document.querySelector('[data-markdown-add-image]').click()`)
  await page.waitFor(`[...document.querySelectorAll('button')].some(b => b.innerText.startsWith('Tus imágenes'))`, 5000)
  await page.evaluate(`[...document.querySelectorAll('button')].find(b => b.innerText.startsWith('Tus imágenes')).click()`)
  await page.waitFor(`[...document.querySelectorAll('code')].some(c => c.innerText === 'media:${named}')`, 5000)
  pass("«Tus imágenes» la guarda con su nombre, para usarla otra vez")
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
  await shot(page, "markdown-imagen")

  // «Descargar»: a .zip with the .md and its pictures, under their names;
  // opened again, it is the same talk with its pictures.
  const TALK_DOWNLOADS = "/tmp/pwa-chrome-validation-culto-talk"
  rmSync(TALK_DOWNLOADS, { recursive: true, force: true })
  await page.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: TALK_DOWNLOADS }).catch(() => page.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: TALK_DOWNLOADS }))
  await page.waitFor(`!document.querySelector('input[data-picture-upload]')`, 5000)
  await page.evaluate(`document.querySelector('[data-markdown-add-menu]').click()`)
  await page.waitFor(`!!document.querySelector('[data-markdown-download]')`, 5000)
  await page.evaluate(`document.querySelector('[data-markdown-download]').click()`)
  let talkZip = null
  for (let i = 0; i < 40 && !talkZip; i++) {
    await sleep(250)
    try {
      talkZip = (await import("node:fs")).readdirSync(TALK_DOWNLOADS, { withFileTypes: true }).find(f => f.name.endsWith(".zip"))?.name ?? null
    }
    catch {}
  }
  check(talkZip === "La cruz.zip", `descargar: «${talkZip}»`)
  if (talkZip) {
    const { execFileSync } = await import("node:child_process")
    const listing = execFileSync("unzip", ["-Z1", path.join(TALK_DOWNLOADS, talkZip)], { encoding: "utf8" }).trim().split("\n")
    const talkMd = execFileSync("unzip", ["-p", path.join(TALK_DOWNLOADS, talkZip), "La cruz.md"], { encoding: "utf8" })
    const pictures = listing.filter(n => /\.(?:png|webp|jpe?g)$/.test(n))
    check(listing.includes("La cruz.md") && pictures.length === 2, `el .zip lleva el .md y sus 2 imágenes (${listing.join(", ")})`)
    check(!talkMd.includes("media:") && pictures.every(n => talkMd.includes(n)), "y el .md las nombra por su archivo, no por media:")
    const { root: rz } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
    const { nodeId: nz } = await page.send("DOM.querySelector", { nodeId: rz.nodeId, selector: "[data-slides-file]" })
    await page.send("DOM.setFileInputFiles", { nodeId: nz, files: [path.join(TALK_DOWNLOADS, talkZip)] })
    await page.waitFor(`[...document.querySelectorAll('ol li')].filter(l => l.innerText.includes('La cruz')).length === 2`, 20000)
    await page.waitFor(`[...document.querySelectorAll('[data-screen] img[data-media]')].filter(i => i.complete && i.naturalWidth > 0).length === 3`, 15000)
    pass("abrir ese .zip trae la misma presentación con sus imágenes")
  }

  // Live: L shows the church's logo screen.
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('#v-live')", 20000)
  await key(page, "l", "KeyL")
  const logo = await page.evaluate(`document.querySelector('.live-wrap .page--logo')?.innerText ?? ''`)
  check(logo.includes("Iglesia de Prueba"), `L muestra la pantalla del logo con el nombre («${logo.trim()}»)`)
  await shot(page, "logo")

  // ---------------------------------------------------------- the editor on a phone
  // Only the order; choosing brings a bar up in the app menu's
  // place; «Editar» opens the element over the whole screen, with tabs, and
  // the phone's Back closes it.
  {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor("document.querySelectorAll('li[data-item-id]').length > 0", 20000)
    const start = await page.evaluate(`({ panels: !!document.querySelector('#c-selected'), bar: !!document.querySelector('[data-culto-bar]'), begin: !!document.querySelector('[data-culto-start] [data-add-all]') })`)
    check(!start.panels && !start.bar && start.begin, "en el teléfono la página es el orden, con «Añadir» e «Iniciar culto» abajo, sin ajustes ni vista previa debajo")
    // The logo is the way out; the hymnal's letter and theme are in «Opciones».
    const seen = q => page.evaluate(`[...document.querySelectorAll('${q}')].some(e => e.getBoundingClientRect().width > 0)`)
    check(await seen('[data-chrome-top] a[href="/"]') && !await seen("[data-guia=apariencia]"), "arriba queda el logo, para salir, sin la cápsula de ajustes del himnario")
    await shot(page, "telefono-editor")
    await page.evaluate("document.querySelector('[data-guia=culto-menu]').click()")
    await page.waitFor("[...document.querySelectorAll('[role=menuitem]')].some(m => m.innerText.includes('Apariencia'))", 5000)
    await page.evaluate("[...document.querySelectorAll('[role=menuitem]')].find(m => m.innerText.includes('Apariencia')).click()")
    await page.waitFor("[...document.querySelectorAll('[role=dialog][data-state=open]')].length > 0", 5000)
    await sleep(500)
    await shot(page, "telefono-apariencia")
    pass("y «Opciones» abre la apariencia")
    await key(page, "Escape", "Escape", 27)
    await page.waitFor("!document.querySelector('[role=dialog][data-state=open]')", 5000)
    await page.evaluate(`document.querySelector('li[data-item-id] [data-order-choose]').click()`)
    await page.waitFor("!!document.querySelector('[data-culto-bar]')", 5000)
    const menuGone = await page.evaluate(`[...document.querySelectorAll('nav.chrome-bottom')].every(n => getComputedStyle(n).display === 'none')`)
    check(menuGone, "al elegir uno, su barra sube en lugar del menú de la app")
    await page.evaluate(`document.querySelector('[data-culto-bar-edit]').click()`)
    await page.waitFor("!!document.querySelector('.culto-sheet [data-sheet-tab=settings][aria-selected=true]') && location.hash === '#editar'", 5000)
    await page.evaluate(`document.querySelector('[data-sheet-tab=screens]').click()`)
    await page.waitFor("document.querySelector('.culto-sheet [data-guia=culto-pantallas]')?.getBoundingClientRect().height > 0", 5000)
    pass("«Editar» lo abre a pantalla completa, y su pestaña «Vista previa» muestra sus pantallas")
    await page.evaluate("history.back()")
    await page.waitFor("!document.querySelector('.culto-sheet') && !!document.querySelector('[data-culto-bar]')", 5000)
    pass("el Atrás del teléfono lo cierra y vuelve a la barra")
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  }

  // ---------------------------------------------------------- a hymn from another songbook
  const other = books.find(b => b.id !== sb.id)
  if (other) {
    await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); all[0].items.push({ id: 'z', kind: 'hymn', songbookId: ${JSON.stringify(other.id)}, songId: 3 }); localStorage.setItem('cultos', JSON.stringify(all)) })()`)
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor(`[...document.querySelectorAll('ol li')].some(l => l.innerText.includes(${JSON.stringify(`(${other.name})`)}) && /\\d+ diapositivas?/.test(l.innerText))`, 30000)
    pass(`un himno de otro himnario (${other.name}) se proyecta sin cambiar el de Ajustes`)
  }

  // ---------------------------------------------------------- to another device and back
  const DOWNLOADS = "/tmp/pwa-chrome-validation-culto-downloads"
  rmSync(DOWNLOADS, { recursive: true, force: true })
  await page.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: DOWNLOADS }).catch(() => page.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: DOWNLOADS }))
  const itemsBefore = await page.evaluate(`document.querySelectorAll('ol li').length`)
  await page.evaluate(`document.querySelector('[aria-label="Opciones del culto"]').click()`)
  await page.waitFor(`[...document.querySelectorAll('[role=menuitem]')].some(m => m.innerText.includes('Descargar archivo'))`, 5000)
  await page.evaluate(`[...document.querySelectorAll('[role=menuitem]')].find(m => m.innerText.includes('Descargar archivo')).click()`)
  let exported = null
  for (let i = 0; i < 40 && !exported; i++) {
    await sleep(250)
    // Chrome makes the folder when the download starts: until then, nothing yet.
    try {
      exported = (await import("node:fs")).readdirSync(DOWNLOADS, { withFileTypes: true }).find(f => f.name.endsWith(".acapela.json"))?.name ?? null
    }
    catch {}
  }
  check(!!exported, `exportar: se descarga «${exported}»`)
  if (exported) {
    const data = JSON.parse((await import("node:fs")).readFileSync(path.join(DOWNLOADS, exported), "utf8"))
    check(Object.keys(data.media).length >= 2, `el archivo lleva sus imágenes (${Object.keys(data.media).length})`)
    const talkMedia = data.culto.items.filter(i => i.kind === "markdown").flatMap(i => [...i.markdown.matchAll(/media:([\w-]+)/g)].map(m => m[1]))
    check(talkMedia.length >= 2 && talkMedia.every(id => id in data.media), `y las de las diapositivas en Markdown (${talkMedia.length})`)
    // A fresh device: nothing saved, then open the file.
    await page.evaluate(`localStorage.removeItem('cultos'); localStorage.removeItem('cultoId'); localStorage.removeItem('cultoTheme'); indexedDB.deleteDatabase('acapela-media')`)
    await page.goto(`${ORIGIN}/culto`)
    // A new service: its sample welcome, already in its section.
    await page.waitFor("document.querySelectorAll('li[data-item-id]').length === 1 && !!document.querySelector('section[aria-label=\"Sección Bienvenida\"] li[data-item-id]')", 15000)
    pass("un culto nuevo empieza con la bienvenida dentro de su sección")
    const { root: r2 } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
    const { nodeId: n2 } = await page.send("DOM.querySelector", { nodeId: r2.nodeId, selector: "input[type=file][accept^='.json']" })
    await page.send("DOM.setFileInputFiles", { nodeId: n2, files: [path.join(DOWNLOADS, exported)] })
    await page.waitFor(`document.querySelectorAll('ol li').length === ${itemsBefore}`, 20000)
    pass(`importar en otro dispositivo: el culto llega con sus ${itemsBefore} elementos`)
    await page.evaluate(`document.querySelector('[data-item-id="' + JSON.parse(localStorage.getItem('cultos')).flatMap(c => c.items).find(i => i.kind === 'slides').id + '"] [data-order-choose]').click()`)
    await page.waitFor("[...document.querySelectorAll('[data-screen] img')].filter(i => i.complete && i.naturalWidth > 0).length === 2", 15000)
    pass("las diapositivas llegan con sus imágenes")
    const themeName = await page.evaluate(`JSON.parse(localStorage.getItem('cultoTheme') || '{}').churchName`)
    check(themeName === "Iglesia de Prueba", `y el tema de la iglesia, porque este dispositivo no tenía uno («${themeName}»)`)
    // A section in the order: its name once, over its elements.
    await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); const c = all.find(x => x.id === localStorage.getItem('cultoId')) ?? all[0]; c.sections = [{ id: 'sc', moment: 'supper', title: 'Santa Cena' }]; c.items[0].sectionId = 'sc'; c.items[1].sectionId = 'sc'; localStorage.setItem('cultos', JSON.stringify(all)) })()`)
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor("document.querySelectorAll('section[aria-label=\"Sección Santa Cena\"] li[data-item-id]').length === 2", 15000)
    pass("la sección junta sus elementos bajo su nombre")
    await shot(page, "seccion")
    // A long order: scrolled to its end, the preview of the chosen element
    // stays in sight beside it, not left at the end of the settings.
    await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); const c = all.find(x => x.id === localStorage.getItem('cultoId')) ?? all[0]; for (let i = 0; i < 14; i++) c.items.push({ id: 'largo' + i, kind: 'screen', layout: 'title', eyebrow: '', title: 'Pantalla ' + (i + 1), body: '', reference: '' }); localStorage.setItem('cultos', JSON.stringify(all)) })()`)
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor("document.querySelector('[data-editor-grid] ol li button')", 15000)
    await page.evaluate("[...document.querySelectorAll('[data-editor-grid] ol li button')].find(b => b.innerText.includes('Pantalla 1')).click()")
    await page.waitFor("document.querySelector('#c-selected [data-guia=culto-pantallas]')", 10000)
    await sleep(500)
    const follow = await page.evaluate(`(async () => {
      const list = [...document.querySelectorAll('.c-order, .c-order *')].find(e => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY === 'auto')
      list.scrollTop = list.scrollHeight
      await new Promise(r => setTimeout(r, 300))
      const r = document.querySelector('.edit-slide').getBoundingClientRect()
      const last = [...document.querySelectorAll('.c-order li')].at(-1).getBoundingClientRect()
      return { scrolled: list.scrollTop > 0, last: last.bottom <= innerHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight }
    })()`)
    await shot(page, "vista-sigue")
    check(follow.scrolled && follow.last && follow.top >= 0 && follow.bottom <= follow.h, `con un orden largo, su lista se desliza sola y la diapositiva sigue a la vista al bajar hasta el final (${JSON.stringify(follow)})`)
  }
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
