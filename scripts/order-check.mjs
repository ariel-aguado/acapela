// The order of a service, on a computer and with a finger: the «+» under
// every row, choosing a section and then its first element, and dragging by
// the handle or by holding the row, without the browser's own menu.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>). SHOTS=<dir> also
// saves screenshots. Run: pnpm pwa:check:order

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3340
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

const PROFILE = "/tmp/pwa-chrome-validation-order"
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
  const size = (width, height, mobile) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile })
  await size(1440, 900, false)
  const screen = (id, title, sectionId) => ({ id, kind: "screen", layout: "title", eyebrow: "", title, body: "", reference: "", sectionId })
  const hymn = (id, songId, sectionId) => ({ id, kind: "hymn", songbookId: sb.id, songId, sectionId })
  const culto = {
    id: "check",
    title: "Culto de prueba",
    date: today(),
    updatedAt: Date.now(),
    sections: [{ id: "him", title: "Himnos" }, { id: "ser", title: "Sermón", moment: "sermon" }],
    items: [screen("a", "Bienvenida"), hymn("h1", 12, "him"), hymn("h2", 20, "him"), hymn("h3", 30, "him"), screen("b", "Oración"), screen("s1", "Tema", "ser"), screen("s2", "Cierre", "ser")],
  }
  const seed = () => page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)
  const order = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items.map(i => i.id + (['him', 'ser'].includes(i.sectionId) ? '/' + i.sectionId : '')).join(' ')")
  const open = async () => {
    await seed()
    await page.goto(`${ORIGIN}/culto`)
    await page.waitFor("document.querySelectorAll('.c-order [data-item-id]').length === 7 && !document.querySelector('[aria-label=Preparando]')", 30000)
    await sleep(1200)
  }
  const chosen = () => page.evaluate("[...document.querySelectorAll('.c-order [aria-current=true]')].map(e => e.closest('[data-item-id]')?.dataset.itemId ?? e.innerText.trim()).join()")
  const box = q => page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } })()`)
  const row = id => `.c-order [data-item-id="${id}"] .order-row`
  const mouse = (type, x, y, more = {}) => page.send("Input.dispatchMouseEvent", { type, x, y, ...more })
  const click = async (x, y) => {
    await mouse("mouseMoved", x, y)
    await mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 })
    await mouse("mouseReleased", x, y, { button: "left", clickCount: 1 })
    await sleep(300)
  }
  const section = "[...document.querySelectorAll('.c-order .section-box > .order-row > button')].find(b => b.innerText.trim() === 'Himnos')"

  // ------------------------------------------------------------ a computer
  await open()
  if (process.env.DEBUG)
    console.log(await page.evaluate("['(hover: hover)', '(pointer: fine)', '(any-pointer: coarse)'].map(q => q + matchMedia(q).matches).join(' ')"))
  const without = []
  for (const id of ["a", "h1", "h2", "h3", "b", "s1", "s2"]) {
    const r = await box(row(id))
    await mouse("mouseMoved", r.cx, r.cy)
    await sleep(250)
    const seen = await page.evaluate(`(() => { const lines = [...document.querySelectorAll('.c-order .insert-line')].filter(l => getComputedStyle(l).opacity > 0.9); const b = lines[0]?.querySelector('button').getBoundingClientRect(); return { n: lines.length, mine: lines[0]?.parentElement.dataset.itemId, top: !!b && !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('.insert-line') } })()`)
    if (seen.n !== 1 || seen.mine !== id || !seen.top)
      without.push(`${id} ${JSON.stringify(seen)}`)
  }
  check(!without.length, `al pasar por cada elemento sale su «+», también en el último de cada sección ${without.join(", ")}`)
  const last = await box(row("h3"))
  await mouse("mouseMoved", last.cx, last.cy)
  await sleep(250)
  await shot(page, "orden-ultimo")
  const plus = await box(".c-order [data-item-id=h3] > .insert-line button")
  await click(plus.cx, plus.cy)
  await page.waitFor("[...document.querySelectorAll('[role=dialog], [role=menu]')].some(d => d.dataset.state === 'open')", 5000)
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button, [role=menu] [role=menuitem], [role=menuitem]')].find(b => /^Bienvenida/.test(b.innerText.trim()))?.click()")
  await page.waitFor("JSON.parse(localStorage.getItem('cultos'))[0].items.length === 8", 5000)
  check(/h3\/him \S+\/him b /.test(await order()), `y añade ahí, dentro de la sección (${await order()})`)

  await open()
  const gap = await page.evaluate("(() => { const r = document.querySelector('.c-order [data-item-id=h3]').closest('.order-li--section').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom - 3 } })()")
  await mouse("mouseMoved", gap.x, gap.y)
  await sleep(250)
  check(await page.evaluate("getComputedStyle(document.querySelector('.c-order [data-item-id=h3]').closest('.order-li--section').querySelector(':scope > .insert-line')).opacity === '1' && getComputedStyle(document.querySelector('.c-order [data-item-id=h3] > .insert-line')).opacity === '0'"), "bajo la sección hay otro, para añadir fuera de ella")

  for (const how of ["toque", "flecha"]) {
    await page.evaluate(`${section}.click()`)
    await sleep(300)
    const before = await chosen()
    if (how === "toque") {
      const r = await box(`${row("h1")} [data-order-choose]`)
      await click(r.cx, r.cy)
    }
    else {
      await page.evaluate("document.activeElement?.blur()")
      await key(page, "ArrowDown", "ArrowDown", 40)
    }
    check(before === "Himnos" && await chosen() === "h1", `de la sección a su primer himno, con ${how} (${before} → ${await chosen()})`)
  }

  // The trash at the end of each row: at once, with «Deshacer».
  await open()
  for (const id of ["h2", "a"]) {
    // One not chosen, and the chosen one.
    if (id === "a")
      await click((await box(`${row("a")} [data-row-title]`)).cx, (await box(row("a"))).cy)
    await mouse("mouseMoved", 900, 500)
    await sleep(250)
    const trash = `${row(id)} > [data-order-trash]`
    const hidden = await page.evaluate(`getComputedStyle(document.querySelector('${trash}')).opacity`)
    const r = await box(row(id))
    await mouse("mouseMoved", r.x + 60, r.cy)
    await sleep(250)
    const t = await box(trash)
    const seen = await page.evaluate(`getComputedStyle(document.querySelector('${trash}')).opacity`)
    await shot(page, `orden-papelera-${id}`)
    const was = await order()
    await click(t.cx, t.cy)
    await sleep(300)
    const now = await order()
    await page.evaluate("[...document.querySelectorAll('[data-undo-toast] button')].find(b => b.innerText.trim() === 'Deshacer').click()")
    await sleep(500)
    check(hidden === "0" && seen === "1" && !now.split(" ").some(i => i.split("/")[0] === id) && await order() === was, `al pasar el ratón sale la papelera de «${id}», lo quita sin preguntar, y «Deshacer» lo devuelve`)
  }

  // No arrows in the rows: Alt and the arrows move the chosen one.
  await click((await box(`${row("h1")} [data-row-title]`)).cx, (await box(row("h1"))).cy)
  await sleep(300)
  const arrows = await page.evaluate("[...document.querySelectorAll('.c-order button')].filter(b => /^(Subir|Bajar)/.test(b.ariaLabel ?? '')).length")
  const placed = await order()
  const alt = async (key, code) => {
    for (const type of ["rawKeyDown", "keyUp"])
      await page.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, modifiers: 1 })
    await sleep(500)
  }
  await alt("ArrowDown", 40)
  const lower = await order()
  await alt("ArrowUp", 38)
  check(arrows === 0 && lower !== placed && await order() === placed, `las filas no llevan flechas, y Alt+↓ y Alt+↑ mueven el elegido (${lower})`)

  // The panels fade out on the side with more to see: the order and the settings, here and live.
  const fade = q => page.evaluate(`(async () => {
    const e = document.querySelector('${q}')
    const has = () => { const c = getComputedStyle(e); return [e.classList.contains('scroll-fade-y') && c.maskImage !== 'none', c.getPropertyValue('--fade-top').trim() !== '0px', c.getPropertyValue('--fade-bottom').trim() !== '0px'].map(Number).join('') }
    const wait = () => new Promise(r => setTimeout(r, 200))
    const more = e.scrollHeight > e.clientHeight + 20
    e.scrollTop = 0; await wait(); const top = has()
    e.scrollTop = e.scrollHeight; await wait(); const end = has()
    e.scrollTop = 0; await wait()
    return [more, top, end].join(' ')
  })()`)
  await size(1280, 480, false)
  await sleep(500)
  await shot(page, "desvanecer-editor")
  const panels = [await fade(".c-order > div"), await fade("[data-settings-scroll]")]
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelectorAll('[data-order-item]').length > 3", 20000)
  await sleep(500)
  await shot(page, "desvanecer-vivo")
  panels.push(await fade("[data-guia=vivo-orden] > div"))
  await page.evaluate("sessionStorage.removeItem('cultoLiveStartedAt')")
  await size(1440, 900, false)
  check(panels.every(p => p === "true 101 110"), `el orden y los ajustes se desvanecen por donde hay más, en la edición y en el vivo (${panels.join(" · ")})`)

  // «Ver todas»: the same as live, with its sizes and «Quitar».
  await open()
  const all = await order()
  // It grows out of the order's panel: the name goes from one to the other.
  await page.evaluate("(() => { window.grew = null; const start = document.startViewTransition.bind(document); document.startViewTransition = (cb) => { const from = document.querySelector('[data-morph]')?.dataset.guia; const t = start(cb); t.ready.then(() => { window.grew = [from, document.querySelector('[data-morph]')?.getAttribute('role'), document.getAnimations().some(a => a.effect.pseudoElement === '::view-transition-group(culto-slides)')].join() }, e => { window.grew = String(e) }); return t } })()")
  await page.evaluate("document.querySelector('[data-all-slides]').click()")
  await page.waitFor("document.querySelector('[data-item-remove=h2]') && !document.querySelector('[data-morph]')", 5000)
  const grew = await page.evaluate("window.grew")
  check(grew === "culto-orden,dialog,true", `«Ver todas» del editor sale de su panel, como en el vivo (${grew})`)
  await sleep(400)
  await shot(page, "todas-editor")
  const under = await page.evaluate("Math.round(document.querySelector('.slides-find').getBoundingClientRect().top - document.querySelector('[data-slides-grid] [role=radiogroup]').getBoundingClientRect().bottom)")
  check(under >= 0 && !await page.evaluate("!!document.querySelector('[role=dialog]:has([data-slides-grid]) [data-dialog-about]')"), `el tamaño va encima del buscador, sin texto de ayuda (${under})`)
  // Its search: the text of every slide, without accents, and the elements' names.
  const find = {
    type: async (text) => {
      await page.evaluate("(() => { const i = document.querySelector('[data-search-input]'); i.focus(); i.select() })()")
      await page.send("Input.insertText", { text })
      await sleep(450)
    },
    state: () => page.evaluate("({ slides: document.querySelectorAll('[data-slides-grid] [data-slide]').length, rows: document.querySelectorAll('[data-slides-grid] [data-grid-item]').length, count: document.querySelector('[data-search-count]').innerText.trim(), near: [...document.querySelectorAll('[data-slides-near]')].map(b => b.innerText.trim()), text: document.querySelector('[data-search-input]').value, focus: document.activeElement.dataset.slide ?? document.activeElement.tagName })"),
  }
  const press = async (key, code, text) => {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code, text })
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code })
    await sleep(400)
  }
  await press("/", 55, "/")
  const whole = await find.state()
  check(whole.focus === "INPUT" && whole.text === "", "«/» lleva al buscador de «Ver todas»")
  await find.type("SEÑOR bendito")
  const some = await find.state()
  await shot(page, "buscar-editor")
  check(some.slides > 0 && some.slides < 10 && some.rows === 1, `busca en el texto de cada diapositiva, sin acentos ni orden (${some.count})`)
  const marked = () => page.evaluate("(() => { const h = CSS.highlights.get('culto-found'); return h ? [...h].map(r => ({ word: r.startContainer.data.slice(r.startOffset, r.endOffset).toLowerCase(), slide: r.startContainer.parentElement.closest('[data-slide]')?.dataset.slide ?? null })) : [] })()")
  const pen = await marked()
  const penned = new Set(pen.map(m => m.word))
  check([...penned].sort().join() === "bendito,señor" && new Set(pen.map(m => m.slide).filter(Boolean)).size === some.slides, `lo encontrado se resalta en cada diapositiva, con sus tildes (${[...penned]}, ${pen.length} veces)`)
  await find.type("bend")
  check((await marked()).every(m => m.word === "bend"), "y mientras se escribe, solo lo que ya coincide")
  await find.type("SEÑOR bendito")
  await press("Enter", 13, "\r")
  check((await find.state()).focus !== "INPUT" && await page.evaluate("!!document.querySelector('[data-slides-grid]')"), "↵ va a la primera, sin elegirla")
  await find.type("himno 12")
  check((await find.state()).slides === 10, "el nombre de un elemento trae todas las suyas")
  await find.type("benditto")
  const none = await find.state()
  await shot(page, "buscar-nada")
  check(none.slides === 0 && none.near.includes("bendito"), `sin resultados, propone lo parecido (${none.near})`)
  await page.evaluate("document.querySelector('[data-slides-near]').click()")
  await sleep(300)
  check((await find.state()).slides > 0, "y al tocarlo, lo busca")
  await page.evaluate("document.querySelector('[data-search-input]').focus()")
  await press("Escape", 27)
  const cleared = await find.state()
  check((await marked()).length === 0, "al limpiar, no queda nada resaltado")
  check(cleared.text === "" && cleared.slides === whole.slides, "Escape limpia la búsqueda sin cerrar")
  const sizes = await page.evaluate("(async () => { const w = []; for (const s of ['s', 'l', 'm']) { document.querySelector(`[data-slides-size=${s}]`).click(); await new Promise(r => setTimeout(r, 150)); w.push(Math.round(document.querySelector('[data-slides-grid] li').offsetWidth)) } return w })()")
  check(sizes[0] < sizes[2] && sizes[2] < sizes[1], `«Ver todas» del editor cambia el tamaño (${sizes})`)
  const tint = "getComputedStyle(document.querySelector('[data-slides-grid] [data-grid-item=h1]')).backgroundColor"
  await mouse("mouseMoved", 5, 5)
  await sleep(300)
  const idle = await page.evaluate(tint)
  const removes = "[...document.querySelectorAll('[data-slides-grid] [data-item-remove]')].filter(b => getComputedStyle(b).opacity !== '0').map(b => b.dataset.itemRemove).join()"
  // With a slide focused, as when it opens, there is none yet; Tab reaches it.
  await page.evaluate("document.querySelector('[data-grid-item=h2] [data-slide]').focus()")
  await sleep(300)
  const hidden = await page.evaluate(removes)
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 })
  await page.evaluate("document.querySelector('[data-item-remove=h2]').focus()")
  await sleep(300)
  const byKeys = await page.evaluate(removes)
  check(byKeys === "h2", `con el teclado sobre «Quitar», se ve (${byKeys})`)
  await page.evaluate("(() => { document.activeElement.blur(); document.querySelector('[data-slides-grid]').parentElement.scrollTop = 0 })()")
  await sleep(300)
  const h = await box("[data-grid-item=h1] h3")
  await mouse("mouseMoved", h.cx, h.cy)
  await sleep(300)
  const onRow = await page.evaluate(tint)
  const shownRemove = await page.evaluate(removes)
  check(hidden === "" && shownRemove === "h1", `«Quitar» solo sale en la fila que tiene el ratón (antes «${hidden}», después «${shownRemove}»)`)
  const q = await box("[data-item-remove=h1]")
  await mouse("mouseMoved", q.cx, q.cy)
  await sleep(300)
  const onRemove = await page.evaluate(tint)
  await shot(page, "todas-fila")
  check(new Set([idle, onRow, onRemove]).size === 3, `la fila entera se resalta con el ratón, y de otro color desde su «Quitar» (${idle} → ${onRow} → ${onRemove})`)
  await page.evaluate("document.querySelector('[data-item-remove=h2]').click()")
  await sleep(500)
  const lessOne = await order()
  const undo = await page.evaluate("(() => { const r = [...document.querySelectorAll('[data-undo-toast] button')].find(b => b.innerText.trim() === 'Deshacer').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()")
  await click(undo.x, undo.y)
  await sleep(500)
  check(!lessOne.includes("h2/") && await order() === all && await page.evaluate("!!document.querySelector('[data-slides-grid]')"), "quita un elemento desde ahí, y «Deshacer» lo devuelve sin cerrarlas")
  await size(390, 844, true)
  await sleep(500)
  // A phone, for real: touch, and so no hover.
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
  await sleep(300)
  const onTouch = await page.evaluate(`[matchMedia('(hover: none)').matches, ${removes}, document.querySelectorAll('[data-slides-grid] [data-item-remove]').length]`)
  check(onTouch[0] && onTouch[1].split(",").length === onTouch[2], `sin ratón, «Quitar» está siempre a la vista (${onTouch})`)
  const wide = await page.evaluate("[...document.querySelectorAll('[data-slides-grid] button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth })")
  await shot(page, "todas-390")
  await find.type("puertas")
  await page.evaluate("document.querySelector('[data-slides-grid]').parentElement.scrollTop = 0")
  await shot(page, "buscar-390")
  await find.type("")
  await page.evaluate("(() => { document.querySelector('[data-search-clear]')?.click(); document.querySelector('[data-slides-grid]').parentElement.scrollTop = 500 })()")
  await sleep(300)
  const stays = await page.evaluate("(() => { const f = document.querySelector('.search-field').getBoundingClientRect(), g = document.querySelector('[data-slides-grid]').parentElement.getBoundingClientRect(); return f.top >= g.top - 1 && f.top < g.top + 40 })()")
  await shot(page, "buscar-390-baja")
  check(stays, "y el buscador sigue a la vista al bajar")
  check(wide, "y cabe en el teléfono")

  // ------------------------------------------------------------ a finger
  await size(390, 844, true)
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
  const touch = (type, x, y) => page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
  const swipe = async (from, to, hold, step = 25) => {
    await touch("touchStart", from.x, from.y)
    await sleep(hold)
    for (let i = 1; i <= 16; i++) {
      await touch("touchMove", from.x + (to.x - from.x) * i / 16, from.y + (to.y - from.y) * i / 16)
      await sleep(step)
    }
    await sleep(200)
    await touch("touchEnd")
    await sleep(700)
  }
  const place = async (q) => {
    await page.evaluate(`document.querySelector(${JSON.stringify(q)}).scrollIntoView({ block: 'center', behavior: 'instant' })`)
    await sleep(250)
  }
  for (const hover of ["none", "hover"]) {
    // Some phones say they have hover.
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: hover }] })
    await open()
    const grips = await page.evaluate("[...document.querySelectorAll('.c-order .order-row__grip')].map(g => ({ o: getComputedStyle(g).opacity, w: g.offsetWidth, h: g.offsetHeight }))")
    check(grips.length >= 9 && grips.every(g => g.o === "1" && g.w >= 40 && g.h >= 24), `en el teléfono (hover: ${hover}), las ${grips.length} asas se ven y caben en un dedo (${grips[1].w}×${grips[1].h})`)
  }
  await shot(page, "orden-telefono")

  await place(row("h2"))
  let from = await box(`${row("h3")} .order-row__grip`), to = await box(row("h1"))
  await swipe({ x: from.cx, y: from.cy }, { x: from.cx, y: to.y + 6 }, 30)
  check((await order()).startsWith("a h3/him h1/him h2/him b"), `por el asa se arrastra en seguida (${await order()})`)

  await open()
  await place(row("h2"))
  from = await box(`${row("h3")} [data-row-title]`)
  to = await box(row("h1"))
  await touch("touchStart", from.x + 20, from.cy)
  await sleep(420)
  check(await page.evaluate("document.querySelector('.drag-chosen')?.dataset.itemId === 'h3'"), "al mantener el dedo en la fila, queda agarrada")
  for (let i = 1; i <= 16; i++) {
    await touch("touchMove", from.x + 20, from.cy + (to.y + 6 - from.cy) * i / 16)
    await sleep(25)
  }
  await sleep(150)
  await shot(page, "orden-arrastrando")
  await touch("touchEnd")
  await sleep(700)
  check((await order()).startsWith("a h3/him h1/him h2/him b"), `y se arrastra desde ahí (${await order()})`)
  check(!(await page.evaluate("location.hash")), "sin abrir el editor al soltar")

  await open()
  const still = await order()
  await place(row("h2"))
  for (const q of [`${row("h2")} [data-row-title]`, `${row("h2")} .order-thumb`, `${row("h2")} .order-row__grip`]) {
    const r = await box(q)
    await touch("touchStart", r.cx, r.cy)
    await sleep(1100)
    await touch("touchEnd")
    await sleep(300)
    await page.evaluate("history.replaceState(history.state, '', location.pathname)")
  }
  check(await order() === still, "mantener el dedo sin mover no cambia el orden")
  // The phone asks the page before opening its menu; injected touches never get that far.
  const ask = type => page.evaluate(`[...document.querySelectorAll('.c-order .order-row')].map(r => { const e = new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: '${type}' }); (r.querySelector('img, button') ?? r).dispatchEvent(e); return e.defaultPrevented })`)
  check((await ask("touch")).every(Boolean) && !(await ask("mouse")).some(Boolean), "ni abre el menú del navegador (con el ratón, el clic derecho sigue igual)")

  await open()
  from = await box(`${row("h2")} [data-row-title]`)
  await swipe({ x: from.x + 20, y: from.cy }, { x: from.x + 20, y: from.cy - 220 }, 10, 12)
  const moved = from.y - (await box(`${row("h2")} [data-row-title]`)).y
  check(moved > 60 && await order() === still, `un gesto rápido sobre las filas desplaza la página, sin mover nada (${Math.round(moved)} px)`)

  // A slide to the left takes one out, as in the live order; not by its handle, nor once held.
  const strip = q => page.evaluate(`document.querySelector(${JSON.stringify(q)}).closest('.order-swipe').querySelector('[data-order-remove]').parentElement.offsetWidth`)
  const left = async (q, by, hold = 10) => {
    const r = await box(q)
    const x = q.includes("grip") ? r.cx : r.x + r.w * 0.6
    await swipe({ x, y: r.cy }, { x: x - by, y: r.cy }, hold, 8)
  }
  const undoIt = async () => {
    await page.evaluate("[...document.querySelectorAll('[data-undo-toast] button')].findLast(b => b.innerText.trim() === 'Deshacer').click()")
    await sleep(500)
  }
  for (const id of ["h2", "b"]) {
    const r = row(id)
    await open()
    await place(r)
    await left(`${r} [data-row-title]`, 70)
    const half = await strip(r)
    if (id === "h2")
      await shot(page, "edicion-deslizar")
    check(half === 88 && await order() === still && !await page.evaluate("!!document.querySelector('[data-culto-bar]')"), `deslizar ${id} un poco deja a la vista «Quitar», sin elegirlo (${half})`)
    await page.evaluate(`document.querySelector(${JSON.stringify(r)}).closest('.order-swipe').querySelector('[data-order-remove]').click()`)
    await sleep(400)
    const tapped = await order()
    await undoIt()
    check(tapped !== still && !new RegExp(`\\b${id}\\b`).test(tapped) && await order() === still, `al tocarlo se quita, y se deshace (${tapped})`)
    await place(r)
    await left(`${r} [data-row-title]`, 240)
    const slid = await order()
    await undoIt()
    check(slid === tapped && await order() === still, "deslizarlo del todo lo quita de una vez, y se deshace")
  }
  await open()
  await place(row("h2"))
  await left(`${row("h2")} [data-row-title]`, 200, 420)
  const held = await order()
  await left(`${row("h2")} .order-row__grip`, 60)
  check(held === still && await order() === still && await strip(row("h2")) === 0, `con el dedo mantenido, o por el asa, no se quita: se arrastra (${held})`)

  // «Quitar» in the bar of the chosen one.
  for (const width of [390, 360]) {
    await size(width, 780, true)
    await open()
    const r = await box(`${row("h2")} [data-row-title]`)
    await touch("touchStart", r.x + 20, r.cy)
    await touch("touchEnd")
    await page.waitFor("document.querySelector('[data-culto-bar-remove]')", 5000)
    await sleep(500)
    const only = await page.evaluate("[...document.querySelectorAll('[data-culto-bar] button')].length")
    const m = await box("[data-culto-bar-remove]")
    const joined = (await box("[data-culto-bar-close]")).x - (m.x + m.w)
    await shot(page, `barra-quitar-${width}`)
    await touch("touchStart", m.cx, m.cy)
    await touch("touchEnd")
    await sleep(500)
    const gone = await order()
    await shot(page, `barra-quitado-${width}`)
    await page.evaluate("[...document.querySelectorAll('[data-undo-toast] button')].find(b => b.innerText.trim() === 'Deshacer').click()")
    await sleep(400)
    check(only === 4 && Math.abs(joined) < 1 && !gone.includes("h2/") && await order() === still, `a ${width} px, la papelera está junto a la ✕ del elegido, sin más opciones, y se deshace (${gone})`)
  }
  await size(390, 844, true)
  await open()

  // From one section to out of it.
  await place(row("h3"))
  from = await box(`${row("h3")} .order-row__grip`)
  to = await box(row("b"))
  await swipe({ x: from.cx, y: from.cy }, { x: from.cx, y: to.y + to.h - 6 }, 30)
  check(/h2\/him b h3 s1/.test(await order()), `y con el dedo sale de su sección (${await order()})`)

  // What can be added comes up from the bottom, from «Añadir» and from the «+» of the chosen one.
  await open()
  for (const [name, button] of [["Añadir", "[data-add-all]"], ["«+»", `[data-item-id="h2"] > .insert-line--on button`]]) {
    if (name !== "Añadir")
      await page.evaluate(`document.querySelector(${JSON.stringify(`${row("h2")} [data-order-choose]`)}).click()`)
    await sleep(500)
    await page.evaluate(`document.querySelector(${JSON.stringify(button)}).click()`)
    await page.waitFor("document.querySelector('[role=dialog] [data-add-grid]')", 5000)
    await sleep(800)
    await shot(page, `anadir-${name === "Añadir" ? "boton" : "mas"}`)
    const d = await page.evaluate("(() => { const p = document.querySelector('[role=dialog]'), r = p.getBoundingClientRect(), t = [...p.querySelectorAll('[data-add-tile]')].map(e => e.getBoundingClientRect()); return { bottom: Math.abs(r.bottom - innerHeight) <= 1, wide: r.width === innerWidth, tiles: t.length, inside: t.every(b => b.left >= 0 && b.right <= innerWidth) } })()")
    check(d.bottom && d.wide && d.tiles >= 5 && d.inside, `en el teléfono, ${name} sube desde abajo (${JSON.stringify(d)})`)
    await page.evaluate("[...document.querySelectorAll('[role=dialog] [data-add-tile]')].find(t => t.innerText.trim() === 'En blanco').click()")
    await sleep(1200)
    const now = (await order()).split(" ").map(o => o.split("/")[0])
    const at = now.findIndex(id => !["a", "h1", "h2", "h3", "b", "s1", "s2"].includes(id))
    check(now.length === 8 && (name === "Añadir" ? at === 7 : now[at - 1] === "h2") && !await page.evaluate("!!document.querySelector('[data-add-grid]')") && await page.evaluate("getComputedStyle(document.body).pointerEvents") !== "none", `y al elegir se cierra y lo añade ${name === "Añadir" ? "al final" : "después del elegido"}`)
    await open()
  }

  // Editing from the live page: no grey bar beside the tabs.
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('[data-air-edit]')", 20000)
  await sleep(800)
  await page.evaluate("document.querySelector('[data-air-edit]').click()")
  await page.waitFor("document.querySelector('.editor-tabs')", 5000)
  await sleep(900)
  await shot(page, "editar-vivo-telefono")
  check(await page.evaluate("(() => { let e = document.querySelector('.editor-tabs'); while (e && !['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) e = e.parentElement; return e.scrollHeight > e.clientHeight && getComputedStyle(e).scrollbarWidth === 'none' })()"), "al editar desde el vivo, sin barra gris junto a las pestañas")
}
catch (e) {
  fail(e.stack ?? String(e))
}
finally {
  chrome.kill()
  server.close()
  process.exit()
}
