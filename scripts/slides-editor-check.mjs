// The editor of a presentation's slides, on a computer, a tablet and a phone:
// moving, duplicating and taking out slides with «Deshacer», changing an
// element by touching it, the designs, adding, «Ver todas», «Probar», the
// keys, and what is kept of a slide (hidden in the service) when it moves.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>). SHOTS=<dir> also
// saves screenshots; PART=pc|tab|tel, only one of them (they can run at the
// same time). Run: pnpm pwa:check:slides

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PART = process.env.PART ?? ""
const PORT = 3350 + 2 * Math.max(0, ["pc", "tab", "tel"].indexOf(PART))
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

const PROFILE = `/tmp/pwa-chrome-validation-slides${PART}`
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

const MARKDOWN = `---
eyebrow: Juan 3:1-16
deck-style-title: literata
background: lampara
---

# Nacer de nuevo

Serie «Encuentros con Jesús»

---

> De cierto te digo, que el que no naciere de nuevo, no puede ver el reino de Dios.
> Juan 3:3

---
layout: section
eyebrow: Punto 1
---

# Una religión que no alcanza

---

## Quién era Nicodemo

<v-clicks>

- Fariseo y maestro de Israel
- Principal entre los judíos
- Vino a Jesús de noche

</v-clicks>

---
layout: statement
---

# [[Una frase para llevar a casa]]
`
const CULTO = [{
  id: "d",
  title: "Culto dominical",
  date: today(),
  createdAt: Date.now(),
  updatedAt: Date.now(),
  items: [
    { id: "w", kind: "screen", layout: "title", moment: "welcome", title: "Bienvenidos" },
    { id: "m", kind: "markdown", title: "Nacer de nuevo", markdown: MARKDOWN },
  ],
}]

let page
let failed = false
async function shot(name) {
  if (!process.env.SHOTS)
    return
  const { data } = await page.send("Page.captureScreenshot", { format: "png" })
  writeFileSync(path.join(process.env.SHOTS, `slides-${name}.png`), Buffer.from(data, "base64"))
}
const size = (width, height, mobile = false) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile })
const click = async (selector) => {
  await page.waitFor(`document.querySelector(${JSON.stringify(selector)})`, 10000)
  await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.getBoundingClientRect().width).click()`)
  await sleep(350)
}
async function key(name, modifiers = 0, code = 0) {
  const params = { key: name, code: name.length === 1 ? `Key${name.toUpperCase()}` : name, modifiers, windowsVirtualKeyCode: code || (name.length === 1 ? name.toUpperCase().charCodeAt(0) : 0) }
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...params })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...params })
  await sleep(350)
}
const TEXT = "document.querySelector('textarea[data-markdown-text]').value"
const text = () => page.evaluate(TEXT)
/** The slides by their first words, in order. */
const order = () => page.evaluate(`${TEXT}.split('\\n').filter(l => /^(#{1,3} |> De)/.test(l)).map(l => l.replace(/^[#>\\s[]+/, '').split(' ').slice(0, 2).join(' ')).join(' | ')`)
const stored = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items[1]")
const chosen = () => page.evaluate("document.querySelector('[data-markdown-at]').innerText")
const box = selector => page.evaluate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.getBoundingClientRect().width); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } })()`)
/** Nothing out of the window, and no button cut by it. */
const cut = () => page.evaluate("[...document.querySelectorAll('[data-markdown-editor] button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && !b.closest('.md-designs__list, .me-rail, .me-panel, .overflow-x-auto, [class*=toolbar], .mt') && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1) }).map(b => b.ariaLabel || b.innerText)")
async function drag(from, to) {
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x, y: from.y })
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: from.x, y: from.y, button: "left", clickCount: 1, buttons: 1 })
  for (let i = 1; i <= 14; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + (to.x - from.x) * i / 14, y: from.y + (to.y - from.y) * i / 14, button: "left", buttons: 1 })
    await sleep(35)
  }
  await sleep(200)
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", clickCount: 1 })
  await sleep(600)
}
/** The service as at first, and its presentation open. */
async function start(width, height, mobile) {
  await size(width, height, mobile)
  await page.goto(`${ORIGIN}/culto`)
  await page.evaluate(`(() => { localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify(CULTO))}); localStorage.setItem('cultoId', 'd'); localStorage.setItem('songbookId', 'lavilla'); localStorage.removeItem('slides-table') })()`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("[...document.querySelectorAll('[data-order-choose]')].some(b => /Nacer/.test(b.closest('li').innerText))", 20000)
  await sleep(700)
  await page.evaluate("[...document.querySelectorAll('[data-order-choose]')].find(b => /Nacer/.test(b.closest('li').innerText)).click()")
  await sleep(500)
}
const opened = () => page.waitFor("document.querySelectorAll('[data-markdown-rail-slide] .culto-screen, .me-stage .culto-screen').length > 0", 15000)

try {
  for (let i = 0; i < 80 && !(serverReady && page); i++) {
    await sleep(250)
    const target = await fetch(`http://localhost:${PORT + 1}/json/new?about:blank`, { method: "PUT" }).then(r => r.json()).catch(() => null)
    if (target)
      page = await connect(target.webSocketDebuggerUrl)
  }
  await size(1440, 900)
  await page.goto(`${ORIGIN}/culto`)
  await sleep(1200)

  if (!PART || PART === "pc") {
    console.log("\nComputadora")
    await start(1440, 900, false)
    await click("[data-markdown-open]")
    await opened()
    await sleep(1200)
    await shot("pc-1")
    const stage = await box(".me-stage")
    check(stage.w * stage.h / (1440 * 900) > 0.24, `la diapositiva ocupa ${Math.round(stage.w * stage.h / 12960)} % de la pantalla (antes, 15 %)`)
    check(await page.evaluate("getComputedStyle(document.querySelector('.me-stage .page-title')).color === getComputedStyle(document.querySelector('.me-stage .page-reference')).color"), "el título se ve con el color del proyector, no con el del editor")
    check(await page.evaluate("document.querySelector('[data-markdown-tab=slide]').getAttribute('aria-selected') === 'true'"), "abre en «Diapositiva»")
    check(!(await cut()).length, `ningún botón cortado (${await cut()})`)
    await page.waitFor("document.querySelectorAll('[data-design] .culto-screen').length === 18", 15000)
    check(await page.evaluate("[...document.querySelectorAll('[data-design]')].filter(d => d.innerText.includes('Nacer de nuevo')).length >= 9"), "los diseños se dibujan con lo que dice la diapositiva")
    const clicks = await page.evaluate("({ tag: document.querySelectorAll('[data-markdown-rail-slide]')[3].innerText, spill: !!document.querySelector('[data-markdown-spill]') })")
    await click("[data-markdown-rail-slide='3']")
    await sleep(300)
    check(/3 clics/.test(clicks.tag) && !await page.evaluate("!!document.querySelector('[data-markdown-spill]')"), "los puntos con clic dicen «3 clics», no que el texto no cabe")

    // Moving.
    const at = async i => page.evaluate(`(() => { const b = document.querySelectorAll('[data-markdown-rail-slide]')[${i}].getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`)
    await drag(await at(0), { ...(await at(2)), y: (await at(2)).y + 20 })
    await shot("pc-2-movida")
    const movedOrder = await order()
    const moved = await text()
    check(/^De cierto \| Una religión \| Nacer de/.test(movedOrder), `arrastrar la portada la deja tercera (${movedOrder})`)
    check(moved.startsWith("---\ndeck-style-title: literata\n") && /layout: cover\neyebrow: Juan/.test(moved), "las letras de la presentación siguen arriba; la portada sigue siendo portada")
    await click("[data-markdown-undo]")
    check(await text() === MARKDOWN, "«Deshacer» deja el texto exactamente como estaba")

    // The keys.
    await click("[data-markdown-rail-slide='1']")
    await key("ArrowDown", 1, 40)
    check(/^Nacer de \| Una religión \| De cierto/.test(await order()) && await chosen() === "3 de 5", `Alt+↓ la baja y sigue elegida (${await chosen()})`)
    await key("z", 2)
    await click("[data-markdown-rail-slide='1']")
    await key("Delete", 0, 46)
    check(await page.evaluate("document.querySelectorAll('[data-markdown-rail-slide]').length") === 4 && !(await text()).includes("De cierto"), "Supr quita la elegida")
    await key("z", 2)
    check(await text() === MARKDOWN, "Ctrl+Z la devuelve")
    await key("Z", 10)
    check(!(await text()).includes("De cierto"), "Ctrl+Mayús+Z la vuelve a quitar")
    await key("z", 2)
    await click("[data-markdown-rail-slide='1']")
    await key("d", 2)
    check((await order()).startsWith("Nacer de | De cierto | De cierto") && await chosen() === "3 de 6", "Ctrl+D la duplica y elige la copia")
    await key("z", 2)

    // An element: touched, written, its letter; and back.
    await click("[data-markdown-rail-slide='0']")
    await page.waitFor("document.querySelector('.me-stage .page-title')", 8000)
    await page.evaluate("document.querySelector('.me-stage .page-title').click()")
    await sleep(500)
    check(await page.evaluate("document.activeElement?.matches('[data-element-field]') && !!document.querySelector('[data-letters-of=title]') && !document.querySelector('[data-markdown-slide]')"), "tocar el título: su campo listo para escribir, con su letra al lado")
    await page.send("Input.insertText", { text: " hoy" })
    await sleep(500)
    check((await text()).includes("# Nacer de nuevo hoy"), "lo escrito en el campo va al texto")
    await shot("pc-3-elemento")
    await key("Escape", 0, 27)
    check(await page.evaluate("!!document.querySelector('[data-markdown-editor]') && !!document.querySelector('[data-markdown-slide]')"), "Escape vuelve a la diapositiva, sin cerrar el editor")
    await click("[data-markdown-add-element=text]")
    check((await text()).includes("[[Un texto]]") && await page.evaluate("document.querySelector('[data-element-edit]')?.dataset.elementEdit.startsWith('text')"), "«Texto» añade uno a la diapositiva y lo deja listo para escribir")

    // A design, and what the bar adds.
    await click("[data-markdown-rail-slide='3']")
    await click("[data-design=two-cols]")
    check(/layout: two-cols/.test(await text()) && (await text()).includes("::right::"), "elegir «Dos columnas» lo escribe, con dónde empieza la segunda")
    await click("[data-markdown-history=undo]")
    check(!(await text()).includes("two-cols"), "y se deshace con la flecha")
    await click("[data-markdown-add=frase]")
    await sleep(500)
    check(await chosen() === "5 de 6" && await page.evaluate("document.querySelector('[data-element-edit]')?.innerText.includes('Por cambiar')"), `«Frase» entra después de la elegida, con su texto por escribir (${await chosen()})`)
    await key("Escape", 0, 27)
    await shot("pc-4-frase")

    // «Presentación» and «Texto»; the tab is remembered.
    await click("[data-markdown-tab=deck]")
    check(await page.evaluate("!!document.querySelector('[data-markdown-deck] [data-letters-line=title]') && !!document.querySelector('[data-deck-own-backgrounds]')"), "«Presentación»: letras, fondo de todas y cuántas tienen el suyo")
    await shot("pc-5-presentacion")
    await click("[data-deck-background-all]")
    check(!/^background:/m.test(await text()), "«Usar este fondo en todas» quita los propios")
    await click("[data-markdown-tab=text]")
    check(await page.evaluate("document.querySelector('[data-markdown-text]').getBoundingClientRect().height > 300"), "«Texto»: el Markdown, a la vista")
    await shot("pc-6-texto")
    await page.evaluate("document.querySelector('[data-markdown-text]').focus()")
    await page.send("Input.insertText", { text: "X" })
    await sleep(300)
    await key("z", 2)
    check(!/^X|\nX/.test(await text()), "Ctrl+Z también dentro del texto")
    await click("[data-markdown-pin]")
    check(await page.evaluate("document.querySelector('[data-markdown-text]').getBoundingClientRect().width > 250 && !!document.querySelector('[data-markdown-panel]')"), "fijado, el texto queda al lado del panel")
    await shot("pc-7-fijado")
    await click("[data-markdown-pin]")
    await click("[data-markdown-ready]")
    await page.waitFor("!document.querySelector('[data-markdown-editor]')", 5000)
    await click("[data-markdown-open]")
    await opened()
    check(await page.evaluate("document.querySelector('[data-markdown-tab=text]').getAttribute('aria-selected') === 'true'"), "al volver, abre en la última pestaña usada")

    // «Ver todas» and «Probar».
    await page.evaluate("document.activeElement?.blur()")
    await key("t")
    await page.waitFor("document.querySelector('[data-markdown-all]')", 5000)
    await sleep(700)
    await shot("pc-8-todas")
    const cards = await page.evaluate("[...document.querySelectorAll('[data-markdown-all-slide]')].map(b => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })")
    const before = await order()
    await drag(cards[2], { x: cards[0].x - 30, y: cards[0].y })
    check((await order()).startsWith("Una religión") && before !== await order(), `en «Ver todas» se ordena arrastrando (${await order()})`)
    await click("[data-markdown-undo]")
    check(await order() === before && await page.evaluate("!!document.querySelector('[data-markdown-all]')"), "«Deshacer» funciona sin cerrarla")
    await page.evaluate("document.querySelectorAll('[data-markdown-all-slide]')[1].click()")
    await page.waitFor("!document.querySelector('[data-markdown-all]')", 5000)
    await sleep(300)
    check(await chosen() === "2 de 6", `tocar una la abre (${await chosen()})`)
    await page.evaluate("document.activeElement?.blur()")
    await key("f")
    await page.waitFor("document.querySelector('[data-markdown-rehearsal] .culto-screen')", 5000)
    await sleep(500)
    const from = await page.evaluate("document.querySelector('[data-rehearsal-at]').innerText")
    await key("ArrowRight", 0, 39)
    await shot("pc-9-probar")
    check(from.startsWith("2 de") && await page.evaluate("document.querySelector('[data-rehearsal-at]').innerText.startsWith('3 de')"), `«Probar» empieza en la elegida y avanza con → (${from})`)
    await key("Escape", 0, 27)
    await page.waitFor("!document.querySelector('[data-markdown-rehearsal]')", 5000)
    check(await page.evaluate("!!document.querySelector('[data-markdown-editor]')"), "Escape sale de la prueba, no del editor")
    await key("o")
    await page.waitFor("document.querySelector('[data-markdown-download]')", 5000)
    await shot("pc-10-opciones")
    check(await page.evaluate("['open-file','download','save-model','save-template','guide-open'].every(x => document.querySelector(`[data-markdown-${x}]`))"), "O abre «Opciones», con los archivos")
    await key("Escape", 0, 27)

    // A slide hidden in the service stays hidden where it goes.
    await page.evaluate("(() => { const c = JSON.parse(localStorage.getItem('cultos')); c[0].items[1].hidden = ['s1']; localStorage.setItem('cultos', JSON.stringify(c)) })()")
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor("[...document.querySelectorAll('[data-order-choose]')].some(b => /Nacer/.test(b.closest('li').innerText))", 20000)
    await sleep(700)
    await page.evaluate("[...document.querySelectorAll('[data-order-choose]')].find(b => /Nacer/.test(b.closest('li').innerText)).click()")
    await sleep(500)
    await click("[data-markdown-open]")
    await opened()
    await sleep(500)
    await click("[data-markdown-rail-slide='1']")
    await page.evaluate("document.activeElement.blur()")
    await key("ArrowUp", 1, 38)
    await sleep(300)
    check(JSON.stringify((await stored()).hidden) === "[\"s0\"]", `una oculta en el culto sigue oculta al moverla (${JSON.stringify((await stored()).hidden)})`)
  }

  if (!PART || PART === "tab") {
    console.log("\nTableta")
    await start(820, 1180, true)
    await click("[data-culto-bar-edit]")
    await opened()
    await sleep(1200)
    await shot("tab-1")
    check(!(await cut()).length && await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), `ningún botón cortado (${await cut()})`)
    await page.evaluate("document.querySelector('.me-stage .page-title').click()")
    await sleep(500)
    await shot("tab-2-elemento")
    check(!!await box("[data-element-edit]") && !!await box(".me-stage"), "tocar el título abre su campo, con la diapositiva a la vista")
  }

  if (!PART || PART === "tel") {
    console.log("\nTeléfono")
    await start(390, 844, true)
    await click("[data-culto-bar-edit]")
    await opened()
    await sleep(1200)
    await shot("tel-1")
    check(!!await box("[data-markdown-editor]"), "«Editar» abre las diapositivas directamente")
    check(!(await cut()).length && await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), `ningún botón cortado (${await cut()})`)
    for (const [name, want] of [["add", "[data-markdown-add=portada]"], ["design", "[data-design=cover]"], ["style", "[data-markdown-slide]"], ["text", "[data-markdown-text]"]]) {
      await click(`[data-markdown-bottom=${name}]`)
      await sleep(500)
      await shot(`tel-2-${name}`)
      check(!!await box(want) && !!await box(".me-stage") && !(await cut()).length, `«${name}» se abre debajo de la diapositiva, que sigue a la vista (${await cut()})`)
    }
    await page.evaluate("document.querySelector('[data-markdown-text]').focus()")
    await sleep(500)
    await shot("tel-3-escribir")
    check(!!await box("[data-markdown-accessory]") && !await box(".me-stage"), "al escribir, el texto se queda con la pantalla")
    await click("[data-markdown-done]")
    await click("[data-markdown-sheet-close]")
    await page.evaluate("document.querySelector('.me-stage .page-title').click()")
    await sleep(500)
    await shot("tel-4-elemento")
    check(!!await box("[data-element-edit]"), "tocar el título sube su campo")
    await click("[data-markdown-sheet-close]")
    await click("[data-markdown-remove-this]")
    await shot("tel-5-quitada")
    await click("[data-markdown-undo]")
    check(await text() === MARKDOWN, "quitar y «Deshacer», también en el teléfono")
    // Holding a slide with the finger, and dragging it.
    const spots = await page.evaluate("[...document.querySelectorAll('[data-markdown-rail-slide]')].map(b => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })")
    const touch = (type, p) => page.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [p] : [] })
    await touch("touchStart", spots[1])
    await sleep(450)
    for (let i = 1; i <= 12; i++) {
      await touch("touchMove", { x: spots[1].x + (spots[0].x - 20 - spots[1].x) * i / 12, y: spots[1].y })
      await sleep(40)
    }
    await touch("touchEnd")
    await sleep(700)
    check((await order()).startsWith("De cierto | Nacer de"), `mantener pulsada y arrastrar la mueve (${await order()})`)
    await click("[data-markdown-ready=phone]")
    await page.waitFor("!document.querySelector('[data-markdown-editor]') && !location.hash", 5000)
    await sleep(400)
    await shot("tel-6-cerrado")
    check(!await box(".culto-sheet"), "«Listo» vuelve al culto, sin pasar por la hoja")
    await click("[data-culto-bar-edit]")
    await opened()
    await click("[data-markdown-add-menu]")
    await page.evaluate("[...document.querySelectorAll('[role=menuitem]')].find(i => /Nombre, notas/.test(i.innerText)).click()")
    await sleep(800)
    await shot("tel-7-detalles")
    check(!!await box(".culto-sheet") && !await box("[data-markdown-editor]"), "«Nombre, notas y sección» lleva al resto de sus ajustes")
  }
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
