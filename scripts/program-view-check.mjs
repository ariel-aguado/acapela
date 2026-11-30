// The congregation's program on a phone, in a real Chrome: the row of
// elements on top and the page move together (scrolling the page marks and
// brings its element into the row; sliding the row takes the page to it), and
// the screens open one at a time at full screen, passed by sliding or by a
// tap on a side, and closing back where they were.
//
// Prereqs: pnpm generate, Google Chrome at /usr/bin/google-chrome.
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:program-view

import { spawn } from "node:child_process"
import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"

const PORT = 3262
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

const PROFILE = "/tmp/pwa-chrome-validation-program-view"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = spawn("/usr/bin/google-chrome", [
  "--headless=new",
  // Desktop width: Bibles and Culto are only shown on large screens.
  "--window-size=1280,900",
  "--disable-gpu",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`,
  `--remote-debugging-port=${PORT + 1}`,
  "--remote-allow-origins=*",
  "about:blank",
], { stdio: ["ignore", "ignore", "ignore"] })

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
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  const items = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, kind: "screen", layout: "title", eyebrow: `Parte ${i + 1}`, title: `Elemento número ${i + 1}`, body: "", reference: "" }))
  const program = { format: "acapela-programa", version: 1, id: "long", rev: 1, title: "Culto largo", date: "2026-11-29", theme: { background: { kind: "acapela" }, accent: "#ffffff", font: "inter" }, items, passages: {} }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('programs', ${JSON.stringify(JSON.stringify([program]))}); localStorage.setItem('programView', 'screens'); localStorage.setItem('guideSeen', '["programa","cantar"]')`)
  await page.goto(`${ORIGIN}/programa?id=long`)
  await page.waitFor("document.querySelectorAll('[data-program-item] .culto-screen').length === 12", 20000)
  await sleep(800)
  const cur = () => page.evaluate("document.querySelector('[data-map-item][aria-current]')?.dataset.mapItem")
  check(await cur() === "s0", `al abrir, marca el primero (${await cur()})`)
  // page scroll → chip
  await page.evaluate("document.getElementById('p-s7').scrollIntoView({ block: 'start' })")
  await sleep(1200)
  const mapLeft = await page.evaluate("document.querySelector('[data-guia=programa-mapa]').scrollLeft")
  check(["s7", "s8"].includes(await cur()) && mapLeft > 0, `al bajar hasta el 8.º, la fila lo marca y se corre (${await cur()}, scrollLeft ${mapLeft})`)
  const chipVisible = await page.evaluate("(() => { const m = document.querySelector('[data-guia=programa-mapa]').getBoundingClientRect(); const c = document.querySelector('[data-map-item][aria-current]').getBoundingClientRect(); return c.left >= m.left && c.right <= m.right })()")
  check(chipVisible, "su botón queda a la vista en la fila")
  // map scroll → page
  await page.evaluate("document.querySelector('[data-guia=programa-mapa]').scrollTo({ left: 0 })")
  await sleep(2000)
  const top = await page.evaluate("document.querySelector('.page-scroll').scrollTop")
  check(["s0", "s1", "s2"].includes(await cur()) && top < 900, `al deslizar la fila al principio, la página sube (${await cur()}, scrollTop ${top})`)
  // full screen from a screen tap, swipe
  await page.evaluate("document.querySelector('#p-s1 [data-program-item] button, #p-s1 button')?.click()")
  await page.waitFor("document.querySelector('[data-program-presenting]')", 5000)
  check((await page.evaluate("document.querySelector('[data-present-position]').innerText")) === "2 de 12", "tocar una pantalla la abre a pantalla completa")
  const sw = async (x1, x2) => { await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: 400, button: "left", clickCount: 1 }); await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x2, y: 400, button: "left" }); await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: 400, button: "left", clickCount: 1 }); await sleep(300) }
  await sw(300, 100)
  check((await page.evaluate("document.querySelector('[data-present-position]').innerText")) === "3 de 12", "deslizar a la izquierda pasa a la siguiente")
  await sw(350, 350)
  check((await page.evaluate("document.querySelector('[data-present-position]').innerText")) === "4 de 12", "tocar a la derecha, también")
  await shot(page, "programa-pantalla-completa")
  await page.evaluate("[...document.querySelectorAll('[data-program-presenting] button')].find(b => b.getAttribute('aria-label') === 'Salir de la pantalla completa').click()")
  await sleep(1500)
  check(await cur() === "s3", `al salir, la página y la fila quedan en ese elemento (${await cur()})`)

  // The service from the phone, in plain sight on the home («Para quien
  // dirige»), in Ajustes, and then as «Tu culto».
  await page.goto(`${ORIGIN}/`)
  await page.waitFor("document.querySelector('[data-home-lead]')", 15000)
  check(!(await page.evaluate("!!document.querySelector('[data-home-own-culto]')")), "sin un culto en el teléfono, el inicio no muestra «Tu culto»")
  check(await page.evaluate("!!document.querySelector('[data-home-lead] a[href=\\'/culto\\']')"), "el inicio ofrece, a la vista, preparar el culto (fuera de Android: en el navegador)")
  await page.goto(`${ORIGIN}/settings`)
  await page.waitFor("document.querySelector('[data-settings-culto]')", 15000)
  pass("Ajustes tiene «Preparar y proyectar el culto»")
  await page.evaluate("document.querySelector('[data-settings-culto]').click()")
  await page.waitFor("location.pathname === '/culto' && document.querySelector('[data-culto-actions]')", 15000)
  await page.evaluate(`(() => { const c = { id: "phone", title: "Culto del domingo", date: "2026-11-29", updatedAt: Date.now(), items: [{ id: "a", kind: "screen", layout: "title", eyebrow: "", title: "Bienvenidos", body: "", reference: "" }] }; localStorage.setItem('cultos', JSON.stringify([c])); localStorage.setItem('cultoId', 'phone') })()`)
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelector('[data-culto-actions]')", 15000)
  await sleep(1500)
  const fits = await page.evaluate("(() => { const s = document.querySelector('.page-scroll'); return s.scrollWidth <= s.clientWidth })()")
  check(fits, "el editor del culto cabe en el teléfono: sin desplazamiento lateral")
  await page.goto(`${ORIGIN}/`)
  await page.waitFor("document.querySelector('[data-home-own-culto]')", 15000)
  check((await page.evaluate("document.querySelector('[data-home-own-culto]').innerText")).includes("Culto del domingo"), "después, el inicio muestra «Tu culto» para editarlo o iniciarlo")
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
