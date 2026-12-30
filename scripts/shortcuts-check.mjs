// The keyboard shortcuts of the service's two pages, in a real Chrome: every
// entry of «Opciones» has its key drawn beside it, no two share one, each
// one does its thing with the menu closed and open, and what cannot be taken
// back asks twice.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:shortcuts

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3410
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

const PROFILE = "/tmp/pwa-chrome-validation-shortcuts"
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
async function key(page, k, { shift = false, alt = false, ctrl = false } = {}) {
  const code = /^[a-z]$/i.test(k) ? `Key${k.toUpperCase()}` : k
  const vk = { Delete: 46, Escape: 27, Enter: 13, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 }[k] ?? k.toUpperCase().charCodeAt(0)
  const modifiers = (alt ? 1 : 0) + (ctrl ? 2 : 0) + (shift ? 8 : 0)
  const name = shift && /^[a-z]$/.test(k) ? k.toUpperCase() : k
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk, modifiers, text: name.length === 1 && !ctrl && !alt ? name : undefined })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk, modifiers })
  await sleep(350)
}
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
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12 },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)
  const items = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items")
  const shift = { shift: true }
  const has = q => page.evaluate(`!!document.querySelector(${JSON.stringify(q)})`)
  const open = "[role=dialog][data-state=open]"
  const title = () => page.evaluate(`document.querySelector('${open} h2, ${open} [id*=title]')?.innerText.trim() ?? ''`)
  const close = async () => {
    await key(page, "Escape")
    await page.waitFor(`!document.querySelector('${open}') && !document.querySelector('[data-morph]')`, 5000)
    await sleep(250)
  }
  /** Its key opens a dialog with that title. */
  const opens = async (k, mods, wanted, what) => {
    await key(page, k, mods)
    await page.waitFor(`document.querySelector('${open}')`, 5000).catch(() => {})
    const t = await title()
    check(wanted.test(t), `${mods?.shift ? "⇧" : ""}${k.toUpperCase()}: ${what} («${t}»)`)
    if (await has(open))
      await close()
  }
  /** «Opciones» with O: every entry with its key, none twice. */
  const menuKeys = async (name) => {
    await key(page, "o")
    await page.waitFor("document.querySelector('[role=menu]')", 5000)
    const list = await page.evaluate("[...document.querySelectorAll('[role=menu] [role=menuitem]:not([data-disabled])')].map(m => ({ label: m.innerText.split('\\n')[0].trim(), keys: [...m.querySelectorAll('kbd')].map(k => k.innerText.trim()).join('') }))")
    const without = list.filter(m => !m.keys).map(m => m.label)
    check(list.length > 8 && !without.length, `${name}: O abre «Opciones», y sus ${list.length} elementos tienen tecla (${list.map(m => `${m.keys} ${m.label}`).join(" · ")})${without.length ? ` — faltan: ${without}` : ""}`)
    check(new Set(list.map(m => m.keys)).size === list.length, `${name}: ninguna se repite`)
    await shot(page, `atajos-menu-${name}`)
  }

  // ---------------------------------------------------------- the editor
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li [data-row-title]').length === 2 && !document.querySelector('[aria-label=Preparando]')", 20000)
  await page.evaluate("document.querySelector('[data-item-id=a] [data-order-choose]').click()")
  await sleep(300)
  await menuKeys("editor")
  // With the menu open, its keys choose; the arrows are the menu's.
  await key(page, "ArrowDown")
  check(await has("[data-item-id=a] [aria-current=true]"), "con el menú abierto, las flechas son del menú")
  await key(page, "m", shift)
  await page.waitFor(`document.querySelector('${open}')`, 5000)
  check(/Mensajes/.test(await title()) && !await has("[role=menu]"), `y ⇧M elige «Mensajes» y lo cierra («${await title()}»)`)
  await key(page, "n", shift)
  check((await page.evaluate("JSON.parse(localStorage.getItem('cultos')).length")) === 1, "con un diálogo abierto, los atajos no hacen nada")
  await close()

  await key(page, "ArrowDown")
  check(await has("[data-item-id=b] [aria-current=true]"), "↓ elige el elemento siguiente")
  await key(page, "ArrowUp", { alt: true })
  check((await items()).map(i => i.id).join() === "b,a", "Alt+↑ lo mueve")
  await key(page, "ArrowDown", { alt: true })
  await page.evaluate("document.activeElement?.blur()")
  await page.waitFor("document.querySelectorAll('[data-screen]').length > 2", 10000)
  const slides = await page.evaluate("document.querySelectorAll('[data-screen]').length")
  await key(page, "x")
  check((await items()).find(i => i.id === "b").hidden?.length === 1, "X oculta la diapositiva")
  await key(page, "r")
  check(!(await items()).find(i => i.id === "b").hidden?.length && slides > 2, "R las restablece")
  await key(page, "2")
  const look = await has("[data-editor-tab=look][aria-selected=true]")
  await key(page, "1")
  check(look && await has("[data-editor-tab=content][aria-selected=true]"), "1, 2 y 3 van a las pestañas")
  await key(page, "Delete")
  const gone = (await items()).length
  await key(page, "z", { ctrl: true })
  check(gone === 1 && (await items()).length === 2, "Supr quita lo elegido, y Ctrl+Z lo devuelve")
  await page.evaluate("document.querySelector('[data-item-id=a] [data-order-choose]').click()")
  await key(page, "l")
  await page.evaluate("document.activeElement?.blur()")
  const added = await items()
  check(added.length === 3 && added[1].kind === "reading", "L añade una lectura después de lo elegido")
  await key(page, "z", { ctrl: true })
  for (const [k, q] of [["p", "momentos del culto"], ["d", "plantillas"]]) {
    await key(page, k)
    const heads = await page.evaluate("document.querySelector('[data-add-grid] h3')?.innerText.trim().toLowerCase() ?? ''")
    check(heads === q, `${k.toUpperCase()} abre su grilla (${heads})`)
    await close()
  }
  await opens("h", {}, /himno/i, "añadir un himno")
  await opens("t", {}, /diapositivas/i, "ver todas las diapositivas")
  await opens("i", shift, /iglesia/i, "el tema de la iglesia")
  await opens("c", shift, /./, "compartir")
  await opens("s", shift, /SúperBiblia/i, "conectar con SúperBiblia")
  await opens("g", shift, /plantilla/i, "guardar como plantilla")
  await opens("d", shift, /duplicar/i, "duplicar")
  await opens("l", shift, /cultos/i, "todos los cultos")
  await opens("n", shift, /nuevo|culto/i, "nuevo culto")
  // Typing is typing.
  await page.evaluate("document.querySelector('[aria-label=\"Nombre del culto\"]').focus()")
  await key(page, "h")
  check(!await has(open), "al escribir en un campo, las letras son letras")
  await page.evaluate("document.activeElement.blur()")
  await key(page, "?")
  await page.waitFor("document.querySelector('[data-shortcuts]')", 5000)
  await sleep(300)
  const help = await page.evaluate("({ groups: [...document.querySelectorAll('[data-shortcuts] h4')].map(h => h.innerText.trim()), n: document.querySelectorAll('[data-shortcuts] dd').length })")
  check(help.groups.length === 4 && help.n > 25, `? los muestra todos, en grupos (${help.groups.join(" · ")}: ${help.n})`)
  await shot(page, "atajos-ayuda-editor")
  await close()
  const before = await page.evaluate("JSON.parse(localStorage.getItem('cultos')).length")
  await key(page, "Delete", shift)
  await sleep(200)
  const erased = !(await page.evaluate("JSON.parse(localStorage.getItem('cultos')).some(c => c.id === 'check')"))
  await key(page, "z", { ctrl: true })
  check(erased && before === await page.evaluate("JSON.parse(localStorage.getItem('cultos')).length"), "⇧Supr borra el culto, y Ctrl+Z lo devuelve")
  await key(page, "Enter", shift)
  await page.waitFor("location.pathname === '/culto/vivo' && document.querySelector('#v-live')?.innerText.toUpperCase().includes('NOS ALEGRA')", 20000)
  pass("⇧Enter inicia el culto")

  // ---------------------------------------------------------- live
  await sleep(500)
  await menuKeys("vivo")
  const onAir = () => page.evaluate("document.querySelector('#v-live').innerText")
  const was = await onAir()
  await key(page, "ArrowDown")
  check(await onAir() === was, "con el menú abierto, las flechas no pasan la diapositiva")
  await key(page, "t", shift)
  await page.waitFor(`document.querySelector('${open}')`, 5000)
  check(/televisor|TV/i.test(await title()), `y ⇧T elige «En un televisor» («${await title()}»)`)
  await close()
  await opens("t", {}, /diapositivas/i, "ver todas las diapositivas")
  await opens("m", shift, /mensajes/i, "los mensajes")
  await opens("m", {}, /mensaje/i, "escribir un mensaje")
  await opens("c", shift, /./, "compartir")
  await opens("r", shift, /mando/i, "el mando")
  await opens("s", shift, /SúperBiblia/i, "conectar con SúperBiblia")
  // Every button of the console says its key (in it, or the arrow it draws).
  const bare = () => page.evaluate(`(() => {
    const seen = e => e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'
    const all = [...document.querySelectorAll('header button, header a, .live-stage__head button, [data-live-controls] button, [data-all-slides]')].filter(seen)
    return { n: all.length, without: all.filter(b => !b.matches('[data-live-prev]') && ![...b.querySelectorAll('kbd')].some(seen)).map(b => b.getAttribute('aria-label') || b.innerText.trim()), wide: document.documentElement.scrollWidth - innerWidth, cut: all.filter(b => b.scrollWidth > b.clientWidth + 1).length }
  })()`)
  for (const width of [1440, 1920]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false })
    await sleep(500)
    const b = await bare()
    check(b.n >= 12 && !b.without.length && b.wide <= 0 && !b.cut, `a ${width} px, los ${b.n} botones de la consola muestran su tecla${b.without.length ? ` — faltan: ${b.without.join(", ")}` : ""}`)
    await shot(page, `atajos-botones-${width}`)
  }
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(400)
  const seenMode = () => page.evaluate("document.querySelector('[data-live-controls] [role=radio][aria-checked=true]').innerText.split('\\n')[0].trim()")
  await key(page, "b")
  const dark = await seenMode()
  await key(page, "d")
  check(dark === "Negro" && await seenMode() === "Contenido", "B pone en negro y D vuelve al contenido")
  // «Quitar» from the keyboard alone: its key opens the choice, ↵ takes the first.
  const count = () => page.evaluate("Number.parseInt(document.querySelector('[data-slides-total]').textContent)")
  await page.evaluate("document.querySelector('[data-order-item=b]').click()")
  await sleep(600)
  const all = await count()
  for (const [mods, what] of [[{}, "Supr"], [{ alt: true }, "Alt+Supr"]]) {
    await key(page, "Delete", mods)
    await page.waitFor("document.querySelector('[role=menu] [data-remove-slide]')", 5000)
    const still = await count()
    await key(page, "Enter")
    await sleep(500)
    const left = await count()
    await key(page, "z", { ctrl: true })
    await sleep(300)
    check(still === all && left === all - 1 && await count() === all, `${what} abre «Quitar», ↵ quita la diapositiva y Ctrl+Z la devuelve (${all} → ${left})`)
  }
  check(await page.evaluate("!!document.querySelector('[data-air-remove] kbd')?.offsetParent"), "y su botón muestra la tecla")
  await key(page, "?")
  await page.waitFor("document.querySelector('[data-shortcuts]')", 5000)
  await sleep(300)
  await shot(page, "atajos-ayuda-vivo")
  await close()
  await key(page, "h", shift)
  check(/00:0[0-2]/.test(await page.evaluate("document.querySelector('[role=timer]').innerText")), "⇧H pone el cronómetro en cero")
  await key(page, "Delete", shift)
  const asked = await page.evaluate("document.body.innerText.includes('¿Terminar el culto?') && location.pathname")
  await key(page, "z", { ctrl: true })
  check(asked === "/culto/vivo" && await page.evaluate("location.pathname") === "/culto/vivo", "⇧Supr pregunta antes de terminar, y Ctrl+Z no lo termina")
  await key(page, "Delete", shift)
  if (await has("#v-live") && await page.evaluate("document.body.innerText.includes('¿Terminar el culto?')"))
    await key(page, "Delete", shift)
  await page.waitFor("location.pathname !== '/culto/vivo'", 10000)
  pass("y la segunda vez lo termina")
  // From the console, ⇧E goes back to the editor.
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('#v-live')", 20000)
  await sleep(500)
  await key(page, "e", shift)
  await page.waitFor("location.pathname === '/culto'", 10000)
  pass("⇧E vuelve a editar el culto")
  await page.waitFor("document.querySelector('[data-start-keys]')", 10000)
  await page.waitFor("!document.querySelector('[aria-label=Preparando]') && document.querySelectorAll('.c-order li').length > 0", 20000)
  await sleep(400)
  const text = q => page.evaluate(`document.querySelector('${q}').innerText.replace(/\\s+/g, ' ').trim()`)
  const back = await text("[data-guia=culto-iniciar]")
  check(/Compartir ⇧ ?C/.test(await text("[data-guia=culto-compartir]")), "«Compartir» muestra su tecla, ⇧C")
  await shot(page, "atajos-volver")
  await key(page, "Enter", shift)
  await page.waitFor("location.pathname === '/culto/vivo'", 10000)
  check(/Volver al culto en vivo ⇧ ?↵/.test(back), `⇧↵ vuelve al culto en vivo, y el botón lo dice («${back}»)`)
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
