// Inserting during the service, in a real Chrome: besides the quick field,
// a hymn, a reading, a screen or slides open in the same editor as the
// service's right panel (the passage picker, the version, how a reading is
// split, a screen's design…), with the screens it will give; a quick
// suggestion can be adjusted there first; and it goes where chosen.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:insert

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3270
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

const PROFILE = "/tmp/pwa-chrome-validation-insert"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome([
  // Desktop width: Bibles and Culto are only shown on large screens.
  "--window-size=1280,900",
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
function check(ok, msg) {
  ok ? pass(msg) : fail(msg)
}

const cmsg = page => page.evaluate(`document.querySelector('.cmsg')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`)
const clickText = (page, text, scope = "") => page.evaluate(`(() => { const b = [...document.querySelectorAll('${scope} button')].find(b => b.innerText.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(text)})); b?.click(); return !!b })()`)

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
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12 },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)
  const items = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items")
  const live = () => page.evaluate("document.querySelector('#v-live')?.innerText.replace(/\\s+/g, ' ') ?? ''")
  const type = text => page.send("Input.insertText", { text })
  const enter = () => key(page, "Enter", "Enter", 13)
  const openInsert = async () => {
    await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
    await key(page, "i", "KeyI")
    await page.waitFor("document.querySelector('[role=dialog] textarea')", 5000)
  }
  const insertNow = () => page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Insertar').click()")
  const pickWhere = label => page.evaluate(`[...document.querySelectorAll('[role=dialog] [role=radio], [role=dialog] label')].find(e => e.innerText.trim().startsWith(${JSON.stringify(label)}))?.click()`)

  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('#v-live')?.innerText.toUpperCase().includes('NOS ALEGRA')", 20000)

  // «Ver todas»: every slide in a dialog out of the order's panel; one tap projects it.
  {
    const slides = "document.querySelectorAll('[data-slides-grid] [data-slide]').length"
    const closed = "!document.querySelector('[role=dialog]') && !document.querySelector('[data-morph]')"
    const before = await live()
    await page.waitFor("Number.parseInt(document.querySelector('[data-slides-total]')?.textContent) > 2", 20000)
    const total = await page.evaluate("Number.parseInt(document.querySelector('[data-slides-total]').textContent)")
    await page.evaluate("document.querySelector('[data-all-slides]').click()")
    await page.waitFor(`${slides} > 0 && !document.querySelector('[data-morph]')`, 5000)
    const wide = await page.evaluate("document.querySelector('[role=dialog]').offsetWidth / innerWidth")
    check(await page.evaluate(slides) === total && wide > 0.9, `«Ver todas» muestra las ${total} diapositivas del culto en casi toda la pantalla`)
    await key(page, "ArrowRight", "ArrowRight", 39)
    check(await live() === before, "y con ellas abiertas, las flechas no pasan la pantalla")
    await page.evaluate("document.querySelector('[data-slides-grid] [data-slide=\"2\"]').click()")
    await page.waitFor(closed, 5000)
    check(/Diapositiva 2 de/.test(await live()), `al tocar una se proyecta y se cierra (${await live()})`)
    await page.evaluate("document.querySelector('[data-all-slides]').click()")
    await page.waitFor(`${slides} > 0 && !document.querySelector('[data-morph]')`, 5000)
    await key(page, "Escape", "Escape", 27)
    await page.waitFor(closed, 5000)
    check(/Diapositiva 2 de/.test(await live()), "y Escape la cierra sin cambiar lo que está al aire")
    await key(page, "Home", "Home", 36)
  }

  // «Maximizar»: only what is on air and what comes next, at any size, led by the keys and its buttons.
  {
    const open = "!!document.querySelector('[data-live-focus]') && !document.querySelector('[data-morph]')"
    const closed = "!document.querySelector('[role=dialog]') && !document.querySelector('[data-morph]')"
    const click = q => page.evaluate(`document.querySelector('${q}').click()`)
    const title = () => page.evaluate("document.querySelector('.live-focus__now h2').innerText.replace(/\\s+/g, ' ')")
    await click("[data-focus-open]")
    await page.waitFor(open, 5000)
    check(await page.evaluate("/^Cambia a: ./.test(document.querySelector('[data-focus-changes]')?.innerText ?? '')"), "«Maximizar» avisa de que lo siguiente es otro elemento")
    await key(page, "ArrowRight", "ArrowRight", 39)
    const byKey = await title()
    await click("[data-focus-next]")
    await sleep(300)
    const byButton = await title()
    check(/Diapositiva 1 de/.test(byKey) && /Diapositiva 2 de/.test(byButton), `se pasa con las flechas y con «Siguiente» (${byKey} | ${byButton})`)
    await click("[data-focus-prev]")
    await sleep(300)
    check(await title() === byKey, "«Anterior» vuelve, sin ocupar sitio con su imagen")
    await click("[data-focus-mode=black]")
    await sleep(300)
    check(await page.evaluate("document.querySelector('.live-focus__now').innerText.includes('Pantalla en negro')"), "y dice que la pantalla está en negro")
    await click("[data-focus-mode=content]")
    for (const [width, height, mobile] of [[1920, 1080, false], [1440, 900, false], [1280, 640, false], [1024, 768, false], [768, 1024, false], [390, 844, true], [360, 640, true], [844, 390, true]]) {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile })
      await sleep(400)
      // With the notice that another element comes (the first slide) and with the row of numbers (the last).
      for (const [name, code, vk] of [["Home", "Home", 36], ["End", "End", 35]]) {
        await key(page, name, code, vk)
        const fit = await page.evaluate(`(() => {
          const box = q => document.querySelector(q).getBoundingClientRect(), now = box('.live-focus__now .live-screen'), next = box('.live-focus__peek'), foot = box('.live-focus__foot'), head = box('.live-focus > header')
          const notice = document.querySelector('[data-focus-changes]')?.getBoundingClientRect() ?? next
          const buttons = [...document.querySelectorAll('.live-focus__foot button')].map(b => b.getBoundingClientRect())
          const apart = buttons.every((a, i) => buttons.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1))
          const inside = [now, next, notice, foot, head, ...buttons].every(r => r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1)
          const on = document.querySelector('.live-focus__steps [aria-current=true]'), row = on?.offsetParent && box('.live-focus__steps')
          const step = !row || (on.getBoundingClientRect().right <= row.right + 1 && on.getBoundingClientRect().left >= row.left - 1)
          return { now: Math.round(now.width), next: Math.round(next.width), inside, apart, step, clear: Math.max(now.bottom, next.bottom, notice.bottom) <= foot.top + 1, order: now.width > next.width && (next.left >= now.right || next.top >= now.bottom) }
        })()`)
        check(fit.inside && fit.apart && fit.step && fit.clear && fit.order, `a ${width}×${height} (${name}), la que está al aire, la siguiente y todos los botones caben sin taparse (${JSON.stringify(fit)})`)
      }
      await shot(page, `maximizado-${width}x${height}`)
    }
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await key(page, "Home", "Home", 36)
    await key(page, "ArrowRight", "ArrowRight", 39)
    await key(page, "Escape", "Escape", 27)
    await page.waitFor(closed, 5000)
    check(/Diapositiva 1 de/.test(await live()), `Escape vuelve a la consola, en la misma diapositiva (${await live()})`)
    await key(page, "z", "KeyZ")
    await page.waitFor(open, 5000)
    await key(page, "z", "KeyZ")
    await page.waitFor(closed, 5000)
    pass("Z la abre y la cierra")
    await key(page, "Home", "Home", 36)
  }

  // On a phone: no key hints, and the strip follows the screen on air.
  {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 1, mobile: true })
    await sleep(500)
    check(await page.evaluate("[...document.querySelectorAll('kbd')].every(k => !k.offsetParent)"), "en el teléfono no se muestran los atajos de teclado")
    const seen = []
    const step = async (name) => {
      await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', code: '${name}', bubbles: true }))`)
      await sleep(150)
      // The strip glides there: given a second and a half to arrive.
      seen.push(await page.evaluate(`(async () => {
        const inside = () => { const b = document.querySelector('[data-guia=vivo-pantallas]').getBoundingClientRect(), r = document.querySelector('[data-live-strip=on]').getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1 }
        for (let i = 0; i < 15 && !inside(); i++) await new Promise(r => setTimeout(r, 100))
        const box = document.querySelector('[data-guia=vivo-pantallas]').getBoundingClientRect()
        const on = document.querySelector('[data-live-strip=on]')
        const r = on.getBoundingClientRect()
        return on.innerText.trim() + (r.left >= box.left - 1 && r.right <= box.right + 1 ? '' : ' fuera')
      })()`))
    }
    for (let i = 0; i < 3; i++) await step("ArrowRight")
    for (let i = 0; i < 3; i++) await step("ArrowLeft")
    check(new Set(seen).size > 1 && seen.every(s => !s.includes("fuera")), `la fila de pantallas siempre deja ver la que está al aire (${seen.join(", ")})`)
    // Everything that leads the service, in sight at once in any window: what
    // is on air, what comes and the controls, with nothing over another.
    for (const [width, height] of [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1280, 640], [1440, 900], [1920, 1080]]) {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 || height < 500 })
      await sleep(500)
      const look = await page.evaluate(`(() => {
        const box = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r?.width ? r : null }
        const now = box('.live-wrap'), peek = box('.live-stage__peek'), stage = document.querySelector('.live-stage'), bar = box('.live-bar'), head = box('header:has([data-options-button])')
        const next = box('[data-guia=vivo-siguiente]'), back = box('[data-live-prev]'), modes = box('[data-guia=vivo-congregacion]'), order = box('.culto-panel[data-guia=vivo-orden]')
        const inside = r => r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1
        return {
          whole: [now, peek, next, back, modes].every(inside), scrolls: stage.scrollHeight - stage.clientHeight > 1 || document.documentElement.scrollHeight > innerHeight,
          clear: now.top >= head.bottom && Math.max(now.bottom, peek.bottom) <= bar.top, apart: peek.left >= now.right || peek.top >= now.bottom,
          primary: next.width > back.width && next.width * next.height > back.width * back.height * 1.5 && next.left >= back.right,
          order: order ? order.right <= now.left && order.bottom <= bar.top : innerWidth < 768 && !!box('header [data-order-open]'),
          larger: now.width > peek.width, wide: Math.round(now.width),
        }
      })()`)
      check(look.whole && !look.scrolls && look.clear && look.apart, `a ${width}×${height}, lo que está al aire, lo siguiente y los controles se ven enteros sin desplazar (${JSON.stringify(look)})`)
      check(look.primary && look.order && look.larger, `y «Siguiente» es el botón más grande, con el orden ${width < 768 ? "en su botón" : "a la izquierda"}`)
      const cut = await page.evaluate("[...document.querySelectorAll('header button, header a, .live-bar button, .live-stage__head button')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.innerText || e.ariaLabel)")
      check(!cut.length, `y ningún botón se corta (${cut})`)
    }
    const press = name => page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', code: '${name}', bubbles: true }))`)
    await press("End")
    await page.waitFor("document.querySelector('[data-next-end]')?.innerText.includes('Fin del culto') && document.querySelector('[data-guia=vivo-siguiente]').disabled", 5000)
    pass("al final, «Siguiente» dice «Fin del culto» y se apaga")
    await press("Home")
    await page.waitFor("document.querySelector('[data-next-changes]')?.innerText.includes('Cambia a:') && document.querySelector('[data-live-prev]').disabled", 5000)
    check(await page.evaluate("/^Siguiente: ./.test(document.querySelector('[data-guia=vivo-siguiente]').ariaLabel)"), "antes de pasar a otro elemento avisa a cuál")
    await page.send("Emulation.clearDeviceMetricsOverride")
    await sleep(500)
  }

  // A reading with the editor's passage picker, at the end.
  await openInsert()
  check(await page.evaluate("!!document.querySelector('[data-insert-kind=reading]')"), "«Insertar» ofrece himno, lectura, diapositiva y presentación")
  await page.evaluate("document.querySelector('[data-insert-kind=reading]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor]')", 5000)
  check(await page.evaluate("document.querySelector('[role=dialog]').innerText.includes('Cómo repartir') && document.querySelector('[role=dialog]').innerText.includes('Versión')"), "la lectura se prepara con las herramientas del editor: cita, versión y cómo repartir")
  await sleep(300)
  await type("sal 23:1-3")
  await sleep(600)
  await enter()
  await sleep(400)
  await enter()
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length > 0", 20000)
  check(await page.evaluate("document.querySelector('[data-insert-preview]').innerText.toUpperCase().includes('SALMOS 23')"), "se ve cómo quedará antes de insertarla")
  await shot(page, "insertar-lectura")
  await pickWhere("Al final")
  await insertNow()
  await page.waitFor("JSON.parse(localStorage.getItem('cultos'))[0].items.length === 3", 5000)
  const reading = (await items()).at(-1)
  check(reading.kind === "reading" && /Salmos 23:1-3/.test(reading.reference) && reading.inserted === true, `queda al final del culto: ${reading.kind} «${reading.reference}»`)
  check((await live()).toUpperCase().includes("NOS ALEGRA"), "«Al final»: la pantalla al aire no cambia")

  // A quick suggestion, adjusted first: hymn 12 becomes 15, shown now.
  await openInsert()
  await type("12")
  await page.waitFor("[...document.querySelectorAll('[role=option]')].some(o => o.innerText.includes('Himno'))", 10000)
  await page.evaluate("document.querySelector('[data-insert-adjust]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor] input')", 5000)
  check(await page.evaluate("document.querySelector('[role=dialog]').innerText.includes('Himnario')"), "«Ajustar» abre la sugerencia en el editor (número e himnario)")
  await sleep(300)
  await type("15")
  await enter()
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length > 0", 10000)
  await sleep(300)
  await insertNow()
  await page.waitFor("document.querySelector('#v-live')?.innerText.includes('15')", 10000)
  const rows = await page.evaluate(`[...document.querySelectorAll('[data-order-item]')].filter(e => e.offsetParent).map((e) => {
    const title = e.querySelector('[data-order-title]'), count = e.querySelector('[data-order-count]'), badge = e.querySelector('[data-order-added]')
    return { text: title.textContent, count: count.textContent.trim(), line: title.offsetHeight <= 21, picture: !!e.querySelector('.order-thumb .culto-screen > *'), added: !!badge }
  })`)
  check(rows.length > 0 && rows.every(r => r.line && r.picture && /^(.+ · \d+ diapositivas?|No disponible)$/.test(r.count)), `en el orden, cada elemento con su miniatura, su título en una línea, qué es y cuántas diapositivas (${JSON.stringify(rows)})`)
  check(rows.every(r => r.text !== r.text.toUpperCase()), "y ningún título va en mayúsculas")
  check(rows.some(r => r.added), "y lo insertado dice «Agregado»")
  const hymn = (await items()).find(i => i.kind === "hymn" && i.inserted)
  check(hymn?.songId === 15, `insertado ahora, con el número cambiado: himno ${hymn?.songId}`)

  // A ready-made screen from the menu, after this element.
  await openInsert()
  await page.evaluate("document.querySelector('[data-insert-kind=screen]').click()")
  await page.waitFor("[...document.querySelectorAll('[data-add-tile]')].some(m => m.innerText.includes('Oración'))", 5000)
  await page.evaluate("[...document.querySelectorAll('[data-add-tile]')].find(m => m.innerText.includes('Oración')).click()")
  await page.waitFor("document.querySelector('[data-insert-editor]') && document.querySelector('[role=dialog]').innerText.includes('Diseño')", 5000)
  pass("una diapositiva preparada se abre con su diseño, textos y fondo")
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length > 0", 10000)
  await pickWhere("Después de este elemento")
  await insertNow()
  await page.waitFor("JSON.parse(localStorage.getItem('cultos'))[0].items.length === 5", 5000)
  const list = await items()
  const at = list.findIndex(i => i.kind === "hymn" && i.inserted)
  check(list[at + 1]?.kind === "screen" && list[at + 1]?.moment === "prayer", "«Después de este elemento»: la oración va justo después")

  // A hymn found by a phrase of its lyric, or a word of its title.
  await openInsert()
  await page.evaluate("document.querySelector('[data-insert-kind=hymn]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor] [data-hymn-search-input] input, [data-insert-editor] input[data-hymn-search-input]')", 5000)
  check(!(await page.evaluate("!!document.querySelector('[data-insert-editor] input[type=number], [data-insert-editor] [role=spinbutton]')")), "el himno se busca con un campo de texto, no con un número")
  await sleep(300)
  await type("abre al sol")
  await page.waitFor("document.querySelector('[data-hymn-hit]')", 10000)
  const byLyric = await page.evaluate("document.querySelector('[data-hymn-hit]').innerText.replace(/\\s+/g, ' ')")
  check(/^\d+ /.test(byLyric) && /Estrofa \d+ · .*abre al sol/i.test(byLyric), `por una frase de la letra, con su estrofa: «${byLyric}»`)
  await page.evaluate("(() => { const i = document.querySelector('[data-hymn-search-input] input') ?? document.querySelector('input[data-hymn-search-input]'); i.select() })()")
  await type("jubilosos")
  await page.waitFor("document.querySelector('[data-hymn-hit]')?.innerText.includes('JUBILOSOS')", 10000)
  pass("por una palabra del título")
  await shot(page, "insertar-himno-buscar")
  await enter()
  await page.waitFor("document.querySelector('[data-hymn-chosen]')?.innerText.includes('JUBILOSOS') && document.querySelectorAll('[data-insert-preview] li').length > 0", 10000)
  pass("Enter lo elige y se ven sus pantallas")
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Volver').click()")
  await page.waitFor("!document.querySelector('[data-insert-editor]')", 5000)
  await page.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")

  // Taking an element off while it is projected, from «Ver todas»: the projector goes on, and «Deshacer» brings it back.
  {
    await page.evaluate("document.querySelector('[role=dialog]') && document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
    const total = () => page.evaluate("Number.parseInt(document.querySelector('[data-slides-total]').textContent)")
    const slide = () => page.evaluate("document.querySelector('[data-live-present]').innerText")
    await page.evaluate("(() => { const e = document.querySelector('[data-order-item=b]'); (e.matches('button') ? e : e.querySelector('button')).click() })()")
    await sleep(500)
    const all = await total()
    const first = await live()
    // One slide only: the one leaving has gone.
    await page.waitFor("document.querySelectorAll('[data-live-present] .culto-screen').length === 1", 5000)
    const shown = await slide()
    // In the order: the trash with the mouse over the row; it takes it off at once, with «Deshacer».
    const trash = "document.querySelector('.order-fix-row:has([data-order-item=b]) [data-order-trash]')"
    const at = q => page.evaluate(`(() => { const r = ${q}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
    const click = async (q) => {
      const p = await at(q)
      for (const [t, more] of [["mouseMoved", {}], ["mousePressed", { button: "left", clickCount: 1 }], ["mouseReleased", { button: "left", clickCount: 1 }]])
        await page.send("Input.dispatchMouseEvent", { type: t, ...p, ...more })
      await sleep(400)
    }
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 900, y: 750 })
    await sleep(300)
    const away = await page.evaluate(`getComputedStyle(${trash}).opacity`)
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...await at("document.querySelector('[data-order-item=b]')") })
    await sleep(300)
    const over = await page.evaluate(`(() => { const t = ${trash}.getBoundingClientRect(), r = ${trash}.closest('.order-fix-row').getBoundingClientRect(); return getComputedStyle(${trash}).opacity + (r.right - t.right < 12 ? ' derecha' : '') })()`)
    check(away === "0" && over === "1 derecha", `en el orden, la papelera sale a la derecha al pasar el ratón (${away} → ${over})`)
    await shot(page, "quitar-orden")
    await click(trash)
    check(!(await items()).some(i => i.id === "b") && await slide() !== shown, "al tocarla se quita sin preguntar, y el proyector pasa a lo que sigue")
    await page.evaluate("[...document.querySelectorAll('[data-undo-toast] button')].find(b => b.innerText.trim() === 'Deshacer').click()")
    await sleep(700)
    check(await total() === all && await slide() === shown, "y «Deshacer» lo devuelve al aire")
    await key(page, "ArrowRight", "ArrowRight", 39)
    await sleep(500)
    const goesOn = await slide() !== shown
    await key(page, "ArrowLeft", "ArrowLeft", 37)
    await sleep(500)
    check(goesOn && await slide() === shown, "después, las flechas vuelven a pasar la pantalla")
    await page.evaluate("document.querySelector('[data-all-slides]').click()")
    await page.waitFor("document.querySelector('[data-item-remove=b]') && !document.querySelector('[data-morph]')", 5000)
    await shot(page, "quitar-todas")
    check(await page.evaluate("[...document.querySelectorAll('[data-slides-grid] li')].every(l => l.querySelectorAll('button').length === 1)"), "en «Ver todas» cada diapositiva solo se proyecta: no lleva papelera")
    const across = await page.evaluate("(async () => { const w = []; for (const s of ['s', 'l', 'm']) { document.querySelector(`[data-slides-size=${s}]`).click(); await new Promise(r => setTimeout(r, 150)); w.push(Math.round(document.querySelector('[data-slides-grid] li').offsetWidth)) } return w })()")
    check(across[0] < across[2] && across[2] < across[1], `y se ven pequeñas, medianas o grandes (${across})`)
    // The search, live: found by its text, without changing what is on air.
    await page.evaluate("document.querySelector('[data-search-input]').focus()")
    await page.send("Input.insertText", { text: "jehova pastor" })
    await sleep(500)
    const found = await page.evaluate("[...document.querySelectorAll('[data-slides-grid] [data-slide]')].map(b => b.innerText.replace(/\\s+/g, ' ')).join('|')")
    await shot(page, "buscar-vivo")
    check(/pastor/i.test(found) && !found.includes("|") && await slide() === shown, "en el vivo se busca igual, sin cambiar la pantalla")
    await key(page, "Escape", "Escape", 27)
    await sleep(300)
    check(await page.evaluate("document.querySelector('[data-search-input]')?.value === ''"), "Escape limpia sin cerrar")
    await page.evaluate("document.querySelector('[data-item-remove=b]').click()")
    await sleep(500)
    const less = await total()
    check(!(await items()).some(i => i.id === "b") && await slide() !== shown, "un elemento al aire se quita desde ahí, y el proyector pasa a lo que sigue")
    const place = await page.evaluate("(() => { const b = [...document.querySelectorAll('[data-undo-toast] button')].find(b => b.innerText.trim() === 'Deshacer'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()")
    for (const type2 of ["mousePressed", "mouseReleased"])
      await page.send("Input.dispatchMouseEvent", { type: type2, ...place, button: "left", clickCount: 1 })
    await sleep(500)
    check(less < all && await total() === all && await page.evaluate("!!document.querySelector('[data-slides-grid]')"), "«Deshacer» lo devuelve sin cerrarlas")
    check(await live() === first && await slide() === shown, "y vuelve al aire")
    await key(page, "Escape", "Escape", 27)
    await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  }

  // No trash over the slides on air and next, at any size.
  for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 1000 })
    await sleep(500)
    check(await page.evaluate("!!document.querySelector('[data-air-edit]') && ![...document.querySelectorAll('.live-stage__head button')].some(b => /quitar/i.test(b.ariaLabel + b.title + b.innerText) && !/resaltad|mensaje/i.test(b.ariaLabel + b.title))"), `a ${width}×${height}, «Al aire» y «Siguiente» no llevan papelera`)
    await shot(page, `sin-papelera-${width}`)
  }
  // On a phone, what each kind opens stays inside the screen.
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true })
    await sleep(500)
    await openInsert()
    for (const kind of ["screen", "slides", "message"]) {
      await page.evaluate(`document.querySelector('[data-insert-kind=${kind}]').click()`)
      await page.waitFor("document.querySelector('.add-grid-panel [data-add-tile]')", 5000)
      await sleep(400)
      const box = await page.evaluate("(() => { const r = document.querySelector('.add-grid-panel').getBoundingClientRect(); return [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].map(Math.round) })()")
      check(box.every(n => n >= 0), `a ${width}×${height}, lo que abre «${kind}» cabe en la pantalla (márgenes ${box.join(", ")})`)
      await page.evaluate(`document.querySelector('[data-insert-kind=${kind}]').click()`)
      await page.waitFor("!document.querySelector('.add-grid-panel')", 5000)
    }
    await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  }
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(500)

  // Back to the quick way.
  await openInsert()
  await page.evaluate("document.querySelector('[data-insert-kind=hymn]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor]')", 5000)
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Volver').click()")
  await page.waitFor("!document.querySelector('[data-insert-editor]') && document.querySelector('[role=dialog] textarea')", 5000)
  pass("«Volver» regresa a escribir rápido")

  // A presentation from scratch: nothing of an example that could be shown by
  // mistake, and only what is written goes in.
  const before = (await items()).length
  await page.evaluate("document.querySelector('[data-insert-kind=slides]').click()")
  await page.waitFor("[...document.querySelectorAll('[data-add-tile]')].some(m => m.innerText.includes('En blanco'))", 5000)
  await page.evaluate("[...document.querySelectorAll('[data-add-tile]')].find(m => m.innerText.includes('En blanco')).click()")
  await page.waitFor("document.querySelector('[data-insert-editor] [data-markdown-open]')", 10000)
  await sleep(500)
  check(await page.evaluate("document.querySelector('[data-markdown-summary]').innerText.includes('Sin diapositivas todavía') && !document.querySelector('[data-cta]:not([disabled])')"), "«Presentación › En blanco» empieza vacía y así no se puede insertar")
  await shot(page, "insertar-presentacion-blanco")
  await page.evaluate("document.querySelector('[data-markdown-open]').click()")
  const WRITING = "document.querySelector('textarea[data-markdown-text], [data-markdown-text] textarea')"
  await page.waitFor(WRITING, 10000)
  check(await page.evaluate(`${WRITING}.value.trim() === ''`), "su editor también abre sin texto de ejemplo")
  await page.evaluate(`${WRITING}.focus()`)
  await type("# La gracia\n\n---\n\n# La fe")
  await sleep(500)
  await page.evaluate("document.querySelector('[data-markdown-editor]').closest('[role=dialog]').querySelector('button[aria-label=Cerrar], button[aria-label=Close]').click()")
  await page.waitFor("!document.querySelector('[data-markdown-editor]')", 10000)
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length === 2", 10000)
  await pickWhere("Al final")
  await insertNow()
  await page.waitFor(`JSON.parse(localStorage.getItem('cultos'))[0].items.length === ${before + 1}`, 5000)
  const written = (await items()).at(-1)
  check(written.kind === "markdown" && /La gracia[\s\S]*La fe/.test(JSON.stringify(written)), "y entra al final con lo que se escribió, en dos diapositivas")
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
