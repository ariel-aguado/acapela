// Plantillas de culto, in a real Chrome: «Nuevo culto» opens the gallery
// (in blank, repeat the last one, the templates); a template is seen whole
// before using it; the service made from it has its sections and its holes
// (a hymn without its number, a reading without its passage, a sermon
// without its title), listed in «Por completar» and dashed in the order;
// filling one in takes it off; «Guardar como plantilla» puts this service
// among «Mis plantillas». And Markdown slides: a click animates only what
// comes with it (`animate:`), ==marker== and [word]{.dorado}.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:templates

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3280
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

const PROFILE = "/tmp/pwa-chrome-validation-templates"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome([
  // A headless Chrome says it has no mouse: as on a computer, it does.
  "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
  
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
function check(ok, msg) {
  ok ? pass(msg) : fail(msg)
}

const clickText = (page, text, scope = "") => page.evaluate(`(() => { const b = [...document.querySelectorAll('${scope} button')].find(b => b.innerText.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(text)})); b?.click(); return !!b })()`)


const menu = async (page, text) => {
  await page.evaluate("document.querySelector('[data-guia=culto-menu]').click()")
  await page.waitFor(`[...document.querySelectorAll('[role=menuitem]')].some(i => i.innerText.includes(${JSON.stringify(text)}))`, 10000)
  await page.evaluate(`[...document.querySelectorAll('[role=menuitem]')].find(i => i.innerText.includes(${JSON.stringify(text)})).click()`)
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
  const before = {
    id: "antes",
    title: "Culto de prueba",
    date: today(),
    updatedAt: Date.now(),
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12 },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([before]))}); localStorage.setItem('cultoId', 'antes'); localStorage.removeItem('cultoTemplates')`)
  const stored = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))")
  const current = async () => {
    const id = await page.evaluate("localStorage.getItem('cultoId')")
    return (await stored()).find(c => c.id === id)
  }

  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-guia=culto-menu]')", 30000)

  // On a computer, the bar under the slide adds at the end, whatever is chosen.
  await page.evaluate("document.querySelector('[data-item-id=a] [data-order-choose]').click()")
  await sleep(300)
  await page.evaluate("document.querySelector('[data-add-reading]').click()")
  await sleep(400)
  const placed = (await current()).items
  check(placed.at(-1)?.kind === "reading" && placed.length === 3, `la barra «Añadir» pone la lectura al final, con el primero elegido (${placed.map(i => i.kind).join(" · ")})`)
  await page.evaluate(`(() => { const c = JSON.parse(localStorage.getItem('cultos')); c.find(x => x.id === 'antes').items.pop(); localStorage.setItem('cultos', JSON.stringify(c)) })()`)

  // On a phone, «Añadir»: a floating grid of big tiles, not a list.
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-add-all]')", 10000)
  await page.evaluate("document.querySelector('[data-add-all]').click()")
  await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
  await shot(page, "0-anadir")
  const addGrid = await page.evaluate(`(() => {
    const tiles = [...document.querySelectorAll('[data-add-grid] [data-add-tile]')]
    const heads = [...document.querySelectorAll('[data-add-grid] h3')].map(h => h.innerText.trim().toLowerCase())
    const rows = new Set(tiles.slice(0, 4).map(t => Math.round(t.getBoundingClientRect().top)))
    return { names: tiles.map(t => t.innerText.trim()), heads, rows: rows.size, icons: tiles.filter(t => t.querySelector('.bg-linear-to-br .iconify, .bg-linear-to-br svg, .bg-linear-to-br span')).length, menu: !!document.querySelector('[role=menuitem]') }
  })()`)
  check(addGrid.names.includes("Himno") && addGrid.names.includes("Lectura") && addGrid.names.includes("Bienvenida") && addGrid.names.includes("En blanco") && addGrid.rows <= 2 && !addGrid.menu, `«Añadir» abre una grilla de tarjetas, no un menú (${addGrid.names.length}: ${addGrid.names.slice(0, 5).join(" · ")}…)`)
  check(addGrid.heads.includes("diapositiva") && addGrid.heads.includes("presentación") && addGrid.heads.includes("anuncio") && addGrid.icons === addGrid.names.length, `con sus grupos y un ícono de color en cada tarjeta (${addGrid.heads.join(" · ")})`)
  // The arrows move between the tiles; Enter chooses.
  await page.evaluate("document.querySelector('[data-add-grid] [data-add-tile]').focus()")
  await key(page, "ArrowRight", "ArrowRight", 39)
  const focused = await page.evaluate("document.activeElement?.innerText.trim()")
  check(focused === "Lectura", `las flechas van de una tarjeta a otra (${focused})`)
  const count = (await current()).items.length
  await page.evaluate("document.activeElement.click()")
  await page.waitFor(`!document.querySelector('[data-add-grid]')`, 5000)
  await sleep(300)
  const added = (await current()).items
  check(added.length === count + 1 && added.at(-1).kind === "reading", `elegir «Lectura» la agrega al final y cierra la grilla (${added.at(-1)?.kind})`)
  await page.evaluate(`(() => { const c = JSON.parse(localStorage.getItem('cultos')); c.find(x => x.id === 'antes').items.pop(); localStorage.setItem('cultos', JSON.stringify(c)) })()`)
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

  // Each ready-made slide comes with its scene; a church's own background is kept.
  {
    const kept = await page.evaluate("({ cultos: localStorage.getItem('cultos'), theme: localStorage.getItem('cultoTheme') })")
    const add = async (names) => {
      await page.goto(`${ORIGIN}/culto`)
      const found = []
      for (const name of names) {
        await page.waitFor("document.querySelector('[data-add-screen]')", 20000)
        await page.evaluate("document.querySelector('[data-add-screen]').click()")
        await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
        await page.evaluate(`[...document.querySelectorAll('[data-add-grid] [data-add-tile]')].find(t => t.innerText.trim() === ${JSON.stringify(name)}).click()`)
        await page.waitFor("!document.querySelector('[data-add-grid]')", 5000)
        await sleep(300)
        found.push((await current()).items.at(-1).background?.id ?? "")
      }
      return found
    }
    const scenes = {
      "Bienvenida": "bienvenida-montes",
      "Oración": "oracion-lago",
      "Santa Cena": "cena-mesa",
      "Ofrenda": "ofrenda-trigal",
      "Portada del sermón": "palabra-biblia",
      "Anuncios": "anuncios-ondas",
      "Despedida": "despedida-mar",
      "Logo (antes de empezar)": "general-hilos",
      "Evento o actividad": "anuncios-luces",
      "Pedidos de oración": "oracion-velas",
      "Cumpleaños y aniversarios": "anuncios-confeti",
      "En blanco": "",
    }
    const got = await add(Object.keys(scenes))
    check(got.join() === Object.values(scenes).join(), `cada diapositiva llega con su fondo, y la que está en blanco, sin él (${got.join(" · ")})`)
    const files = await page.evaluate(`Promise.all(${JSON.stringify(Object.values(scenes).filter(Boolean))}.flatMap(id => ['/img/culto/fondos/' + id + '.webp', '/img/culto/fondos/mini/' + id + '.webp']).map(u => fetch(u).then(r => r.ok))).then(r => r.every(Boolean))`)
    check(files, "y todos sus archivos existen")
    await page.evaluate("localStorage.setItem('cultoTheme', JSON.stringify({ ...JSON.parse(localStorage.getItem('cultoTheme') ?? '{}'), background: { kind: 'color', color: '#123456' } }))")
    const own = await add(["Bienvenida"])
    check(own[0] === "", "si la iglesia eligió su fondo, se respeta")
    await page.evaluate(`(k => { localStorage.setItem('cultos', k.cultos); k.theme ? localStorage.setItem('cultoTheme', k.theme) : localStorage.removeItem('cultoTheme') })(${JSON.stringify(kept)})`)
  }
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-guia=culto-menu]')", 30000)

  // The gallery.
  await menu(page, "Nuevo culto")
  await page.waitFor("document.querySelector('[data-new-gallery]')", 10000)
  const cards = await page.evaluate("[...document.querySelectorAll('[data-new-gallery] .nd-name')].map(e => e.innerText.trim())")
  check(cards[0] === "En blanco" && cards[1] === "«Culto de prueba»" && cards.includes("Culto dominical") && cards.includes("Culto con Santa Cena") && cards.includes("Culto de bautismo"), `«Nuevo culto» abre la galería: en blanco, repetir el último y las plantillas (${cards.join(" · ")})`)
  const covers = await page.evaluate("document.querySelectorAll('[data-new-template] .culto-screen').length")
  check(covers >= 5, `cada plantilla con su portada dibujada como en el proyector (${covers})`)
  await clickText(page, "Santa Cena", "[role=dialog]")
  await sleep(300)
  const filtered = await page.evaluate("[...document.querySelectorAll('[data-new-gallery] .nd-name')].map(e => e.innerText.trim())")
  check(filtered.length === 1 && filtered[0] === "Culto con Santa Cena", `el filtro «Santa Cena» deja solo esa (${filtered.join(" · ")})`)
  await clickText(page, "Todas", "[role=dialog]")
  await sleep(300)
  await shot(page, "1-galeria")

  // One template, whole.
  await page.evaluate("document.querySelector('[data-new-template=dominical]').click()")
  await page.waitFor("document.querySelector('[data-new-detail]')", 5000)
  const detail = await page.evaluate("({ strip: document.querySelectorAll('[data-new-detail] .nd-strip').length, todo: [...document.querySelectorAll('[data-new-detail] li')].filter(l => l.innerText.includes('por completar')).length, title: document.querySelector('[role=dialog] h2')?.innerText })")
  check(detail.title === "Culto dominical" && detail.strip === 10 && detail.todo === 6, `el detalle muestra sus 10 pantallas y 6 huecos (${JSON.stringify(detail)})`)
  await shot(page, "2-detalle")
  await page.evaluate("document.querySelector('[data-new-use]').click()")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  const made = await current()
  const sections = (made.sections ?? []).map(s => s.title)
  check(made.id !== "antes" && made.items.length === 10 && sections.join(",") === "Bienvenida,Alabanza,Sermón,Ofrenda,Anuncios,Himno final,Despedida", `el culto nuevo trae sus elementos y secciones (${made.items.length}: ${sections.join(", ")})`)
  check(made.items.filter(i => i.kind === "hymn").every(i => i.songId === 0 && i.songbookId === sb.id) && made.items.some(i => i.background?.kind === "gallery"), "sus himnos por elegir, en el himnario del equipo, y los fondos de la plantilla")
  check((await stored()).some(c => c.id === "antes"), "el culto anterior sigue guardado")

  // Por completar.
  await page.waitFor("document.querySelector('[data-pending-list]')", 10000)
  const pending = await page.evaluate("[...document.querySelectorAll('[data-pending-choose]')].map(b => b.innerText.trim())")
  check(pending.length === 6 && pending[0] === "Elegir el himno de apertura" && pending.includes("Escribir el título del sermón"), `«Por completar» lista los 6 huecos (${pending.join(" · ")})`)
  const dashed = await page.evaluate("document.querySelectorAll('[data-pending]').length")
  check(dashed === 6, `en el orden, los 6 huecos se ven punteados (${dashed})`)
  const firstChosen = await page.evaluate("document.querySelector('[aria-current=true][data-order-choose]')?.innerText ?? ''")
  check(firstChosen.includes("Elegir el himno de apertura"), `el primer hueco queda elegido para empezar (${firstChosen.replace(/\s+/g, " ").slice(0, 60)})`)
  await shot(page, "3-por-completar")

  // Filling the sermon's title takes it off the list.
  await page.evaluate("[...document.querySelectorAll('[data-pending-choose]')].find(b => b.innerText.includes('título del sermón')).click()")
  await sleep(400)
  const sermonId = made.items.find(i => i.todo === "Escribir el título del sermón").id
  await page.waitFor("[...document.querySelectorAll('input, textarea')].some(i => i.value === 'Título del sermón')", 10000)
  await page.evaluate(`(() => {
    const field = [...document.querySelectorAll('input, textarea')].find(i => i.value === 'Título del sermón')
    field.focus(); field.select()
  })()`)
  await page.send("Input.insertText", { text: "La gracia que salva" })
  await sleep(600)
  const after = await current()
  const sermon = after.items.find(i => i.id === sermonId)
  check(sermon.title === "La gracia que salva" && !sermon.todo, `escribir el título del sermón lo completa (${sermon.title}, todo: ${sermon.todo ?? "—"})`)
  const left = await page.evaluate("document.querySelectorAll('[data-pending-choose]').length")
  check(left === 5, `quedan 5 en «Por completar» (${left})`)

  // Save as a template.
  await menu(page, "Guardar como plantilla")
  await page.waitFor("document.querySelector('[data-save-template]')", 5000)
  await page.evaluate(`(() => { const i = document.querySelector('[data-save-template] input:not([type=checkbox])'); i.focus(); i.select() })()`)
  await page.send("Input.insertText", { text: "Domingo de nuestra iglesia" })
  await clickText(page, "Guardar plantilla", "[role=dialog]")
  await page.waitFor("!document.querySelector('[data-save-template]')", 5000)
  const own = await page.evaluate("JSON.parse(localStorage.getItem('cultoTemplates') ?? '[]')")
  check(own.length === 1 && own[0].name === "Domingo de nuestra iglesia" && own[0].items.length === 10 && own[0].items.find(i => i.title === "La gracia que salva"), "«Guardar como plantilla» la guarda con sus elementos y textos")
  await menu(page, "Nuevo culto")
  await page.waitFor("document.querySelector('[data-new-gallery]')", 10000)
  const withOwn = await page.evaluate("[...document.querySelectorAll('[data-new-gallery] .nd-meta')].some(e => e.innerText.includes('de esta iglesia')) && [...document.querySelectorAll('[role=dialog] button')].some(b => b.innerText.trim() === 'Mis plantillas')")
  check(withOwn, "la plantilla propia aparece en la galería, con el filtro «Mis plantillas»")

  // In blank, as before.
  await page.evaluate("document.querySelector('[data-new-blank]').click()")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  const blank = await current()
  check(blank.items.length === 1 && blank.items[0].moment === "welcome", "«En blanco» empieza solo con la bienvenida, como antes")

  // The editor's fixed bar (computer): the logo to the home page, the
  // service's name and its actions, always at the top, in place of Acapela's bar.
  await page.evaluate("localStorage.setItem('cultoId', 'antes')")
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-culto-head]')?.getBoundingClientRect().top === 0", 10000)
  const bar = () => page.evaluate(`(() => {
    const h = document.querySelector('[data-culto-head]')
    const r = h.getBoundingClientRect()
    const links = [...h.querySelectorAll('a')].map(a => a.getAttribute('href'))
    const out = [...h.querySelectorAll('button, a, input')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1) }).length
    return { top: r.top, height: r.height, links, out, fits: h.scrollWidth <= h.clientWidth + 1, start: [...h.querySelectorAll('a')].some(a => a.innerText.includes('Iniciar culto')), appBar: !!document.querySelector('header [aria-label="Navegación principal"]:not([data-culto-head] *)') }
  })()`)
  const wide = await bar()
  check(wide.top === 0 && wide.height <= 65 && wide.links.includes("/") && !wide.links.includes("/search") && wide.start && !wide.appBar && wide.fits, `en la computadora, una barra fija arriba con el logo al inicio y las acciones del culto (${JSON.stringify(wide)})`)
  await shot(page, "5-barra-arriba")
  // Its name: the pencil, inside the field, lights up with the mouse and puts the cursor in it.
  const edit = await page.evaluate("(() => { const r = document.querySelector('[data-culto-title-edit]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()")
  const editShown = () => page.evaluate("(() => { const c = getComputedStyle(document.querySelector('[data-culto-title-edit]')); return { seen: c.opacity === '1' && c.visibility === 'visible', lit: c.backgroundColor !== 'rgba(0, 0, 0, 0)' } })()")
  const atFirst = await editShown()
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: edit.x, y: edit.y })
  await sleep(400)
  const over = await editShown()
  check(atFirst.seen && !atFirst.lit && over.seen && over.lit, `el lápiz del nombre está siempre a la vista, y se resalta al pasar el ratón (${JSON.stringify([atFirst, over])})`)
  check(await page.evaluate("(() => { const f = document.querySelector('[aria-label=\"Nombre del culto\"]').getBoundingClientRect(); const b = document.querySelector('[data-culto-title-edit]').getBoundingClientRect(); return b.left >= f.left && b.right <= f.right && b.top >= f.top && b.bottom <= f.bottom })()"), "y está dentro del campo del nombre")
  await shot(page, "5-nombre-editar")
  for (const type of ["mousePressed", "mouseReleased"])
    await page.send("Input.dispatchMouseEvent", { type, ...edit, button: "left", clickCount: 1 })
  await sleep(200)
  const oldName = (await current()).title
  await page.send("Input.insertText", { text: "Culto de aniversario" })
  await sleep(500)
  check((await current()).title === "Culto de aniversario", "el lápiz deja escribir el nombre nuevo encima")
  await page.send("Input.insertText", { text: " de la iglesia, con la visita de los hermanos" })
  await sleep(400)
  check((await bar()).fits, "un nombre largo cabe en la barra")
  await shot(page, "5-nombre-largo")
  await page.evaluate(`(() => { document.activeElement.select(); document.execCommand('insertText', false, ${JSON.stringify(oldName)}); document.activeElement.blur() })()`)
  await sleep(300)
  await page.evaluate("document.querySelector('.page-scroll').scrollTop = 600")
  await sleep(300)
  check((await bar()).top === 0, "la barra queda a la vista al bajar por la página")
  await shot(page, "5-barra-1440")
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false })
  await sleep(500)
  const narrow = await bar()
  check(narrow.fits && narrow.out === 0, `a 1024 px todo entra en la barra (${JSON.stringify(narrow)})`)
  await shot(page, "5-barra-1024")
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

  // Every screen at once (the grid), and a screen's look given to the rest.
  const look = made.items.find(i => i.background)?.background
  await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); const c = all.find(c => c.id === 'antes'); c.items[0].background = ${JSON.stringify(look)}; localStorage.setItem('cultos', JSON.stringify(all)) })()`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-all-slides]')", 10000)
  await page.evaluate("document.querySelector('[data-all-slides]').click()")
  await page.waitFor("document.querySelectorAll('[data-slides-grid] [data-grid-item]').length === 2", 10000)
  await sleep(600)
  const grid = await page.evaluate("({ items: document.querySelectorAll('[data-grid-item]').length, thumbs: document.querySelectorAll('[data-grid-item] li button').length, strip: Number(document.querySelector('[data-slides-total]').innerText.match(/(\\d+) diapositiva/)[1]) })")
  check(grid.items === 2 && grid.thumbs === grid.strip, `«Ver todas» muestra cada diapositiva del culto (${JSON.stringify(grid)})`)
  await shot(page, "6-cuadricula")
  await page.evaluate("document.querySelector('[data-grid-item=\"b\"] li button').click()")
  await page.waitFor("!document.querySelector('[data-slides-grid]')", 5000)
  check(await page.evaluate("document.querySelector('[data-item-id=b] [data-order-choose]')?.getAttribute('aria-current') === 'true'"), "una pantalla de la cuadrícula elige su elemento")
  await page.evaluate("document.querySelector('[data-item-id=a] [data-order-choose]').click()")
  await sleep(400)
  await page.evaluate("document.querySelector('[data-editor-tab=look]').click()")
  await page.waitFor("document.querySelector('[data-copy-style]')", 5000)
  await page.evaluate("document.querySelector('[data-copy-style]').click()")
  await page.waitFor("[...document.querySelectorAll('[role=menuitem]')].some(m => m.innerText.startsWith('Todo el culto (1)'))", 5000)
  await page.evaluate("[...document.querySelectorAll('[role=menuitem]')].find(m => m.innerText.startsWith('Todo el culto')).click()")
  await sleep(400)
  const styled = (await stored()).find(c => c.id === "antes").items
  check(JSON.stringify(styled[1].background) === JSON.stringify(look), `«Usar este estilo en… Todo el culto» le da al himno el fondo de la pantalla (${JSON.stringify(styled[1].background)})`)
  await page.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Deshacer').click()")
  await sleep(400)
  check(!(await stored()).find(c => c.id === "antes").items[1].background, "«Deshacer» lo deja como estaba")

  // Edit on the screen: the title touched on the preview shows its
  // floating bar (its look); «Escribir» goes to its field.
  await page.evaluate("document.querySelector('[data-edit-on-screen] .page-title').click()")
  await page.waitFor("document.querySelector('[data-floating-style]')", 5000)
  await page.evaluate("document.querySelector('[data-floating-style] [aria-label=Dorado]').click()")
  await sleep(500)
  const gold = (await stored()).find(c => c.id === "antes").items[0].styles?.title?.color
  const shown = await page.evaluate("getComputedStyle(document.querySelector('[data-edit-on-screen] .page-title')).color")
  check(gold === "#e8c46a" && shown === "rgb(232, 196, 106)", `tocar el título abre su barra flotante, y «Dorado» lo pinta (${gold}, ${shown})`)
  await shot(page, "7-editar-en-pantalla")
  await page.evaluate("document.querySelector('[data-floating-write]').click()")
  await sleep(900)
  const onScreen = await page.evaluate("({ focused: !!document.activeElement?.closest('[data-text-field=title]'), bar: !!document.querySelector('[data-floating-style]') })")
  check(onScreen.focused && !onScreen.bar, `«Escribir» lleva al campo del título, listo para escribir (${JSON.stringify(onScreen)})`)
  // «Referencia o subtítulo»: a short reference is completed as in the passage search.
  await page.evaluate("(() => { const i = document.querySelector('[data-text-field=reference] input'); i.focus(); i.select() })()")
  await page.send("Input.insertText", { text: "1JN 1.3" })
  await page.waitFor("document.querySelector('[data-text-field=reference] [role=listbox] [role=option]')", 10000)
  const refOptions = await page.evaluate("[...document.querySelectorAll('[data-text-field=reference] [role=option] b')].map(b => b.innerText)")
  await shot(page, "7b-referencia")
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 })
  await sleep(600)
  const refDone = await page.evaluate("({ value: document.querySelector('[data-text-field=reference] input').value, list: !!document.querySelector('[data-text-field=reference] [role=listbox]') })")
  const refStored = (await stored()).find(c => c.id === "antes").items[0].reference
  check(refDone.value === "1 Juan 1:3" && refStored === "1 Juan 1:3" && !refDone.list, `«Referencia o subtítulo»: «1JN 1.3» y Enter la escribe completa (${refOptions.join(" | ")} → ${refDone.value})`)
  await page.evaluate("(() => { const i = document.querySelector('[data-text-field=reference] input'); i.focus(); i.select() })()")
  await page.send("Input.insertText", { text: "Bienvenidos a casa" })
  await sleep(600)
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 })
  await sleep(300)
  const subtitle = await page.evaluate("document.querySelector('[data-text-field=reference] input').value")
  check(subtitle === "Bienvenidos a casa", `un subtítulo que no es una cita queda como se escribió (${subtitle})`)

  // Markdown: a click on the same slide keeps the screen and only what
  // comes with it appears, with the slide's `animate:`; ==marker== and
  // [word]{.dorado}.
  const talk = {
    id: "md",
    title: "Sermón en Markdown",
    date: today(),
    updatedAt: Date.now(),
    items: [
      { id: "t", kind: "markdown", title: "Sermón", markdown: "---\nanimate: clarify\n---\n\n## Salvos por gracia\n\n<v-clicks>\n\n- No por obras\n- Es por ==gracia==, por medio de la [fe]{.dorado}\n\n</v-clicks>\n\n---\nlayout: fact\n---\n\n# 3.000\n\npersonas en Pentecostés\n\n---\nlayout: agenda\n---\n\n## Esta semana\n\n- 19:00 Estudio bíblico\n- 20:00 Ensayo del coro\n" },
    ],
  }
  await page.evaluate(`localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([talk]))}); localStorage.setItem('cultoId', 'md')`)
  await page.goto(`${ORIGIN}/culto/vivo`)
  const onAir = "document.getElementById('v-live')?.closest('section')?.querySelector('.live-screen')"
  await page.waitFor(`${onAir}?.innerText.toUpperCase().includes('SALVOS POR GRACIA')`, 20000)
  await page.evaluate(`(${onAir}).querySelector('.live-screen__layer').dataset.same = '1'`)
  const state = () => page.evaluate(`(() => { const s = ${onAir}; return { layers: s.querySelectorAll('.live-screen__layer').length, same: s.querySelector('.live-screen__layer')?.dataset.same === '1', later: s.querySelectorAll('[data-later]').length, reveal: s.querySelectorAll('[data-reveal]').length, clarify: !!s.querySelector('.page--reveal-clarify'), mark: !!s.querySelector('[data-reveal] mark.md-mark'), gold: s.querySelector('.md-c-gold')?.innerText ?? '' } })()`)
  const first = await state()
  check(first.later === 2 && first.reveal === 0, `antes del primer clic, los dos puntos esperan en su lugar (${JSON.stringify(first)})`)
  await key(page, "ArrowRight", "ArrowRight", 39)
  await sleep(300)
  const one = await state()
  check(one.same && one.layers === 1 && one.reveal === 1 && one.later === 1 && one.clarify, `un clic no cambia de pantalla: solo aparece el punto nuevo, con «animate: clarify» (${JSON.stringify(one)})`)
  await key(page, "ArrowRight", "ArrowRight", 39)
  await sleep(300)
  const two = await state()
  check(two.same && two.reveal === 1 && two.later === 0 && two.mark && two.gold === "fe", `el segundo clic trae «==gracia==» con marcador y «fe» en dorado (${JSON.stringify(two)})`)
  await shot(page, "4-markdown-vivo")

  // Slidev's fact and an agenda, each with its own look; 1…9 goes to that
  // screen of what is on air.
  await key(page, "ArrowRight", "ArrowRight", 39)
  await sleep(500)
  const fact = await page.evaluate(`(() => { const s = ${onAir}; return { fact: !!s.querySelector('.page--v-fact'), title: s.querySelector('.page-title')?.innerText ?? '' } })()`)
  check(fact.fact && fact.title === "3.000", `«layout: fact» pone el número grande (${JSON.stringify(fact)})`)
  await key(page, "ArrowRight", "ArrowRight", 39)
  await sleep(500)
  const agenda = await page.evaluate(`[...(${onAir}).querySelectorAll('.page--v-agenda .ag-time')].map(e => e.innerText)`)
  check(agenda.join() === "19:00,20:00", `«layout: agenda» pone las horas en columna (${agenda})`)
  await shot(page, "4-agenda")
  await key(page, "1", "Digit1", 49)
  await sleep(500)
  const back = await page.evaluate(`(() => { const s = ${onAir}; return { title: s.innerText.toUpperCase().includes('SALVOS POR GRACIA'), later: s.querySelectorAll('[data-later]').length } })()`)
  check(back.title && back.later === 2, `«1» vuelve a la primera pantalla de lo que está al aire (${JSON.stringify(back)})`)

  // «Resaltar» (H): a word touched on the screen on air is marked for all;
  // the next click of the same slide keeps it, another slide comes clean.
  // Off for now in the console (OFFERS_HIGHLIGHT): then H does nothing.
  await key(page, "h", "KeyH", 72)
  await sleep(200)
  if (await page.evaluate("!document.querySelector('[data-live-highlight]')")) {
    check(await page.evaluate("!document.querySelector('[data-highlighting]')"), "«Resaltar» no se ofrece por ahora: ni el botón ni la tecla H")
  }
  else {
    const at = await page.evaluate(`(() => {
      const title = (${onAir}).querySelector('.page-title')
      const text = [...title.childNodes].find(n => n.nodeType === 3 && n.textContent.includes('gracia'))
      const range = document.createRange()
      const i = text.textContent.indexOf('gracia')
      range.setStart(text, i + 2)
      range.setEnd(text, i + 3)
      const r = range.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })()`)
    for (const type of ["mousePressed", "mouseReleased"])
      await page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 })
    await sleep(500)
    const marked = () => page.evaluate(`[...(${onAir}).querySelectorAll('mark.live-mark')].map(m => m.innerText).filter(Boolean)`)
    const m1 = await marked()
    check(m1.length === 1 && m1[0].toLowerCase() === "gracia", `con «Resaltar», tocar «gracia» la marca en la pantalla al aire (${m1})`)
    await key(page, "Escape", "Escape", 27)
    await key(page, "ArrowRight", "ArrowRight", 39)
    await sleep(400)
    const m2 = await marked()
    check(m2.some(m => m.toLowerCase() === "gracia"), `el siguiente clic de la misma diapositiva la mantiene (${m2})`)
    await key(page, "ArrowRight", "ArrowRight", 39)
    await key(page, "ArrowRight", "ArrowRight", 39)
    await sleep(400)
    check((await marked()).length === 0, "la diapositiva siguiente llega sin resaltar")
  }

  // Slides from a template (the wizard): the gallery, one template as Canva
  // shows it, filled; then, in the editor, its texts to change, a slide from
  // a model, «Duplicar» and saving a model and a template of its own.
  await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('cultos')); all.push({ id: 'diapos', title: 'Diapositivas', date: '2026-12-06', updatedAt: Date.now(), items: [{ id: 'd1', kind: 'screen', layout: 'title', eyebrow: '', title: 'Bienvenidos', body: '', reference: '' }] }); localStorage.setItem('cultos', JSON.stringify(all)); localStorage.setItem('cultoId', 'diapos'); localStorage.removeItem('slideTemplates'); localStorage.removeItem('slideModels') })()`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-add-slides]')", 30000)
  await page.evaluate("document.querySelector('[data-add-slides]').click()")
  await page.waitFor("[...document.querySelectorAll('[data-add-tile]')].some(m => m.innerText.trim() === 'Ver todas')", 5000)
  await page.evaluate("[...document.querySelectorAll('[data-add-tile]')].find(m => m.innerText.trim() === 'Ver todas').click()")
  await page.waitFor("document.querySelector('[data-wizard-gallery]')", 5000)
  await page.waitFor("document.querySelectorAll('[data-wizard-gallery] [data-wizard-template] .culto-screen').length >= 25", 30000)
  const gallery = await page.evaluate("({ cards: [...document.querySelectorAll('[data-wizard-template]')].map(c => c.dataset.wizardTemplate), blank: !!document.querySelector('[data-wizard-blank]') })")
  check(gallery.cards.length === 25 && new Set(gallery.cards).size === 25 && gallery.blank, `el asistente abre la galería de plantillas de diapositivas, con su portada dibujada (${gallery.cards.join(" · ")})`)
  await shot(page, "7-diapositivas-galeria")
  await page.evaluate("document.querySelector('[data-wizard-template=predicacion]').click()")
  await page.waitFor("document.querySelectorAll('[data-wizard-models] .culto-screen').length === 16", 15000)
  const typeIn = async (selector, text) => {
    await page.evaluate(`document.querySelector('${selector}').focus()`)
    await page.send("Input.insertText", { text })
  }
  await typeIn("[data-wizard-title]", "La gracia que nos alcanza")
  await typeIn("[data-wizard-passage] input", "ef 2:1-10")
  await page.waitFor("document.querySelector('[data-wizard-reading]')?.innerText.includes('versículos')", 15000)
  const readingNote = await page.evaluate("document.querySelector('[data-wizard-reading]').innerText.trim()")
  check(/Efesios 2:1-10/.test(readingNote) && /10 versículos/.test(readingNote), `«Pasaje» es el de las citas: «ef 2:1-10» se entiende y su texto va a «Lectura» (${readingNote})`)
  await typeIn("[data-wizard-point=\"0\"]", "Muertos en delitos")
  await page.evaluate("document.querySelector('[data-wizard-add-point]').click()")
  await sleep(200)
  await page.evaluate("document.querySelector('[data-wizard-pick=pregunta] button, [data-wizard-pick=pregunta]').click()")
  await sleep(400)
  const wzDetail = await page.evaluate("({ use: document.querySelector('[data-wizard-use]').innerText.trim(), count: document.querySelector('[data-wizard-count]').innerText.trim(), looks: document.querySelectorAll('[data-wizard-look]').length })")
  // 7 of its 16 models (the others are optional), without the question; 3 points with 2 slides each: 4 + 6 = 10.
  check(wzDetail.use.includes("(10)") && wzDetail.looks === 4, `con sus diapositivas (sin la pregunta), sus estilos y tres puntos (${JSON.stringify(wzDetail)})`)
  await shot(page, "8-diapositivas-detalle")
  await page.evaluate("document.querySelector('[data-wizard-look=pagina]').click()")
  await page.evaluate("document.querySelector('[data-wizard-use]').click()")
  await page.waitFor("!document.querySelector('[data-wizard-detail]')", 5000)
  await sleep(400)
  const deckItem = (await current()).items.at(-1)
  const md = deckItem?.markdown ?? ""
  check(deckItem?.kind === "markdown" && deckItem.title === "La gracia que nos alcanza" && deckItem.background?.kind === "gallery" && md.includes("template: predicacion") && md.includes("deck-style-title: merriweather") && md.includes("# Muertos en delitos") && md.includes("eyebrow: Punto 3") && /\*\*1\*\* \S/.test(md) && md.includes("Efesios 2:1-10") && !md.includes("Para pensar") && md.split(/\n---\n/).length > 9, "la presentación llega con el estilo elegido, el título, el pasaje y los puntos")
  const pend = await page.evaluate("document.querySelector('[data-pending-list]')?.innerText ?? ''")
  check(/textos? de ejemplo/.test(pend), `lo que quedó sin rellenar está en «Por completar» (${pend.replace(/\s+/g, " ").slice(0, 90)})`)

  // In the editor.
  await page.waitFor("document.querySelector('[data-markdown-open]')", 10000)
  await page.evaluate("document.querySelector('[data-markdown-open]').click()")
  await page.waitFor("document.querySelector('[data-markdown-next-todo]')", 10000)
  await page.waitFor("document.querySelector('[data-markdown-rail-todo]')", 15000)
  await page.evaluate("document.querySelector('[data-markdown-next-todo]').click()")
  await sleep(200)
  const todoSel = await page.evaluate("(() => { const t = document.querySelector('[data-markdown-text] textarea, textarea[data-markdown-text]'); return t.value.slice(t.selectionStart, t.selectionEnd) })()")
  check(/^\[\[.+\]\]$/.test(todoSel), `«N textos por cambiar» elige el siguiente en el texto, para escribir encima (${todoSel})`)
  // Each element, chosen by touching it in the view, changed in «Ajustes».
  const area = "document.querySelector('textarea[data-markdown-text]')"
  await page.evaluate("document.querySelector('[data-markdown-rail-slide]').click()")
  await page.waitFor("document.querySelector('.me-stage .page-title')", 10000)
  const chips = await page.evaluate("[...document.querySelectorAll('[data-markdown-elements] [data-element]')].map(c => c.dataset.element)")
  await page.evaluate("document.querySelector('.me-stage .page-title').click()")
  await page.waitFor("document.querySelector('[data-element-edit]')", 5000)
  await sleep(300)
  const picked = await page.evaluate(`({ chip: document.querySelector('[data-element-edit]')?.dataset.elementEdit, label: document.querySelector('[data-element-edit] b')?.innerText, outlined: document.querySelector('.me-stage .me-sel')?.className ?? '' })`)
  check(picked.chip === "heading-1" && picked.label === "Título" && picked.outlined.includes("page-title") && chips.includes("eyebrow-1") && chips.includes("text-1"), `tocar el título en la vista lo elige: marcado, con su campo en «Ajustes» (${JSON.stringify(picked)})`)
  await page.evaluate("(() => { const f = document.querySelector('[data-element-field]'); f.focus(); f.select() })()")
  await page.send("Input.insertText", { text: "Gracia sobre gracia" })
  await sleep(500)
  const retitled = await page.evaluate(`({ text: ${area}.value.includes('# Gracia sobre gracia'), seen: document.querySelector('.me-stage .page-title')?.innerText })`)
  const titleMarked = await page.evaluate("getComputedStyle(document.querySelector('.me-stage .page-title')).outlineStyle")
  check(titleMarked === "solid", `el título elegido queda marcado en la vista, también después de escribir (${titleMarked})`)
  check(retitled.text && /Gracia sobre gracia/.test(retitled.seen ?? ""), `escribir en su campo cambia el texto y la vista al momento (${retitled.seen})`)
  await page.evaluate("document.querySelector('.me-stage .page-reference').click()")
  await page.waitFor("document.querySelector('[data-element-edit]')?.dataset.elementEdit === 'text-1'", 5000)
  const hintShown = await page.evaluate("({ value: document.querySelector('[data-element-field]').value, hint: document.querySelector('[data-element-field]').placeholder, badge: document.querySelector('[data-element-edit]').innerText.includes('Por cambiar') })")
  check(hintShown.value === "" && hintShown.hint === "Nombre de quien predica" && hintShown.badge, `un texto de ejemplo se muestra como pista, para escribir encima (${JSON.stringify(hintShown)})`)
  await page.evaluate("document.querySelector('[data-element-field]').focus()")
  await page.send("Input.insertText", { text: "Pastora Ana" })
  await sleep(400)
  await shot(page, "9b-elemento")
  check(await page.evaluate(`${area}.value.includes('Pastora Ana') && !${area}.value.includes('[[Nombre de quien predica]]')`), "lo escrito reemplaza el texto de ejemplo")
  const phStyle = await page.evaluate("getComputedStyle(document.querySelector('.me .md-ph') ?? document.body).outlineStyle")
  await shot(page, "9-diapositivas-editor")
  const slidesNow = () => page.evaluate("document.querySelectorAll('[data-markdown-rail-slide]').length")
  let n0 = await slidesNow()
  await page.evaluate("document.querySelector('[data-markdown-rail-new]').click()")
  await page.waitFor("document.querySelector('[data-model-picker]')", 5000)
  await page.waitFor("document.querySelectorAll('[data-model-picker] [data-model] .culto-screen').length >= 7", 15000)
  const modelTabs = await page.evaluate("[...document.querySelectorAll('[data-model-tab]')].map(t => t.dataset.modelTab + (t.getAttribute('aria-selected') === 'true' ? '*' : ''))")
  check(modelTabs.join() === "this*,common,other", `«Nueva diapositiva» ofrece los modelos de su plantilla primero, los comunes y los de otra (${modelTabs})`)
  await page.evaluate("document.querySelector('[data-model=p-clave]').click()")
  await page.waitFor(`document.querySelectorAll('[data-markdown-rail-slide]').length === ${n0 + 1}`, 10000)
  await page.evaluate("document.querySelector('[data-markdown-rail-new]').click()")
  await page.waitFor("document.querySelector('[data-model-tab=common]')", 5000)
  await page.evaluate("document.querySelector('[data-model-tab=common]').click()")
  await page.waitFor("document.querySelector('[data-model=dos-columnas]')", 5000)
  await page.evaluate("document.querySelector('[data-model=dos-columnas]').click()")
  await page.waitFor(`document.querySelectorAll('[data-markdown-rail-slide]').length === ${n0 + 2}`, 10000)
  pass(`un modelo de la plantilla y uno común se insertan después de la elegida (${n0} → ${n0 + 2}; marcado ${phStyle})`)
  await page.evaluate("document.querySelector('[data-markdown-rail-new]').click()")
  await page.waitFor("document.querySelector('[data-model-tab=common]')", 5000)
  await page.evaluate("document.querySelector('[data-model-tab=common]').click()")
  await page.waitFor("document.querySelector('[data-model=imagen]')", 5000)
  await page.evaluate("document.querySelector('[data-model=imagen]').click()")
  await page.waitFor("document.querySelector('.me-stage img')", 15000)
  await page.evaluate("document.querySelector('.me-stage img').click()")
  await page.waitFor("document.querySelector('[data-element-picture]')", 5000)
  await page.evaluate("document.querySelector('[data-element-picture]').click()")
  await page.waitFor("document.querySelector('[aria-label=\"Imágenes de la galería\"] [role=option]')", 5000)
  await page.evaluate("[...document.querySelectorAll('[aria-label=\"Imágenes de la galería\"] [role=option]')].find(o => o.innerText.includes('Una vela')).click()")
  await sleep(500)
  const pictured = await page.evaluate(`({ meta: /image: vela/.test(${area}.value), seed: /image: semilla/.test(${area}.value), shown: document.querySelector('[data-element-edit]')?.innerText ?? '' })`)
  await shot(page, "9c-imagen")
  const imgMarked = await page.evaluate("(() => { const i = document.querySelector('.me-stage img.me-sel'); return i ? getComputedStyle(i).outlineStyle : 'none' })()")
  check(imgMarked === "solid", `la imagen elegida queda marcada en la vista (${imgMarked})`)
  check(pictured.meta && !pictured.seed && pictured.shown.includes("Una vela"), `una imagen se elige en la vista y se cambia por otra de la galería (${pictured.shown.replace(/\s+/g, " ").slice(0, 60)})`)
  n0++
  const addMenuItem = async (attr) => {
    await page.evaluate("document.querySelector('[data-markdown-add-menu]').click()")
    await page.waitFor(`document.querySelector('[${attr}]')`, 5000)
    await page.evaluate(`document.querySelector('[${attr}]').click()`)
  }
  // The picture's window closes, and gives its focus back, before the menu opens.
  await page.waitFor("!document.querySelector('[aria-label=\"Imágenes de la galería\"]')", 5000)
  await sleep(400)
  await page.evaluate("document.querySelector('[data-markdown-duplicate-this]').click()")
  await page.waitFor(`document.querySelectorAll('[data-markdown-rail-slide]').length === ${n0 + 3}`, 10000)
  pass("«Duplicar esta diapositiva» pone una igual justo después")
  await addMenuItem("data-markdown-save-model")
  await page.waitFor("document.querySelector('[data-markdown-save-name]')", 5000)
  await page.evaluate("(() => { const i = document.querySelector('[data-markdown-save-name]'); i.focus(); i.select() })()")
  await page.send("Input.insertText", { text: "Comparación" })
  await page.evaluate("document.querySelector('[data-markdown-save]').requestSubmit()")
  await page.waitFor("!document.querySelector('[data-markdown-save]')", 5000)
  await addMenuItem("data-markdown-save-template")
  await page.waitFor("document.querySelector('[data-markdown-save-name]')", 5000)
  await page.evaluate("(() => { const i = document.querySelector('[data-markdown-save-name]'); i.focus(); i.select() })()")
  await page.send("Input.insertText", { text: "Mi predicación" })
  await page.evaluate("document.querySelector('[data-markdown-save]').requestSubmit()")
  await page.waitFor("!document.querySelector('[data-markdown-save]')", 5000)
  const savedSlides = await page.evaluate("({ models: JSON.parse(localStorage.getItem('slideModels') ?? '[]'), templates: JSON.parse(localStorage.getItem('slideTemplates') ?? '[]') })")
  check(savedSlides.models.length === 1 && savedSlides.models[0].label === "Comparación" && savedSlides.models[0].markdown.includes("layout: image-right") && savedSlides.templates.length === 1 && savedSlides.templates[0].label === "Mi predicación" && savedSlides.templates[0].models.length === n0 + 3, `«Guardar como modelo» y «Guardar como plantilla» los guardan (${savedSlides.models.length} modelo, plantilla de ${savedSlides.templates[0]?.models.length} de ${n0 + 3}; ${JSON.stringify(savedSlides.models[0]?.markdown?.slice(0, 60))} ${savedSlides.models[0]?.label})`)
  await page.evaluate("document.querySelector('[data-markdown-rail-new]').click()")
  await page.waitFor("document.querySelector('[data-model-tab=mine]')", 5000)
  pass("el modelo propio aparece en «Mis modelos»")
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
  await page.waitFor("!document.querySelector('[data-model-picker]')", 5000)
  // The background: touching the view where nothing is, chosen and changed in «Ajustes».
  await page.evaluate("document.querySelector('.me-stage .projection-bg').click()")
  await page.waitFor("document.querySelector('[data-element-edit]')?.dataset.elementEdit === 'background-1'", 5000)
  await page.waitFor("document.querySelector('[data-element-edit] [data-background-picker] [role=radio]')", 5000)
  await page.evaluate("[...document.querySelectorAll('[data-element-edit] [data-background-picker] [role=radio]')].find(r => (r.closest('label, div')?.innerText ?? '').includes('Galería') || r.getAttribute('value') === 'gallery').click()")
  await page.waitFor("document.querySelector('[data-element-edit] [data-background-picker] [role=radio][aria-label]')", 5000)
  const bgMarked = await page.evaluate("(() => { const f = document.querySelector('.me-stage .projection-frame.me-sel'); return f && getComputedStyle(f, '::after').boxShadow.includes('inset') ? 'solid' : 'none' })()")
  const bgTile = await page.evaluate("(() => { const t = [...document.querySelectorAll('[data-element-edit] [data-background-picker] [role=radio]')].find(r => r.getAttribute('aria-label') && r.getAttribute('aria-checked') !== 'true'); t.click(); return t.getAttribute('aria-label') })()")
  await sleep(500)
  const bgSet = await page.evaluate(`({ written: /^background: .+/m.test(${area}.value), chip: document.querySelector('[data-element-edit] [role=radio][aria-checked=true][aria-label]')?.getAttribute('aria-label') ?? '' })`)
  await shot(page, "9d-fondo")
  check(bgMarked === "solid" && bgSet.written && bgSet.chip.includes(bgTile), `tocar el fondo en la vista lo elige: marcado, y se cambia en «Ajustes» (${bgMarked}, ${bgSet.written}, ${bgTile}; ${bgSet.chip.replace(/\s+/g, " ")})`)
  // A diagram: touched in the view, its code changed in «Ajustes».
  await page.evaluate(`(() => { const t = ${area}; const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, t.value + '\\n\\n---\\n\\n## Camino\\n\\n\`\`\`mermaid\\nflowchart LR\\n  A[Oír] --> B[Creer]\\n\`\`\`\\n'); t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await sleep(300)
  await page.evaluate("[...document.querySelectorAll('[data-markdown-rail-slide]')].at(-1).click()")
  await page.waitFor("document.querySelector('.me-stage .md-diagram svg')", 20000)
  await page.evaluate("document.querySelector('.me-stage .md-diagram').click()")
  await page.waitFor("document.querySelector('[data-element-edit]')?.dataset.elementEdit === 'diagram-1'", 5000)
  const diagramField = await page.evaluate("document.querySelector('[data-element-field]')?.value ?? ''")
  await page.evaluate("(() => { const f = document.querySelector('[data-element-field]'); f.focus(); f.setSelectionRange(f.value.length, f.value.length) })()")
  await page.send("Input.insertText", { text: "\n  B --> C[Vivir]" })
  await page.waitFor("[...document.querySelectorAll('.me-stage .md-diagram svg')].some(s => s.textContent.includes('Vivir'))", 20000)
  await page.waitFor("!!document.querySelector('.me-stage .md-diagram.me-sel svg')", 5000).catch(() => {})
  const diagramMarked = await page.evaluate("(() => { const d = document.querySelector('.me-stage .md-diagram.me-sel'); return d ? getComputedStyle(d).outlineStyle : 'none' })()")
  await shot(page, "9e-diagrama")
  check(diagramField.startsWith("flowchart LR") && diagramMarked === "solid" && await page.evaluate(`/\`\`\`mermaid\\nflowchart LR\\n {2}A\\[Oír\\] --> B\\[Creer\\]\\n {2}B --> C\\[Vivir\\]\\n\`\`\`/.test(${area}.value)`), `tocar un diagrama en la vista lo elige: su código se cambia en «Ajustes» y se dibuja al momento (${diagramMarked})`)

  // Made of parts: the picker by groups and by search; «Título: texto» drawn
  // apart, and each one in its field.
  await page.evaluate("document.querySelector('[data-markdown-rail-new]').click()")
  await page.waitFor("document.querySelector('[data-model-tab=common]')", 5000)
  await page.evaluate("document.querySelector('[data-model-tab=common]').click()")
  await page.waitFor("document.querySelector('[data-model-group=compare]')", 5000)
  await page.evaluate("document.querySelector('[data-model-group=compare]').click()")
  await page.waitFor("document.querySelector('[data-model=comparacion]') && !document.querySelector('[data-model=portada]')", 5000)
  await page.evaluate("document.querySelector('[data-model-search]').focus()")
  await page.send("Input.insertText", { text: "tarjetas" })
  await page.waitFor("document.querySelector('[data-model=tarjetas]') && !document.querySelector('[data-model=comparacion]')", 5000)
  pass("los modelos comunes se eligen por grupos, y se buscan por su nombre")
  await page.evaluate("document.querySelector('[data-model=tarjetas]').click()")
  await page.waitFor("document.querySelectorAll('.me-stage .page--v-cards .it-h').length === 3", 15000)
  await page.evaluate("document.querySelector('.me-stage .page--v-cards .it-h').click()")
  await page.waitFor("document.querySelector('[data-element-part=title]')", 5000)
  await typeIn("[data-element-part=title]", "Fe viva ")
  await typeIn("[data-element-part=text]", "la que obra")
  await sleep(500)
  const parts = await page.evaluate(`({ text: ${area}.value.includes('- Fe viva: la que obra'), seen: document.querySelector('.me-stage .page--v-cards .it').innerText })`)
  await shot(page, "9f-tarjetas")
  check(parts.text && /Fe viva\s+la que obra/.test(parts.seen), `una tarjeta se rellena con su título y su texto, cada uno en su campo (${JSON.stringify(parts)})`)

  // Two things on one slide: each combined model whole on one screen, the
  // list beside the picture in parts, and changed from the panel.
  await page.evaluate("document.querySelector('[data-markdown-rail-new]').click()")
  await page.waitFor("document.querySelector('[data-model-tab=common]')", 5000)
  await page.evaluate("document.querySelector('[data-model-tab=common]').click()")
  await page.waitFor("document.querySelector('[data-model-group=combined]')", 5000)
  await page.evaluate("document.querySelector('[data-model-group=combined]').click()")
  await page.waitFor("document.querySelectorAll('[data-model] .culto-screen').length === 12 && !document.querySelector('[data-model=portada]')", 15000)
  await sleep(500)
  await shot(page, "9g-completas")
  const combined = await page.evaluate(`[...document.querySelectorAll('[data-model]')].map(m => ({ id: m.dataset.model, parts: m.querySelectorAll('.md-col.pt .it').length, over: [...m.querySelectorAll('.page-body, .md-col')].some(b => b.scrollHeight > b.clientHeight + 2) }))`)
  const COMBINED = { "imagen-pasos": 3, "imagen-tarjetas": 3, "imagen-tiempo": 3, "actividad-imagen": 3, "proyecto": 3, "versiculo-pasos": 3, "versiculo-tarjetas": 3, "dos-programas": 6, "hecho-falta": 6, "problema-respuesta": 3, "cifras-explicadas": 2, "tabla-conclusion": 0 }
  const wrong = combined.filter(c => c.over || c.parts !== COMBINED[c.id])
  check(combined.length === 12 && !wrong.length, `los modelos completos caben enteros en una pantalla (${wrong.length ? JSON.stringify(wrong) : combined.length})`)
  await page.evaluate("document.querySelector('[data-model=imagen-pasos]').click()")
  await page.waitFor("document.querySelectorAll('.me-stage .md-col.pt-steps .it-h').length === 3", 15000)
  // The panel opens on the first text to fill in: back to the whole slide.
  await sleep(600)
  await page.evaluate("document.querySelector('[data-element-back]')?.click()")
  await page.waitFor("document.querySelector('[data-slide-parts]')", 5000)
  check((await page.evaluate("document.querySelector('[data-slide-parts]').innerText")).includes("Pasos"), "al lado de una imagen, la lista sale en pasos y «Ajustes» dice cómo va")
  // The picture of the gallery keeps the side where its motif is.
  await page.evaluate(`(() => { const a = ${area}; a.value = a.value.replace(/image: camino(?![\\s\\S]*image: camino)/, 'image: ancla'); a.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await page.waitFor("document.querySelector('.me-stage .md-img--left')", 5000)
  check(await page.evaluate("getComputedStyle(document.querySelector('.me-stage .md-img--left')).objectPosition").then(p => p.startsWith("0%") || p.startsWith("left")), "una imagen de la galería conserva el lado donde está su dibujo")

  // The scene, only on the cover: the others on the plate of what they are,
  // with their ornaments; and the same background in all, if it is chosen.
  const plates = () => page.evaluate(`[...document.querySelectorAll('[data-markdown-rail-slide]')].map(s => ({ plate: /laminas\\/([\\w-]+)/.exec(getComputedStyle(s.querySelector('.projection-bg')).backgroundImage)?.[1] ?? '', dress: s.querySelector('.page--dress') ? 1 : 0 }))`)
  await sleep(500)
  const dressed = await plates()
  check(!dressed[0].plate && !dressed[0].dress && new Set(dressed.map(d => d.plate).filter(Boolean)).size >= 4 && dressed.filter(d => d.plate).every(d => d.dress), `la portada lleva la escena y las demás la lámina de lo que son (${[...new Set(dressed.map(d => d.plate || "escena"))].join(", ")})`)
  const plateFiles = await page.evaluate(`Promise.all(${JSON.stringify([...new Set(dressed.map(d => d.plate).filter(Boolean))])}.map(p => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth === 1920); i.onerror = () => ok(false); i.src = '/img/culto/laminas/' + p + '.webp' }))).then(r => r.every(Boolean))`)
  check(plateFiles, "y todas sus imágenes existen")
  await page.evaluate("[...document.querySelectorAll('[role=tab]')].find(t => t.innerText.trim() === 'Presentación').click()")
  await page.waitFor("document.querySelector('[data-deck-plates]')", 5000)
  await page.evaluate("(document.querySelector('[data-deck-plates] [role=switch]') ?? document.querySelector('[data-deck-plates]')).click()")
  await page.waitFor(`/^deck-plates: none/m.test(${area}.value)`, 5000)
  await sleep(800)
  check((await plates()).every(d => !d.plate && !d.dress), "sin las láminas, todas con el fondo de la presentación")
  await shot(page, "9h-sin-laminas")

  // «Presentación» in the bar: a grid with the templates themselves.
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-add-slides]')", 30000)
  await page.evaluate("document.querySelector('[data-add-slides]').click()")
  await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
  await shot(page, "10-diapositivas-grilla")
  const slideTiles = await page.evaluate("[...document.querySelectorAll('[data-add-grid] [data-add-tile]')].map(t => t.innerText.trim())")
  check(["Predicación", "Estudio bíblico", "Santa Cena", "Mi predicación", "Ver todas", "En blanco", "Subir archivo"].every(x => slideTiles.includes(x)) && !(await page.evaluate("!!document.querySelector('[role=menuitem]')")), `«Presentación» abre una grilla con las plantillas, la propia y las otras formas (${slideTiles.length})`)
  await page.evaluate("[...document.querySelectorAll('[data-add-grid] [data-add-tile]')].find(t => t.innerText.trim() === 'Estudio bíblico').click()")
  await page.waitFor("document.querySelector('[data-wizard-detail]')", 5000)
  const startedIn = await page.evaluate("document.querySelector('[role=dialog] h2')?.innerText.trim()")
  check(startedIn === "Estudio bíblico", `una plantilla de la grilla abre el asistente directo en ella (${startedIn})`)
  page.close()
}
catch (e) {
  fail(e.message)
}
finally {
  chrome.kill()
  server.close()
}
