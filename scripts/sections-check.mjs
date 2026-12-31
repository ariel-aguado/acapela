// The sections of a service as it is prepared on a phone: a moment (the Lord's
// supper) comes at the end under its name, what is added next goes with it
// and shows its background, and the section is dragged whole. Also the home's
// menu and footer on a phone.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>). SHOTS=<dir> also
// saves screenshots. Run: pnpm pwa:check:sections

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3360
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

const PROFILE = "/tmp/pwa-chrome-validation-sections"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome([
  // Desktop width: Bibles and Culto are only shown on large screens.
  "--window-size=1440,900",
  "--disable-gpu",
  // A mouse, whatever this machine has (without one, a page has no hover).
  "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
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


function check(ok, msg) {
  if (ok)
    pass(msg)
  else
    fail(msg)
}

let page
let failed = false
async function shot(name) {
  if (!process.env.SHOTS)
    return
  const { data } = await page.send("Page.captureScreenshot", { format: "png" })
  writeFileSync(path.join(process.env.SHOTS, `sections-${name}.png`), Buffer.from(data, "base64"))
}
const size = (width, height, mobile = false) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile })
const click = async (selector) => {
  await page.waitFor(`document.querySelector(${JSON.stringify(selector)})`, 10000)
  await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.getBoundingClientRect().width).click()`)
  await sleep(350)
}

const CULTO = [{
  id: "d",
  title: "Culto dominical",
  date: today(),
  updatedAt: Date.now(),
  momentSections: 1,
  items: [
    { id: "a", kind: "screen", layout: "text", eyebrow: "", title: "Antes", body: "", reference: "" },
    { id: "b", kind: "screen", layout: "text", eyebrow: "", title: "Después", body: "", reference: "" },
  ],
}]
const service = () => page.evaluate("JSON.parse(localStorage.getItem('cultos')).find(c => c.id === 'd')")
/** «Santa Cena: supper, reading | prayer»: the order, by section. */
const order = async () => {
  const c = await service()
  const out = []
  for (const i of c.items) {
    const name = c.sections?.find(s => s.id === i.sectionId)?.title ?? ""
    const what = i.moment ?? (i.title || i.kind)
    if (name && out.at(-1)?.id === i.sectionId)
      out.at(-1).list.push(what)
    else
      out.push({ id: i.sectionId, name, list: [what] })
  }
  return out.map(o => `${o.name ? `${o.name}: ` : ""}${o.list.join(", ")}`).join(" | ")
}
/** «Añadir», at the bottom of the phone, and one of its tiles. */
async function add(tile, from = "[data-add-all]") {
  // What was added stays chosen, and its actions take the bar's place.
  if (from === "[data-add-all]" && await page.evaluate("!!document.querySelector('[data-culto-bar-close]')"))
    await click("[data-culto-bar-close]")
  await click(from)
  await page.waitFor("document.querySelector('[role=dialog] [data-add-grid]')", 5000)
  await sleep(500)
  await page.evaluate(`[...document.querySelectorAll('[role=dialog] [data-add-tile]')].findLast(t => t.innerText.trim() === ${JSON.stringify(tile)}).click()`)
  await page.waitFor("!document.querySelector('[data-add-grid]')", 5000)
  await sleep(700)
}
/** The backgrounds drawn on this page (every projected slide). */
const drawn = () => page.evaluate("[...new Set([...document.querySelectorAll('.culto-sheet [style*=\"--proj-bg\"]')].map(e => e.style.getPropertyValue('--proj-bg').match(/fondos\\/([\\w-]+)/)?.[1] ?? 'otro'))].join(' ')")
const choose = id => page.evaluate(`document.querySelector('[data-item-id="${id}"] [data-order-choose]').click()`)

try {
  for (let i = 0; i < 80 && !(serverReady && page); i++) {
    await sleep(250)
    const target = await fetch(`http://localhost:${PORT + 1}/json/new?about:blank`, { method: "PUT" }).then(r => r.json()).catch(() => null)
    if (target)
      page = await connect(target.webSocketDebuggerUrl)
  }
  await size(390, 844, true)
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true })

  // ---------------------------------------------------------- the home
  await page.goto(`${ORIGIN}/`)
  await page.waitFor("document.querySelector('[data-home-menu-button]')", 20000)
  await page.evaluate("navigator.share = async (d) => { window.__shared = d }")
  await click("[data-home-menu-button]")
  await shot("menu")
  const menu = await page.evaluate("[...document.querySelectorAll('#home-menu > *')].map(e => e.innerText.trim())")
  check(menu.at(-2) === "Compartir Acapela" && menu.at(-1) === "Preparar el culto", `en el menú, «Compartir Acapela» va antes de «Preparar el culto» (${menu.join(" · ")})`)
  await click("[data-home-share]")
  check(await page.evaluate("!!window.__shared?.url && !document.querySelector('#home-menu').getBoundingClientRect().width"), "y abre compartir, con el menú cerrado")
  await page.evaluate("document.querySelector('.foot').scrollIntoView({ block: 'end' })")
  await sleep(500)
  await shot("pie")
  const feet = await page.evaluate("[...document.querySelectorAll('.foot nav')].map(n => { const r = n.getBoundingClientRect(); return { name: n.querySelector('h2').innerText.trim(), x: Math.round(r.x), top: r.top, bottom: r.bottom } })")
  check(feet.map(f => f.name).join() === "Culto,Himnario,Acapela" && feet.every((f, i) => f.x === feet[0].x && (!i || f.top >= feet[i - 1].bottom)), `el pie va en una sola columna (${feet.map(f => f.name).join(", ")})`)

  // ------------------------------------------------------- the order
  // Chosen already: its dialog would be over the order.
  const songbook = await page.evaluate("fetch('/songs/manifest.json').then(r => r.json()).then(m => (m.songbooks ?? m)[0].id)")
  await page.evaluate(`localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify(CULTO))}); localStorage.setItem('cultoId', 'd'); localStorage.setItem('songbookId', ${JSON.stringify(songbook)})`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-add-all]') && document.querySelectorAll('li[data-item-id]').length === 2", 20000)
  await sleep(800)
  await add("Santa Cena")
  check(await order() === "Antes | Después | Santa Cena: supper", `«Santa Cena» entra al final, bajo su título (${await order()})`)
  await add("Lectura")
  check(await order() === "Antes | Después | Santa Cena: supper, reading", `la lectura que sigue queda en su sección (${await order()})`)
  check(await page.evaluate("/en la sección «Santa Cena»/.test(document.querySelector('[data-undo-toast]')?.innerText ?? '')"), "y el aviso lo dice")
  // Its passage, written as the editor would: the phone has no Bible here.
  const ids = Object.fromEntries((await service()).items.map(i => [i.moment ?? i.kind, i.id]))
  check(!(await service()).items.find(i => i.kind === "reading").background, "sin guardarle un fondo: lo toma de la sección")
  await add("En blanco")
  const blank = (await service()).items.at(-1).id
  await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); all[0].items.find(i => i.id === '${blank}').title = 'Memoria'; localStorage.setItem('cultos', JSON.stringify(all)) })()`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor(`document.querySelector('[data-item-id="${blank}"]')`, 20000)
  await choose(blank)
  await sleep(500)
  await click("[data-culto-bar-edit]")
  await sleep(1200)
  await shot("en-seccion")
  check((await drawn()).includes("cena-mesa"), `lo añadido se ve con la imagen de la Santa Cena (${await drawn()})`)
  await page.evaluate("document.querySelector('.culto-sheet [data-editor-tab=look]').click()")
  await sleep(500)
  await shot("fondo")
  check(await page.evaluate("/El de su sección, «Santa Cena»/.test(document.querySelector('[data-background-picker]').innerText)"), "y su «Predeterminado» dice de dónde sale")

  // Another moment opens its own section; each one with its picture.
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-add-all]')", 20000)
  await sleep(600)
  await add("Despedida")
  // From the «+» under what is chosen, inside a section.
  await choose(ids.supper)
  await sleep(500)
  await add("Oración", ".insert-line--on button")
  check(/Santa Cena: supper, reading, \S+ \| Oración: prayer \| Despedida: farewell$/.test(await order()), `cada momento abre su sección (${await order()})`)

  // The section is dragged whole, to the top.
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('.order-li--section .block-handle')", 20000)
  await sleep(800)
  const at = selector => page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  const from = await at("section[aria-label=\"Sección Santa Cena\"] .order-row__grip")
  const to = await at("[data-item-id=a]")
  const touch = (type, x, y) => page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
  const x = from.x + from.w / 2
  const y = from.y + from.h / 2
  await touch("touchStart", x, y)
  await sleep(500)
  for (let i = 1; i <= 20; i++) {
    await touch("touchMove", x, y + (to.y + 4 - y) * i / 20)
    await sleep(30)
  }
  await sleep(300)
  await touch("touchEnd")
  await sleep(800)
  await shot("arrastrada")
  check(/^Santa Cena: supper, reading, \S+ \| Antes/.test(await order()), `y se arrastra entera al inicio (${await order()})`)

  // On its title, «+» adds outside of it.
  await page.evaluate("document.querySelector('section[aria-label=\"Sección Santa Cena\"] .block-handle button').click()")
  await sleep(500)
  await shot("mas-fuera")
  check(await page.evaluate("!!document.querySelector('.order-li--section > .insert-line--on button')"), "con la sección elegida, un «+» añade fuera de ella")

  // Projected, the same.
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelectorAll('[style*=\"--proj-bg\"]').length > 2", 20000)
  await sleep(800)
  await shot("vivo")
  const onAir = await page.evaluate("[...document.querySelectorAll('[style*=\"--proj-bg\"]')].filter(e => e.style.getPropertyValue('--proj-bg').includes('cena-mesa')).length")
  check(onAir >= 2, `en vivo, la que abre y la que sigue llevan la misma imagen (${onAir})`)

  // «Himnos» has a scene of its own, which any hymn takes but in another moment's section; a church's background is kept.
  const hymns = async (theme) => {
    await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); const hymn = (id, songId, sectionId) => ({ id, kind: 'hymn', songbookId: ${JSON.stringify(songbook)}, songId, sectionId }); all[0].items = [hymn('h1', 12, 'him'), hymn('h2', 20, 'him'), hymn('suelto', 30), { id: 'mesa', kind: 'screen', layout: 'title', moment: 'supper', eyebrow: '', title: 'Santa Cena', body: '', reference: '', sectionId: 'cena', background: { kind: 'gallery', id: 'cena-mesa' } }, hymn('encena', 40, 'cena')]; all[0].sections = [{ id: 'him', moment: 'hymns', title: 'Himnos' }, { id: 'cena', moment: 'supper', title: 'Santa Cena' }]; localStorage.setItem('cultos', JSON.stringify(all)); ${theme ? "localStorage.setItem('cultoTheme', JSON.stringify({ ...JSON.parse(localStorage.getItem('cultoTheme') ?? '{}'), background: { kind: 'color', color: '#123456' } }))" : ""} })()`)
    const seen = []
    for (const id of ["h1", "h2", "suelto", "encena"]) {
      await page.goto(`${ORIGIN}/culto`)
      await page.waitFor(`document.querySelector('[data-item-id="${id}"]')`, 20000)
      await choose(id)
      await sleep(300)
      await click("[data-culto-bar-edit]")
      await page.waitFor("document.querySelector('.culto-sheet [style*=\"--proj-font\"]')", 15000)
      await sleep(300)
      seen.push(await drawn() || "general")
    }
    return seen.join(" · ")
  }
  const prepared = await page.evaluate("localStorage.getItem('cultos')")
  const sung = await hymns(false)
  check(sung === "himnos-pentagrama · himnos-pentagrama · himnos-pentagrama · cena-mesa", `todos los himnos llevan su imagen, también uno suelto; en la Santa Cena, la de ella (${sung})`)
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("[...document.querySelectorAll('[style*=\"--proj-bg\"]')].some(e => e.style.getPropertyValue('--proj-bg').includes('himnos-pentagrama'))", 20000)
  await sleep(800)
  await shot("himno")
  const before = await page.evaluate("localStorage.getItem('cultoTheme')")
  const own = await hymns(true)
  check(!own.includes("himnos-pentagrama"), `y si la iglesia eligió su fondo, se respeta (${own})`)
  await page.evaluate(`(t => { t ? localStorage.setItem('cultoTheme', t) : localStorage.removeItem('cultoTheme') })(${JSON.stringify(before)})`)
  await page.evaluate(`localStorage.setItem('cultos', ${JSON.stringify(prepared)})`)

  // Another picture in the slide that opens it: the rest follow; out of it, the general one.
  const change = js => page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); const c = all[0]; const of = id => c.items.find(i => i.id === id); ${js}; localStorage.setItem('cultos', JSON.stringify(all)) })()`)
  const live = async () => {
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor(`document.querySelector('[data-item-id="${blank}"]')`, 20000)
    await choose(blank)
    await sleep(400)
    await click("[data-culto-bar-edit]")
    await sleep(1000)
    return await drawn()
  }
  await change(`of('${ids.supper}').background = { kind: 'gallery', id: 'ofrenda-trigal' }`)
  const followed = await live()
  check(followed.includes("ofrenda-trigal") && !followed.includes("cena-mesa"), `si cambia la imagen de la que abre, la siguen (${followed})`)
  await change(`const i = of('${blank}'); delete i.sectionId; c.items = [...c.items.filter(x => x !== i), i]`)
  const out = await live()
  check(!out.includes("ofrenda-trigal"), `y fuera de la sección vuelve al fondo general (${out})`)
}
catch (err) {
  fail(err.stack ?? String(err))
  failed = true
  await shot("error").catch(() => {})
}
finally {
  chrome.kill()
  server.close()
  if (failed)
    process.exitCode = 1
  process.exit(process.exitCode ?? 0)
}
