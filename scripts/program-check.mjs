// The service's program for the congregation (pnpm pwa:check:program,
// after pnpm generate): «Compartir con la congregación» on the computer
// makes a link with the order and the readings' text, and no notes,
// messages or images; the link opens on a phone, without the computer's
// data, as text and as screens; it is kept, the home page shows it, and a
// newer link of the same service replaces it. Then live, with the room
// relay (relay/server.mjs, started here behind /sala): the console publishes
// the program and what is on air, a phone in a separate browser context
// opens the room's short link (the QR's), marks what is projected, gets a
// change of the order by itself, and the QR goes on the screen with Q.

import { spawn } from "node:child_process"
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer, request } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, pickOption } from "./lib/check-env.mjs"

const PORT = 3260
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
// The room relay, as in production behind acapela.app/sala.
const RELAY_PORT = PORT + 5
const relay = spawn(process.execPath, ["relay/server.mjs"], { env: { ...process.env, PORT: String(RELAY_PORT) }, stdio: "ignore" })
// Closed with the check however it ends: one left behind keeps the port, and
// the next run would talk to its old code.
process.on("exit", () => relay.kill())
function proxy(req, res) {
  const up = request({ host: "127.0.0.1", port: RELAY_PORT, path: req.url, method: req.method, headers: req.headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers)
    r.pipe(res)
  })
  up.on("error", () => res.writeHead(502).end())
  req.pipe(up)
  res.on("close", () => up.destroy())
}

const server = createServer(async (req, res) => {
  if (req.url?.startsWith("/sala"))
    return proxy(req, res)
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

const PROFILE = "/tmp/pwa-chrome-validation-program"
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

// «Poner en cero», beside the times: its room, its shape and whether 1:02:03 still fits.
const resetOf = p => p.evaluate(`(() => {
  const b = document.querySelector('[data-reset-time]'), r = b.getBoundingClientRect(), w = b.parentElement.getBoundingClientRect(), times = document.querySelector('[data-times]'), timer = times.querySelector('[role=timer]')
  const was = timer.firstChild.data
  timer.firstChild.data = '1:02:03'
  const cell = timer.parentElement.getBoundingClientRect(), t = timer.getBoundingClientRect()
  const range = document.createRange(); range.selectNodeContents(timer)
  const fits = range.getBoundingClientRect().right <= cell.right && t.left >= cell.left && [...times.querySelectorAll('span')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline')
  timer.firstChild.data = was
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, seen: getComputedStyle(b).pointerEvents !== 'none', room: Math.round(w.width), round: Math.abs(r.width - r.height) < 0.5 && r.height < times.closest('section').getBoundingClientRect().height - 4, fits, times: Math.round(times.firstElementChild.getBoundingClientRect().width), timer: was }
})()`)
// Headless Chrome moves its transitions only when it draws.
async function settle(p) {
  for (let n = 0; n < 10; n++) {
    await p.send("Page.captureScreenshot", { format: "jpeg", quality: 10 })
    await sleep(50)
  }
}
// These are on the phone: a finger, not a mouse.
async function clickAt(p, { x, y }) {
  await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
  await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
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


const clickText = (page, text, scope = "") => page.evaluate(`(() => { const b = [...document.querySelectorAll('${scope} button, ${scope} a')].find(b => b.innerText.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(text)})); b?.click(); return !!b })()`)

try {
  for (let i = 0; i < 40 && !serverReady; i++) await sleep(250)
  for (let i = 0; i < 40; i++) {
    if (await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.ok).catch(() => false))
      break
    await sleep(250)
  }
  const songs = await fetch(`${ORIGIN}/songs/manifest.json`).then(r => r.json())
  const books = songs.songbooks ?? songs
  const sb = books[0]
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  const culto = {
    id: "prog",
    title: "Culto de prueba",
    date: today,
    time: "10:00",
    updatedAt: 1000,
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "", notes: "NOTA-PRIVADA del presentador" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12 },
      { id: "c", kind: "reading", reference: "Heb 13:15-16", versionId: "rvr1960", mode: "fit" },
    ],
    messages: [
      { id: "m1", kind: "notice", title: "Hoy", text: "MENSAJE-PRIVADO", position: "bottom-start", size: "m", font: "theme", animation: "slide", duration: 3 },
    ],
  }
  const pc = await newPage(`${ORIGIN}/`)
  await pc.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await pc.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'prog'); localStorage.setItem('cultoTheme', JSON.stringify({ churchName: 'Iglesia de Prueba', background: { kind: 'acapela' }, accent: '#ffffff', font: 'inter' }))`)
  await pc.goto(`${ORIGIN}/culto`)
  await pc.waitFor("document.querySelectorAll('ol li[data-item-id]').length === 3", 20000)
  check(await clickText(pc, "Compartir"), "el editor tiene «Compartir»")
  const link = await pc.waitFor(`document.querySelector('[data-program-link] input')?.value || document.querySelector('input[data-program-link]')?.value`, 30000)
  check(/\/programa\?sala=[A-Z2-9]{6}#v1\./.test(link), `el enlace lleva el programa en el «#» (${Math.round(link.length / 1024)} KB)`)
  const row = await pc.evaluate(`(() => {
    const d = document.querySelector('[role=dialog]'), parts = [...d.querySelectorAll('[data-link-share] input, [data-link-share] button, [data-link-share] a')], mid = e => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2 }
    return { parts: parts.length, line: parts.every(e => Math.abs(mid(e) - mid(parts[0])) <= 2), icons: parts.slice(1).every(e => !e.innerText.trim() && e.ariaLabel), qr: !!d.querySelector('[data-program-qr]') }
  })()`)
  const about = "(() => { const d = document.querySelector('[role=dialog]'), p = document.getElementById(d.getAttribute('aria-describedby')); return !!p?.innerText.trim() && !d.querySelector('[data-slot=header] [data-slot=description]') && !!p.closest('[data-slot=body]') })()"
  check(await pc.evaluate(about), "la descripción va debajo del encabezado y sigue describiendo la ventana")
  check(row.parts === 3 && row.line && row.icons && !row.qr, `la ventana es una sola línea: el enlace, copiar y WhatsApp, estos dos con su icono (${JSON.stringify(row)})`)
  await shot(pc, "programa-compartir")
  const wa = await pc.evaluate("document.querySelector('[role=dialog] [data-share-whatsapp]')?.getAttribute('href') ?? ''")
  check(wa.startsWith("https://wa.me/?text=") && decodeURIComponent(wa).includes(link), "«Enviar por WhatsApp» lleva el mensaje con el enlace")

  // The phone: another browser profile would be truer; a fresh origin
  // storage is the same here (nothing of the computer's culto is read).
  await pc.evaluate("localStorage.clear(); indexedDB.databases?.().then(dbs => dbs.forEach(db => indexedDB.deleteDatabase(db.name)))")
  await sleep(500)
  const phone = pc
  await phone.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await phone.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)})`)
  await phone.goto(link)
  await phone.waitFor("document.querySelectorAll('[data-program-item]').length === 3", 30000)
  pass("el teléfono abre el programa con sus 3 elementos")
  check(await phone.evaluate("!location.hash && location.search.includes('id=prog')"), "el enlace sale de la barra de direcciones y el programa queda guardado")
  const text = () => phone.evaluate("document.querySelector('main, body').innerText")
  await phone.waitFor("document.body.innerText.includes('sacrificio de alabanza')", 20000)
  pass("la lectura se lee con su texto, sin descargar la Biblia")
  check((await text()).includes("Iglesia de Prueba"), "con el nombre de la iglesia")
  check(!(await text()).includes("NOTA-PRIVADA") && !(await phone.evaluate("localStorage.getItem('programs')")).includes("NOTA-PRIVADA"), "las notas del presentador no viajan")
  check(!(await phone.evaluate("localStorage.getItem('programs')")).includes("MENSAJE-PRIVADO"), "los mensajes no viajan")
  await phone.waitFor("document.querySelector('[data-program-item=hymn] .program-label')", 20000)
  pass("el himno se lee por estrofas, del himnario del teléfono")
  await shot(phone, "programa-texto")
  await clickText(phone, "Pantallas")
  await phone.waitFor("document.querySelectorAll('[data-program-item] .culto-screen').length >= 3", 20000)
  pass("«Pantallas»: lo mismo que se proyecta")
  await shot(phone, "programa-pantallas")

  await phone.goto(`${ORIGIN}/`)
  await phone.waitFor("document.querySelector('[data-home-culto]')", 15000)
  await sleep(1000)
  check(!await phone.evaluate("/Tu culto|Próximo culto|Hoy en el culto/.test(document.querySelector('.home').innerText)"), "con un programa recibido, el inicio no muestra «Próximo culto»")
  await shot(phone, "programa-inicio")

  // A newer link of the same service replaces it; an older one does not.
  const newer = await phone.evaluate(`(async () => {
    const data = ${JSON.stringify(link.split('#')[1].slice(3))}.replace(/-/g, '+').replace(/_/g, '/')
    const raw = atob(data + '='.repeat((4 - data.length % 4) % 4))
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0))
    const json = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text())
    json.rev = 2000
    json.title = 'Culto cambiado'
    const out = new Uint8Array(await new Response(new Blob([new TextEncoder().encode(JSON.stringify(json))]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
    let s = ''; out.forEach(b => s += String.fromCharCode(b))
    return location.origin + '/programa#v1.' + btoa(s).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
  })()`)
  await phone.goto(newer)
  await phone.waitFor("document.body.innerText.includes('Culto cambiado')", 15000)
  check(await phone.evaluate("JSON.parse(localStorage.getItem('programs')).length === 1"), "un enlace más nuevo reemplaza al anterior, sin duplicar")
  await phone.goto(link)
  await sleep(1500)
  check(await phone.evaluate("document.body.innerText.includes('Culto cambiado')"), "el enlace viejo no deshace el nuevo")
  await phone.goto(`${ORIGIN}/programa#v1.roto`)
  await sleep(1200)
  check(await phone.evaluate("document.body.innerText.includes('Culto cambiado')"), "un enlace roto no borra lo guardado")

  // ------------------------------------------------------------ live
  // The phone in its own browser context: its own storage, as another device.
  async function isolatedPage(url) {
    const { webSocketDebuggerUrl } = await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.json())
    const ws = new WebSocket(webSocketDebuggerUrl)
    await new Promise(r => ws.addEventListener("open", r, { once: true }))
    let id = 0
    const call = (method, params = {}) => new Promise((resolve) => {
      const msgId = ++id
      const onMsg = (e) => {
        const msg = JSON.parse(e.data)
        if (msg.id === msgId) {
          ws.removeEventListener("message", onMsg)
          resolve(msg.result)
        }
      }
      ws.addEventListener("message", onMsg)
      ws.send(JSON.stringify({ id: msgId, method, params }))
    })
    const { browserContextId } = await call("Target.createBrowserContext")
    const { targetId } = await call("Target.createTarget", { url: "about:blank", browserContextId })
    const list = await fetch(`http://localhost:${PORT + 1}/json/list`).then(r => r.json())
    const page = await connect(list.find(t => t.id === targetId).webSocketDebuggerUrl)
    await page.goto(url)
    return page
  }

  // The first phone shares this storage: closed, so it does not write it back.
  await phone.send("Page.close").catch(() => {})
  await sleep(500)
  const pc2 = await newPage(`${ORIGIN}/`)
  await pc2.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await pc2.evaluate(`localStorage.clear(); localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'prog'); localStorage.setItem('cultoTheme', JSON.stringify({ churchName: 'Iglesia de Prueba', background: { kind: 'acapela' }, accent: '#ffffff', font: 'inter' }))`)
  await pc2.goto(`${ORIGIN}/culto`)
  await pc2.waitFor("document.querySelectorAll('ol li[data-item-id]').length === 3", 20000)
  await clickText(pc2, "Compartir")
  const full = await pc2.waitFor(`document.querySelector('[data-program-link] input')?.value || document.querySelector('input[data-program-link]')?.value`, 30000)
  const code = /sala=([A-Z2-9]{6})/.exec(full)?.[1]
  check(!!code && full.includes("#v1."), `el enlace nombra la sala (${code}) y sigue llevando el programa`)
  await pc2.waitFor("document.querySelector('[data-relay=ok]')", 15000)
  const relayBase = ORIGIN.includes("staging.acapela.app") ? "https://acapela.app/sala" : `${ORIGIN}/sala`
  check(await fetch(`${relayBase}/${code}`).then(r => r.ok), "el programa quedó en la sala: el QR funciona")
  await shot(pc2, "programa-compartir-qr")

  const phone2 = await isolatedPage(`${ORIGIN}/`)
  await phone2.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await phone2.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)})`)
  await phone2.goto(`${ORIGIN}/programa?sala=${code}`)
  await phone2.waitFor("document.querySelectorAll('[data-program-item]').length === 3", 30000)
  pass("el enlace corto del QR abre el programa desde la sala, en otro dispositivo")
  await phone2.waitFor("document.querySelector('[data-program-live]')?.innerText.includes('esperando')", 10000)
  pass("conectado a la sala, esperando que empiece")

  await pc2.goto(`${ORIGIN}/culto/vivo`)
  await pc2.waitFor(`document.querySelector('#v-live')?.innerText.toUpperCase().includes('NOS ALEGRA')`, 20000)
  await pc2.waitFor("/1 teléfono siguiendo/.test(document.querySelector('[data-phones]')?.textContent ?? '')", 15000)
  await pc2.send("Page.bringToFront")
  await sleep(500)
  await shot(pc2, "consola-telefonos")
  pass("la consola cuenta «1 teléfono»")
  // On a phone, scrolled down, the bar keeps those states and fits.
  for (const width of [390, 360]) {
    await pc2.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 2, mobile: true })
    await sleep(500)
    check(await pc2.evaluate("document.documentElement.scrollWidth") <= width, `en el teléfono (${width}), la consola no se sale de la pantalla`)
    const sides = await pc2.evaluate("[...document.querySelectorAll('.culto-panel')].map(p => p.getBoundingClientRect()).map(r => [Math.round(r.left), Math.round(innerWidth - r.right)])")
    check(sides.length > 1 && sides.every(([left, right]) => left === right), `las secciones dejan lo mismo a los dos lados (${JSON.stringify(sides)})`)
    const starts = await pc2.evaluate(`(() => {
      const panel = document.querySelector('.live-wrap').closest('.culto-panel')
      return [panel.querySelector('header > *'), panel.querySelector('[data-on-air-title]'), panel.querySelector('.live-wrap'), panel.querySelector('ol li button'), panel.querySelector('[data-guia=vivo-congregacion]')].map(e => Math.round(e.getBoundingClientRect().left))
    })()`)
    check(new Set(starts).size === 1, `en «Al aire», el título, la vista previa, sus pantallas y los botones parten de la misma línea (${starts})`)
    check(await pc2.evaluate("document.querySelector('[data-guia=vivo-siguiente]').getBoundingClientRect().bottom <= document.querySelector('[data-guia=vivo-congregacion]').getBoundingClientRect().top"), "«Anterior» y «Siguiente» van antes que «En pantalla»")
    const low = await pc2.evaluate("(() => { const n = document.querySelector('[data-guia=vivo-siguiente]'), b = document.querySelector('[data-live-prev]'); return { next: n.offsetHeight, back: b.offsetHeight, picture: !!n.lastElementChild.offsetParent, title: n.querySelector('[title]').offsetWidth > 100 } })()")
    check(low.next <= 96 && low.next === low.back && !low.picture && low.title, `en el teléfono, «Siguiente» va sin miniatura y ocupa poco (${JSON.stringify(low)})`)
    // With the longest texts: many phones, over an hour.
    await pc2.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
    await sleep(300)
    const head = await pc2.evaluate(`(() => {
      const time = document.querySelector('[data-time-card]')
      const tag = document.querySelector('header [data-phones]')
      const timer = time.querySelector('[role=timer]').firstChild, count = tag.querySelector('span[aria-hidden]').firstChild
      const was = [timer.data, count.data]
      timer.data = '1:02:03'; count.data = '· 120'
      const box = e => e.getBoundingClientRect()
      const mid = r => (r.top + r.bottom) / 2
      const a = box(tag.parentElement), b = box(time), edit = box(document.querySelector('header [data-edit-service]')), insert = box(document.querySelector('header [data-guia=vivo-insertar]')), projector = box(document.querySelector('header [data-guia=vivo-proyector]')), title = box(document.querySelector('header h1')), date = box(document.querySelector('header h1').nextElementSibling)
      const res = { tags: Math.round(a.right), over: a.bottom <= title.top + 2 && Math.abs(a.left - title.left) <= 1, name: (h => h.scrollWidth <= h.clientWidth)(document.querySelector('header h1')), edit: edit.right <= insert.left && projector.right <= edit.left && edit.left - projector.right <= 9 && insert.top < date.bottom && title.right <= projector.left && Math.abs(projector.top - edit.top) <= 2 && Math.abs(edit.top + edit.bottom - insert.top - insert.bottom) <= 2, time: b.top >= box(document.querySelector('header')).bottom && b.bottom <= box(document.querySelector('.live-wrap')).top && Math.abs(b.width - box(document.querySelector('[data-air-column]')).width) <= 1 && [...time.querySelectorAll('span')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline'), tall: Math.round(b.height), right: Math.round(b.right) };
      [timer.data, count.data] = was
      return res
    })()`)
    check(head.tall <= 44 && head.over && head.name && head.edit && head.time && head.tags <= width && head.right <= width, `el nombre del culto comparte la primera línea con las opciones, y «EN VIVO» va encima del nombre; la hora en su tarjeta a todo lo ancho encima de «Al aire» (${JSON.stringify(head)})`)
    const mids = await pc2.evaluate(`(() => {
      const card = document.querySelector('[data-time-card]'), walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), out = []
      while (walker.nextNode()) { if (!walker.currentNode.data.trim()) continue; const r = document.createRange(); r.selectNodeContents(walker.currentNode); const b = r.getBoundingClientRect(); out.push((b.top + b.bottom) / 2) }
      const b = card.querySelector('button').getBoundingClientRect()
      return [...out, (b.top + b.bottom) / 2]
    })()`)
    check(mids.length === 5 && Math.max(...mids) - Math.min(...mids) <= 1, `«Ahora», «Transcurrido», sus tiempos y el botón van centrados en la misma línea (${mids})`)
    // «Poner en cero» out of reach until the time is touched; the touch that shows it does not press it.
    const reset = () => resetOf(pc2)
    const hidden = await reset()
    await pc2.evaluate("document.querySelector('[data-times]').click()")
    await settle(pc2)
    const seen = await reset()
    await shot(pc2, `consola-reinicio-${width}`)
    check(!hidden.seen && hidden.room === 0 && seen.seen && seen.round && seen.fits && seen.times < hidden.times - 30, `«Poner en cero» está escondido; al tocar el tiempo los textos se corren y sale, redondo (${JSON.stringify([hidden, seen])})`)
    await sleep(1200)
    await clickAt(pc2, seen)
    await settle(pc2)
    const after = await reset()
    check(/^00:0[01]$/.test(after.timer) && !after.seen && after.room === 0 && after.times === hidden.times, `y al reiniciar se esconde y todo vuelve a su sitio (${JSON.stringify(after)})`)
    // The order, in a drawer from «Al aire»; not under it any more.
    const inPage = await pc2.evaluate("document.querySelectorAll('[data-order-item]').length")
    await pc2.evaluate("document.querySelector('[data-order-open]').click()")
    await pc2.waitFor("document.querySelectorAll('[role=dialog] [data-order-item]').length === 3", 5000)
    for (let n = 0; n < 15; n++) await pc2.send("Page.captureScreenshot", { format: "jpeg", quality: 10 })
    await sleep(300)
    await shot(pc2, `consola-orden-${width}`)
    const drawer = await pc2.evaluate(`(() => { const d = document.querySelector('[role=dialog]'), r = d.getBoundingClientRect(); return { top: Math.round(r.top), free: r.top / innerHeight >= 0.25, bottom: Math.abs(r.bottom - innerHeight) <= 1, end: [...document.querySelectorAll('.live-wrap')].map(e => e.closest('section')).some(e => e && [...e.querySelectorAll('button')].at(-1).innerText.includes('Terminar el culto')) && !d.innerText.includes('Terminar') } })()`)
    check(inPage === 0 && drawer.free && drawer.bottom && drawer.end, `el orden del culto sube desde abajo con su botón, sin tapar toda la pantalla, y «Terminar el culto» cierra «Al aire» (${JSON.stringify(drawer)})`)
    // A slide to the left takes an element out; «Deshacer» puts it back where it was.
    const order = () => pc2.evaluate("[...document.querySelectorAll('[role=dialog] [data-order-item]')].map(e => e.dataset.orderItem).join()")
    const slide = async (at, by) => {
      const p = await pc2.evaluate(`(() => { const r = document.querySelectorAll('[role=dialog] [data-order-item]')[${at}].getBoundingClientRect(); return { x: r.left + r.width * 0.8, y: r.top + r.height / 2 } })()`)
      const touch = (type, x) => pc2.send("Input.dispatchTouchEvent", { type, touchPoints: x === null ? [] : [{ x, y: p.y }] })
      await touch("touchStart", p.x)
      for (let n = 1; n <= 8; n++) await touch("touchMove", p.x - by * n / 8)
      if (by > 150) await shot(pc2, `consola-orden-quitar-${width}`)
      await touch("touchEnd", null)
      await settle(pc2)
    }
    const full = await order()
    await slide(0, 260)
    check(await order() === full, "lo que está al aire no se puede quitar deslizando")
    await slide(1, 70)
    const half = await pc2.evaluate("document.querySelector('[role=dialog] [data-order-remove]').parentElement.offsetWidth")
    check(await order() === full && half === 88, `deslizar un poco deja a la vista «Quitar» (${half})`)
    await pc2.evaluate("document.querySelector('[role=dialog] [data-order-remove]').click()")
    await sleep(300)
    check((await order()).split(",").length === 2, "y al tocarlo se quita")
    const undo = async () => {
      const p = await pc2.evaluate("(() => { const r = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Deshacer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()")
      await clickAt(pc2, p)
      await settle(pc2)
    }
    await undo()
    check(await order() === full && await pc2.evaluate("document.querySelector('[role=dialog]').dataset.state === 'open'"), "«Deshacer» lo devuelve a su sitio, con el orden todavía abierto")
    await slide(1, 260)
    check((await order()).split(",").length === 2, "deslizar del todo lo quita de una vez")
    await undo()
    check(await order() === full, "y también se deshace")
    await pc2.evaluate("document.querySelector('[role=dialog] [data-order-item][aria-current=step]').click()")
    await pc2.waitFor("!document.querySelector('[role=dialog]')", 5000)
    const round = await pc2.evaluate(`[...document.querySelectorAll('header [data-guia=vivo-proyector], header [data-edit-service], header [data-guia=vivo-insertar], header [data-options-button]')].map(e => [e.offsetWidth, e.offsetHeight])`)
    check(round.length === 4 && round.every(([w, h]) => w === 36 && h === 36), `y las cuatro opciones son redondas y del mismo tamaño (${JSON.stringify(round)})`)
    await pc2.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
    await sleep(400)
    await shot(pc2, `consola-aire-${width}`)
    check(await pc2.evaluate("document.querySelector('[data-air-edit]')?.innerText.trim() === '' && document.querySelector('[data-air-edit]').ariaLabel.startsWith('Editar') && !!document.querySelector('[data-on-air-title]')"), "«Al aire»: el lápiz de «Editar» a la vista y el nombre encima de la vista previa")
    await pickOption(pc2, "[data-messages-button]")
    await pc2.waitFor("document.querySelector('[data-messages-list]')?.innerText.includes('Mostrar')", 5000)
    pass("«Mensajes» se abre desde «Opciones»")
    await sleep(300)
    await shot(pc2, `consola-aire-mensajes-${width}`)
    await key(pc2, "Escape", "Escape", 27)
    await pc2.waitFor("!document.querySelector('[role=dialog]')", 5000)
    await pc2.evaluate("window.scrollTo({ top: 600, behavior: 'instant' })")
    const bar = "document.querySelector('header:has([data-edit-service])')"
    await sleep(300)
    const pinned = await pc2.evaluate(`(() => {
      const b = ${bar}, r = b.getBoundingClientRect(), buttons = [...b.querySelectorAll('a, button')]
      return { down: Math.round(scrollY), top: Math.round(r.top), right: Math.round(Math.max(...buttons.map(e => e.getBoundingClientRect().right))), buttons: buttons.length, name: !!b.querySelector('h1').innerText, front: b.contains(document.elementFromPoint(innerWidth / 2, r.top + r.height / 2)) }
    })()`)
    check(pinned.down > 50 && pinned.top === 0 && pinned.front && pinned.buttons === 4 && pinned.name && pinned.right <= width && /1 teléfono siguiendo/.test(await pc2.evaluate(`${bar}.textContent`)), `en el teléfono (${width}), el encabezado sigue entero arriba al bajar (${JSON.stringify(pinned)})`)
    await pc2.evaluate(`${bar}.querySelector("[data-options-button]").click()`)
    check(await pc2.waitFor("['Presentar aquí', 'Mostrar el código QR', 'Compartir el enlace', 'Mando', 'SúperBiblia'].every(name => [...document.querySelectorAll('[role=menuitem]')].some(i => i.innerText.includes(name)))", 5000), "y su «Opciones» lo trae todo: presentar, el QR, el enlace, el mando y SúperBiblia")
    await sleep(300)
    await shot(pc2, `consola-barra-${width}`)
    await key(pc2, "Escape", "Escape", 27)
    await pc2.waitFor("!document.querySelector('[role=menu]')", 5000)
  }
  await pc2.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(500)
  await phone2.waitFor("document.querySelector('[data-on-air]')?.getAttribute('data-program-item') === 'screen'", 10000)
  check((await phone2.evaluate("document.querySelector('[data-program-live]').innerText")).includes("En vivo"), "el teléfono marca «Ahora» la bienvenida, en vivo")
  await shot(phone2, "programa-en-vivo")

  await pc2.send("Page.bringToFront")
  await right(pc2)
  await phone2.waitFor("document.querySelector('[data-on-air]')?.getAttribute('data-program-item') === 'hymn'", 10000)
  pass("→ en la consola: el teléfono pasa al himno")
  await phone2.waitFor("document.querySelector('[data-on-air-piece]')", 5000)
  pass("y resalta la estrofa que se canta")
  await clickText(phone2, "Pantallas")
  await phone2.waitFor("document.querySelector('[data-on-air-screen]')", 5000)
  pass("en «Pantallas», la pantalla al aire")
  await shot(phone2, "programa-en-vivo-pantallas")

  // The row of elements follows the page: the element on air is marked.
  check(await phone2.evaluate("document.querySelector('[data-map-item][aria-current]')?.dataset.mapItem === document.querySelector('[data-on-air]')?.id.slice(2)"), "la fila de arriba marca el elemento que está a la vista")

  // Full screen: one screen at a time, following the console.
  const position = () => phone2.evaluate("document.querySelector('[data-present-position]')?.innerText ?? ''")
  await phone2.send("Page.bringToFront")
  await phone2.evaluate("document.querySelector('[data-program-present]').click()")
  await phone2.waitFor("document.querySelector('[data-program-presenting] .culto-screen')", 5000)
  const startAt = await position()
  check(await phone2.evaluate("document.querySelector('[data-program-presenting]').innerText.includes('Ahora')"), `pantalla completa: abre en la pantalla al aire («${startAt}»)`)
  await shot(phone2, "programa-pantalla-completa")
  await pc2.send("Page.bringToFront")
  await right(pc2)
  await phone2.waitFor(`document.querySelector('[data-present-position]')?.innerText !== ${JSON.stringify(startAt)}`, 10000)
  check(await phone2.evaluate("document.querySelector('[data-program-presenting]').innerText.includes('Ahora')"), `y sigue sola a la consola («${startAt}» → «${await position()}»)`)
  await phone2.send("Page.bringToFront")
  const live = await position()
  await key(phone2, "ArrowLeft", "ArrowLeft", 37)
  await phone2.waitFor(`document.querySelector('[data-present-position]')?.innerText !== ${JSON.stringify(live)}`, 5000)
  check(await phone2.evaluate("[...document.querySelectorAll('[data-program-presenting] button')].some(b => b.innerText.includes('Seguir la pantalla'))"), "← pasa a la anterior por su cuenta y ofrece volver a seguir la pantalla")
  await phone2.evaluate("[...document.querySelectorAll('[data-program-presenting] button')].find(b => b.innerText.includes('Seguir la pantalla')).click()")
  await phone2.waitFor(`document.querySelector('[data-present-position]')?.innerText === ${JSON.stringify(live)}`, 5000)
  pass("«Seguir la pantalla» la devuelve a la que está al aire")
  await key(phone2, "Escape", "Escape", 27)
  await phone2.waitFor("!document.querySelector('[data-program-presenting]')", 5000)
  pass("Esc sale de la pantalla completa")
  await pc2.send("Page.bringToFront")

  // A message over the screen reaches the phones while it is projected.
  // «Mostrar» is in «Mensajes», from the console's «Opciones».
  const showNotice = async () => {
    const button = "[...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.startsWith('Mostrar: Hoy'))"
    if (!await pc2.evaluate(`!!${button}`))
      await pickOption(pc2, "[data-messages-button]")
    await pc2.waitFor(button, 5000)
    await pc2.evaluate(`${button}.click()`)
  }
  await showNotice()
  await phone2.waitFor("document.querySelector('[data-on-air-screen] [data-program-screen-message]')?.innerText.includes('MENSAJE-PRIVADO')", 10000)
  pass("un aviso proyectado sale también sobre la pantalla en el teléfono")
  await phone2.send("Page.bringToFront")
  await sleep(500)
  await shot(phone2, "programa-aviso")
  await pc2.send("Page.bringToFront")
  await phone2.waitFor("!document.querySelector('[data-program-screen-message]')", 10000)
  pass("y se va del teléfono cuando se va de la pantalla")
  await clickText(phone2, "Texto")
  await showNotice()
  await phone2.waitFor("document.querySelector('[data-program-message]')?.innerText.includes('MENSAJE-PRIVADO')", 10000)
  pass("leyendo el texto, el aviso aparece arriba")
  await phone2.waitFor("!document.querySelector('[data-program-message]')", 10000)
  await clickText(phone2, "Pantallas")

  // A smart TV as the projector, following the room.
  await pc2.send("Page.bringToFront")
  await pickOption(pc2, "[data-tv-button]")
  const tvCode = await pc2.waitFor("document.querySelector('[data-tv-room]')?.innerText.trim()", 10000)
  check(tvCode === code, `«En un televisor» muestra el código de la sala (${tvCode})`)
  await pc2.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await pc2.waitFor("!document.querySelector('[role=dialog]')", 5000)
  const tv = await isolatedPage(`${ORIGIN}/tv`)
  await tv.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false })
  await tv.waitFor("document.querySelector('[data-tv-code]')", 15000)
  await tv.evaluate(`(() => { const i = document.querySelector('[data-tv-code]'); i.value = ${JSON.stringify(code.toLowerCase())}; i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await tv.evaluate("document.querySelector('[data-tv-connect]').click()")
  await tv.waitFor("document.querySelector('[data-tv] .culto-screen') && document.querySelector('[data-tv]').innerText.length > 20", 30000)
  check(!(await tv.evaluate("!!document.getElementById('songbook-overlay-title') || !!document.querySelector('.boot-loader')")), "el televisor abre /tv, escribe el código y muestra lo que está al aire, sin pedir himnario")
  await shot(tv, "televisor")
  const tvBefore = await tv.evaluate("document.querySelector('[data-tv]').innerText")
  await pc2.send("Page.bringToFront")
  await right(pc2)
  await tv.waitFor(`document.querySelector('[data-tv]').innerText !== ${JSON.stringify(tvBefore)}`, 10000)
  pass("→ en la consola: el televisor pasa a la siguiente pantalla")
  // Back where the rest expects it.
  await key(pc2, "ArrowLeft", "ArrowLeft", 37)
  await tv.waitFor(`document.querySelector('[data-tv]').innerText === ${JSON.stringify(tvBefore)}`, 10000)

  await key(pc2, "q")
  await pc2.waitFor("document.querySelector('[data-live-qr] svg')", 5000)
  pass("Q: el QR sale sobre la pantalla")
  await tv.waitFor("document.querySelector('[data-tv] [data-live-qr] svg')", 10000)
  pass("y también en el televisor")
  await shot(pc2, "consola-qr")
  await key(pc2, "q")

  await pc2.evaluate("document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$pinia._s.get('culto').patch({ title: 'Culto cambiado en vivo' })")
  await phone2.waitFor("document.body.innerText.includes('Culto cambiado en vivo')", 15000)
  pass("un cambio en la consola llega solo al teléfono")

  // The console shares the link too, without leaving the service.
  await pickOption(pc2, "[data-share-button]")
  await pc2.waitFor("document.querySelector('[role=dialog] [data-share-whatsapp]')", 15000)
  pass("la consola en vivo comparte el enlace")
  await pc2.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await pc2.waitFor("!document.querySelector('[role=dialog]')", 5000)

  // A phone passes it on: another one opens it without scanning.
  await phone2.send("Page.bringToFront")
  await phone2.evaluate("document.querySelector('[data-program-share]').click()")
  const passed = await phone2.waitFor("document.querySelector('[role=dialog] [data-program-link] input')?.value || document.querySelector('[role=dialog] input[data-program-link]')?.value", 10000)
  check(passed.includes(`sala=${code}`) && passed.includes("#v1."), "el teléfono comparte el mismo enlace, con la sala y el programa")
  const phoneWa = await phone2.evaluate("document.querySelector('[role=dialog] [data-share-whatsapp]')?.getAttribute('href') ?? ''")
  check(decodeURIComponent(phoneWa).includes(passed), "y lo envía por WhatsApp")
  check(await phone2.evaluate("!!document.querySelector('[role=dialog] [data-share-qr-copy]')"), "el QR se puede copiar como imagen")
  const downloads = "/tmp/pwa-chrome-validation-program-downloads"
  rmSync(downloads, { recursive: true, force: true })
  await phone2.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloads })
  await phone2.evaluate("document.querySelector('[role=dialog] [data-share-qr-download]').click()")
  let png = null
  for (let i = 0; i < 40 && !png; i++) {
    await sleep(250)
    const file = existsSync(`${downloads}/programa-del-culto-qr.png`) && readFileSync(`${downloads}/programa-del-culto-qr.png`)
    if (file && file.length > 1000)
      png = file
  }
  check(!!png && png.subarray(1, 4).toString() === "PNG", `«Descargar» guarda el QR como imagen PNG (${png?.length ?? 0} bytes)`)
  await shot(phone2, "programa-compartir-telefono")
  await phone2.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await phone2.waitFor("!document.querySelector('[role=dialog]')", 5000)
  const friend = await isolatedPage(`${ORIGIN}/`)
  await friend.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await friend.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)})`)
  await friend.goto(passed)
  await friend.waitFor("document.querySelectorAll('[data-program-item]').length === 3 && document.body.innerText.includes('Culto cambiado en vivo')", 30000)
  await friend.waitFor("document.querySelector('[data-program-live]')?.innerText.includes('En vivo')", 15000)
  pass("quien lo recibe lo abre sin escanear y sigue el culto en vivo")
  await friend.send("Page.close").catch(() => {})
  await pc2.send("Page.bringToFront")

  await pc2.send("Page.bringToFront")
  await key(pc2, "b")
  await phone2.waitFor("document.querySelector('[data-program-live]')?.innerText.includes('negro') && !document.querySelector('[data-on-air]')", 10000)
  pass("B: el teléfono dice «pantalla en negro» y no marca nada")
  // In front: a background tab gets no animation frames to end the fade.
  await tv.send("Page.bringToFront")
  await tv.waitFor("!document.querySelector('[data-tv] .live-screen')?.innerText.trim()", 10000)
  pass("y el televisor queda en negro")
  await pc2.send("Page.bringToFront")
  await key(pc2, "b")

  // ------------------------------------------------------------ the remote
  await pickOption(pc2, "[data-remote-button]")
  const remoteLink = await pc2.waitFor("document.querySelector('[data-remote-qr]')?.getAttribute('data-remote-link')", 15000)
  check(/\/mando\?sala=[A-Z2-9]{6}#k=\S{16,}/.test(remoteLink), "«Mando»: un QR con la sala y, tras el «#», la clave")
  check(await pc2.evaluate(about), "y en «Mando en el teléfono», igual")
  await shot(pc2, "mando-emparejar")
  const remote = await isolatedPage(`${ORIGIN}/`)
  await remote.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  // A phone that never opened Acapela: no songbook chosen.
  await remote.goto(remoteLink)
  await remote.waitFor("document.querySelector('[data-mando-status]')?.innerText.includes('Conectado')", 20000)
  await sleep(1500)
  check(!(await remote.evaluate("!!document.getElementById('songbook-overlay-title')")), "el mando no pide elegir himnario en un teléfono nuevo")
  check(await remote.evaluate("!location.hash"), "el teléfono abre el mando y la clave sale de la barra de direcciones")
  await pc2.waitFor("document.querySelector('[data-remote-status]')?.innerText.includes('Teléfono conectado')", 15000)
  pass("la consola dice «Teléfono conectado»")
  await pc2.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await sleep(500)
  await remote.waitFor("document.body.innerText.includes('JUBILOSOS') || document.body.innerText.includes('Jubilosos')", 15000)
  pass("el mando muestra lo que está al aire")
  await showNotice()
  await remote.waitFor("document.querySelector('[data-mando-message]')?.innerText.includes('MENSAJE-PRIVADO')", 10000)
  pass("el mando muestra el aviso sobre la pantalla")
  // From the second screen of the hymn to the third: waiting for the one it
  // was already on would pass without the tap, and fail when it is quick.
  check((await pc2.evaluate("document.querySelector('#v-live')?.innerText")).includes("Diapositiva 2 de 3"), "la consola está en la segunda pantalla del himno")
  await remote.evaluate("document.querySelector('[data-mando-next]').click()")
  await pc2.waitFor("document.querySelector('#v-live')?.innerText.includes('Diapositiva 3 de 3')", 10000)
  pass("«Siguiente» en el teléfono avanza la consola")
  // A tap that does not arrive is said, and the next one that does clears it.
  check(!(await remote.evaluate("!!document.querySelector('[data-mando-lost]')")), "sin aviso mientras los toques llegan")
  await remote.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await remote.evaluate("document.querySelector('[data-mando-next]').click()")
  await remote.waitFor("document.querySelector('[data-mando-lost]')?.innerText.includes('No llegó, toca otra vez')", 8000)
  pass("sin red, el mando avisa: «No llegó, toca otra vez»")
  await shot(remote, "mando-no-llego")
  await remote.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await remote.evaluate("document.querySelector('[aria-label=\"Pantalla anterior\"]').click()")
  await remote.waitFor("!document.querySelector('[data-mando-lost]')", 8000)
  pass("y el aviso se quita con el toque que llega")
  // No console following (its window closed): the relay says no one heard.
  const relayRoom = `http://127.0.0.1:${RELAY_PORT}/sala/ABCDEF/mando`
  const send = (method, body, key) => fetch(relayRoom, { method, headers: { "authorization": `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json())
  const ears = new AbortController()
  await send("PUT", { key: "k".repeat(24) }, "o".repeat(24))
  await fetch(`${relayRoom}/eventos?de=telefono`, { signal: ears.signal })
  const alone = await send("POST", { cmd: "next" }, "k".repeat(24))
  await fetch(`${relayRoom}/eventos`, { signal: ears.signal })
  const followed = await send("POST", { cmd: "next" }, "k".repeat(24))
  ears.abort()
  check(alone.heard === false && followed.heard === true, "el servidor de salas distingue si hay una consola escuchando")
  await remote.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText.includes('Ir a'))?.click()")
  await remote.waitFor("[...document.querySelectorAll('[role=dialog] button')].some(b => b.innerText.includes('Nos alegra'))", 5000)
  await remote.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.includes('Nos alegra')).click()")
  await pc2.waitFor("document.querySelector('#v-live')?.innerText.toUpperCase().includes('NOS ALEGRA')", 10000)
  pass("«Ir a…» lleva la consola a otro elemento")
  await remote.waitFor("document.querySelector('[data-mando-notes]')?.innerText.includes('NOTA-PRIVADA')", 10000)
  pass("el mando lee las notas del presentador")
  check(!(await phone2.evaluate("document.body.innerText.includes('NOTA-PRIVADA')")), "la congregación no las ve")
  await shot(remote, "mando")
  await remote.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Negro').click()")
  await pc2.waitFor("document.body.innerText.includes('Pantalla en negro')", 10000)
  await remote.waitFor("document.querySelector('[data-mando-live]')?.innerText.includes('Pantalla en negro')", 10000)
  pass("«Negro» desde el teléfono, y el mando lo muestra")
  await remote.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Negro').click()")
  await pickOption(pc2, "[data-remote-button]")
  await sleep(600)
  await pc2.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.includes('Código nuevo')).click()")
  await remote.waitFor("document.querySelector('[data-mando-unpaired]')", 10000)
  pass("«Código nuevo» desconecta el teléfono anterior")

  // ------------------------------------------------------------ the end
  // A phone that joins after the end only reads that it ended.
  const newLink = await pc2.waitFor(`(() => { const l = document.querySelector('[data-remote-qr]')?.getAttribute('data-remote-link'); return l && l !== ${JSON.stringify(remoteLink)} && l })()`, 15000)
  const remote2 = await isolatedPage(`${ORIGIN}/`)
  await remote2.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await remote2.goto(newLink)
  await remote2.waitFor("document.querySelector('[data-mando-status]')?.innerText.includes('Conectado')", 20000)
  await pc2.send("Page.bringToFront")
  await pc2.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await sleep(500)
  check(await clickText(pc2, "Terminar el culto"), "la consola termina el culto")
  await phone2.waitFor("document.querySelector('[data-program-ended]')", 10000)
  check((await phone2.evaluate("document.querySelector('[data-program-ended]').innerText")).includes("El culto terminó"), "el teléfono que lo seguía muestra «El culto terminó»")
  await sleep(600)
  await shot(phone2, "programa-terminado")
  await remote2.waitFor("document.querySelector('[data-mando-ended]')", 10000)
  pass("y el mando también: ya no pasa pantallas")
  await remote2.send("Page.bringToFront")
  await sleep(400)
  await shot(remote2, "mando-terminado")
  await phone2.evaluate("[...document.querySelectorAll('[data-program-ended] button, [data-program-ended] a')].find(b => b.innerText.includes('Ver el programa')).click()")
  await phone2.waitFor("!document.querySelector('[data-program-ended]') && document.querySelector('[data-program-live]')?.innerText.includes('terminó')", 5000)
  pass("«Ver el programa» vuelve a leerlo, y dice que el culto terminó")
  const late = await isolatedPage(`${ORIGIN}/`)
  await late.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await late.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)})`)
  await late.goto(`${ORIGIN}/programa?sala=${code}`)
  await late.waitFor("document.querySelector('[data-program-live]')?.innerText.includes('terminó')", 20000)
  check(!(await late.evaluate("!!document.querySelector('[data-program-ended]')")), "quien abre el enlace después lo lee sin la pantalla de cierre")
}
catch (e) {
  fail(e.stack ?? String(e))
}
finally {
  chrome.kill()
  relay.kill()
  server.close()
}
