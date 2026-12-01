// The reader (/cantar), in a real Chrome, on a phone and on a computer: a
// hymn opened from Buscar is the one shown, as are «Ir al himno», → and the
// last hymn of each songbook after switching songbooks in Ajustes. Coming
// from another page Nuxt builds the reader out of sight, where the carousel
// (Embla) measures no width; it has to go back to the open hymn once shown.
//
// Prereqs: pnpm generate, Google Chrome at /usr/bin/google-chrome.
// Run: pnpm pwa:check:reader

import { spawn } from "node:child_process"
import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"

const PORT = 3290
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

const PROFILE = "/tmp/pwa-chrome-validation-reader"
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
const liveLabel = page => page.evaluate(`(document.querySelector('#v-live')?.innerText ?? '').toUpperCase()`)
function check(ok, msg) {
  ok ? pass(msg) : fail(msg)
}

/** The hymn whose slide fills the carousel. */
const shown = page => page.evaluate(`(() => { const v = document.querySelector('.reader-viewport'); if (!v) return null; const left = v.getBoundingClientRect().left; const s = [...document.querySelectorAll('.reader-slide')].find(s => Math.abs(s.getBoundingClientRect().left - left) < 3); return Number(s?.querySelector('article')?.dataset.song ?? 0) })()`)
async function clickText(page, sel, text) {
  return page.evaluate(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.innerText.trim().includes(${JSON.stringify(text)}) && e.offsetParent); if (!b) return false; b.click(); return true })()`)
}
async function toPage(page, label, path) {
  await clickText(page, "a", label)
  await page.waitFor(`location.pathname === '${path}'`, 10000)
  await sleep(1200)
}

async function run(page, width, sb, other) {
  const wide = width >= 800
  await page.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: !wide })
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: !wide })
  const where = wide ? "computadora" : "teléfono"
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('songIdBySongbook', JSON.stringify({ [${JSON.stringify(sb.id)}]: 5 }))`)
  await page.goto(`${ORIGIN}/cantar`)
  await page.waitFor("document.querySelector('.reader-slide article')", 30000)
  await sleep(800)
  check(await shown(page) === 5, `${where}: abre en el último himno abierto (5)`)

  // From Buscar: the hymn chosen is the one shown.
  const fromSearch = async (word, nth) => {
    await toPage(page, "Buscar", "/search")
    await page.evaluate(`(() => { const i = document.querySelector('[data-guia=buscar-campo] input'); i.focus(); i.value = ${JSON.stringify(word)}; i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
    await page.waitFor(`[...document.querySelectorAll('.song-row button')].filter(b => b.offsetParent && /\\d/.test(b.innerText)).length > ${nth}`, 15000)
    const n = await page.evaluate(`(() => { const b = [...document.querySelectorAll('.song-row button')].filter(b => b.offsetParent && /\\d/.test(b.innerText))[${nth}]; b.click(); return Number(b.innerText.match(/\\d+/)[0]) })()`)
    await sleep(300)
    if (wide)
      await clickText(page, "button", "Cantar")
    await page.waitFor("location.pathname === '/cantar'", 10000)
    await sleep(1200)
    const s = await shown(page)
    check(s === n, `${where}: «${word}» en Buscar, el himno ${n} se abre en el lector (${s})`)
  }
  await fromSearch("gracia", 0)

  const goNum = async (n) => {
    await key(page, "g", "KeyG")
    await page.waitFor("document.querySelector('#go-to-hymn-input')", 5000)
    await page.evaluate("document.querySelector('#go-to-hymn-input').focus()")
    await page.send("Input.insertText", { text: String(n) })
    await key(page, "Enter", "Enter", 13)
    await sleep(1000)
  }
  await goNum(40)
  check(await shown(page) === 40, `${where}: «Ir al himno» 40`)
  await page.evaluate("document.activeElement?.blur()")
  await right(page)
  await sleep(800)
  check(await shown(page) === 41, `${where}: → pasa al 41`)
  await fromSearch("cristo", 2)

  // Another songbook in Ajustes, and back: each keeps its last hymn.
  const last = await shown(page)
  const pick = async (b) => {
    await toPage(page, "Ajustes", "/settings")
    await page.evaluate(`[...document.querySelectorAll('[data-guia=ajustes-himnario] [role=radio]')][${books.indexOf(b)}].click()`)
    await sleep(3000)
    await toPage(page, "Cantar", "/cantar")
  }
  await pick(other)
  await goNum(7)
  check(await shown(page) === 7, `${where}: en ${other.name}, «Ir al himno» 7`)
  await pick(sb)
  let s = await shown(page)
  check(s === last, `${where}: de vuelta en ${sb.name}, su último himno (${last}: ${s})`)
  await pick(other)
  s = await shown(page)
  check(s === 7, `${where}: y en ${other.name}, el suyo (7: ${s})`)
}

// The first time, no songbook chosen yet: «Ir al himno» (the bottom bar's
// #, on the home page, which has no picker over it) says so in the same
// sheet and offers the songbooks; what was typed stays, and it goes on.
// The "new version" card (only in the Android app): shown by hand here, on a
// phone. The text has the card's width; the answers go under it.
async function apkCard(page) {
  await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true })
  await page.goto(`${ORIGIN}/`)
  await page.waitFor("!!document.querySelector('[data-v-app]')?.__vue_app__", 15000)
  await sleep(600)
  await page.evaluate(`document.querySelector('[data-v-app]').__vue_app__.config.globalProperties.$nuxt.payload.state['$sapk-update'] = { version: '1.2.0', versionCode: 4 }`)
  await page.waitFor("document.querySelector('[data-apk-update]')", 5000)
  await sleep(500)
  const card = await page.evaluate(`(() => { const c = document.querySelector('[data-apk-update]'); const r = c.getBoundingClientRect(); const text = c.querySelector('.text-muted').getBoundingClientRect(); const btns = [...c.querySelectorAll('button')].map(b => b.getBoundingClientRect()); return { w: Math.round(r.width), textW: Math.round(text.width), lines: Math.round(text.height / parseFloat(getComputedStyle(c.querySelector('.text-muted')).lineHeight)), below: btns.every(b => b.top >= text.bottom), inside: r.right <= innerWidth && r.left >= 0 } })()`)
  check(card.below && card.inside, `aviso de versión nueva: los botones debajo del texto, dentro de la pantalla (${card.w} px)`)
  check(card.textW > card.w * 0.6 && card.lines <= 3, `y el texto con el ancho de la tarjeta (${card.textW} px, ${card.lines} líneas)`)
  await shot(page, "aviso-apk")
}

async function firstRun(page, sb) {
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true })
  await page.evaluate("localStorage.clear()")
  await page.goto(`${ORIGIN}/`)
  await page.waitFor("document.querySelector('[data-guia=ir-al-himno]')", 15000)
  await sleep(800)
  await page.evaluate("document.querySelector('[data-guia=ir-al-himno]').click()")
  await page.waitFor("document.querySelector('[data-go-to-songbook] button')", 10000)
  const sheet = await page.evaluate(`(() => { const d = document.querySelector('[role=dialog]'); return { text: d.innerText, focused: document.activeElement?.closest('[data-go-to-songbook]') ? 'himnario' : document.activeElement?.id, error: !!d.querySelector('.text-error'), books: d.querySelectorAll('[data-go-to-songbook] button').length } })()`)
  check(sheet.text.includes("Primero elige tu himnario") && sheet.books === books.length && !sheet.error, `primera vez, «Ir al himno» pide elegir el himnario ahí mismo (${sheet.books}), sin marcarlo como error`)
  check(sheet.focused === "himnario", "y el foco va al primer himnario, no al número (el teclado los taparía)")
  await page.evaluate("document.querySelector('#go-to-hymn-input').focus()")
  await page.send("Input.insertText", { text: "12" })
  await sleep(300)
  check(!await page.evaluate("!!document.querySelector('[role=dialog] .text-error')"), "escribir un número antes no da error")
  await shot(page, "ir-al-himno-sin-himnario")
  await page.evaluate(`[...document.querySelectorAll('[data-go-to-songbook] button')][${books.indexOf(sb)}].click()`)
  await page.waitFor("!document.querySelector('[data-go-to-songbook]') && /\\d/.test(document.querySelector('[role=dialog] .bg-muted')?.innerText ?? '')", 20000)
  const preview = await page.evaluate("document.querySelector('[role=dialog] .bg-muted').innerText.replace(/\\s+/g, ' ')")
  check(preview.startsWith("12"), `elegido ${sb.name}, el 12 que ya estaba escrito muestra su título («${preview}»)`)
  await key(page, "Enter", "Enter", 13)
  await page.waitFor("location.pathname === '/cantar'", 10000)
  await sleep(1200)
  check(await shown(page) === 12, "e «Ir» abre el himno 12")
}

let books = []
try {
  for (let i = 0; i < 40 && !serverReady; i++) await sleep(250)
  for (let i = 0; i < 40; i++) {
    if (await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.ok).catch(() => false))
      break
    await sleep(250)
  }
  const manifest = await fetch(`${ORIGIN}/songs/manifest.json`).then(r => r.json())
  books = manifest.songbooks ?? manifest
  const sb = books.find(s => s.id.includes("nogales")) ?? books[0]
  const other = books.find(b => b.id !== sb.id)
  const page = await newPage(`${ORIGIN}/`)
  await firstRun(page, sb)
  await run(page, 390, sb, other)
  await run(page, 1440, sb, other)
  await apkCard(page)
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
