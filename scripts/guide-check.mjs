// The guided tours (driver.js, app/composables/use-guide.ts) in a real
// Chrome: each section's tour shows up by itself the first time, with the
// steps that apply to the screen (phone or computer); «Saltar» and Esc mark
// it seen and it does not come back; ?guia=<id> (the Guía) repeats it;
// leaving the page closes it without marking it seen; while it is on, the
// live console's keys do not move the screens behind it.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// Run: pnpm pwa:check:guide

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3250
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

const PROFILE = "/tmp/pwa-chrome-validation-guide"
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


const popover = page => page.evaluate(`(() => {
  const p = document.querySelector('.driver-popover.acapela-guide')
  if (!p || getComputedStyle(p).display === 'none') return null
  return { title: p.querySelector('.driver-popover-title')?.innerText ?? '', progress: p.querySelector('.driver-popover-progress-text')?.innerText ?? '' }
})()`)
const seen = page => page.evaluate(`JSON.parse(localStorage.getItem('guideSeen') || '[]')`)
// The bubble shows up halfway through the highlight's move; driver.js
// takes keys once the move is over (400 ms).
async function waitPopover(page, title) {
  await page.waitFor(`document.querySelector('.driver-popover.acapela-guide .driver-popover-title')?.innerText === ${JSON.stringify(title)}`, 20000)
  await sleep(600)
}
const closed = page => page.waitFor(`!document.querySelector('.driver-popover')`, 5000).then(() => true).catch(() => false)
const clickPopover = (page, cls) => page.evaluate(`document.querySelector('.driver-popover.acapela-guide .${cls}')?.click()`)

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
  const page = await newPage(`${ORIGIN}/`)
  // Headless Chrome has the tours off (so the other checks see the pages);
  // guideAuto turns them on here.
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('guideAuto', '1')`)

  // ---------------------------------------------------------------- phone
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await page.goto(`${ORIGIN}/cantar`)
  await waitPopover(page, "El himno")
  let p = await popover(page)
  check(p.progress === "1 de 5", `teléfono: el recorrido de la lectura arranca solo, con los 5 pasos del teléfono (${p.progress})`)
  await clickPopover(page, "driver-popover-next-btn")
  await waitPopover(page, "Ir al himno")
  const target = await page.evaluate(`document.querySelector('.driver-active-element')?.closest('nav') ? 'barra' : document.querySelector('.driver-active-element')?.tagName`)
  check(target === "barra", `«Ir al himno» señala el botón central de la barra de abajo (${target})`)
  await clickPopover(page, "driver-popover-close-btn")
  check(await closed(page), "«Saltar» cierra el recorrido")
  check((await seen(page)).includes("cantar"), "y lo da por visto")
  await page.goto(`${ORIGIN}/cantar`)
  await sleep(2500)
  check(!(await popover(page)), "al volver a la lectura no aparece otra vez")

  // Settings, with the Guía in it (phone: no Bibles, no Culto tours).
  await page.goto(`${ORIGIN}/settings`)
  await waitPopover(page, "Tu himnario")
  p = await popover(page)
  check(p.progress === "1 de 4", `Ajustes en el teléfono: 4 pasos, sin las Biblias (${p.progress})`)
  await key(page, "Escape", "Escape", 27)
  check(await closed(page) && (await seen(page)).includes("ajustes"), "Esc lo cierra y lo da por visto")
  await page.goto(`${ORIGIN}/guia`)
  await page.waitFor("document.querySelectorAll('[data-guide-tour]').length > 0", 15000)
  const phoneTours = await page.evaluate(`[...document.querySelectorAll('[data-guide-tour]')].map(b => b.dataset.guideTour).join(',')`)
  check(phoneTours === "cantar,buscar,favoritos,ajustes,culto", `la Guía en el teléfono: el himnario y preparar el culto, que también se dirige desde el teléfono (${phoneTours})`)

  // ---------------------------------------------------------------- computer
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await page.goto(`${ORIGIN}/guia`)
  await page.waitFor("document.querySelector('[data-guide-tour=culto]')", 15000)
  pass("la Guía en la computadora tiene el del culto")
  // Repeat the reading's tour from the Guía.
  await page.evaluate(`document.querySelector('[data-guide-tour=cantar]').click()`)
  await waitPopover(page, "El himno")
  p = await popover(page)
  check(p.progress === "1 de 7", `«Cómo cantar» desde la Guía: los 7 pasos de la computadora (${p.progress})`)
  const url = await page.evaluate("location.pathname + location.search")
  check(url === "/cantar", `?guia= sale de la dirección (${url})`)
  // ← → move the tour, not the hymn behind it.
  const hymnBefore = await page.evaluate(`localStorage.getItem('songIdBySongbook')`)
  await right(page)
  await waitPopover(page, "Todos los himnos a mano")
  await sleep(300)
  check(await page.evaluate(`localStorage.getItem('songIdBySongbook')`) === hymnBefore, "→ pasa al paso siguiente sin cambiar de himno")
  // Leaving the page closes it without marking it seen: «buscar» this time.
  await page.goto(`${ORIGIN}/search?guia=buscar`)
  await waitPopover(page, "Busca como lo recuerdes")
  await page.evaluate(`document.querySelector('a[href="/favorites"]').click()`)
  check(await closed(page), "al ir a otra página el recorrido se cierra")
  check(!(await seen(page)).includes("buscar"), "y no queda visto: aparecerá la próxima vez")

  // Culto, with a service with two screens.
  const culto = {
    id: "check",
    title: "Culto de prueba",
    date: today(),
    updatedAt: Date.now(),
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "e", kind: "screen", layout: "quote", eyebrow: "Santa Cena", title: "«Haced esto en memoria de mí».", body: "", reference: "1 Corintios 11:24" },
    ],
  }
  await page.evaluate(`localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)
  await page.goto(`${ORIGIN}/culto`)
  await waitPopover(page, "Tu culto")
  p = await popover(page)
  check(p.progress === "1 de 8", `el editor del culto: sus 8 pasos (${p.progress})`)
  const titles = []
  for (let i = 0; i < 8; i++) {
    titles.push((await popover(page))?.title)
    await clickPopover(page, "driver-popover-next-btn")
    await sleep(700)
  }
  check(titles.at(-1) === "Más opciones" && !titles.includes(undefined), `recorre todos los pasos hasta «Listo» (${titles.join(" › ")})`)
  check(await closed(page) && (await seen(page)).includes("culto"), "«Listo» lo cierra y lo da por visto")

  // The live console: the tour holds the keys.
  await page.goto(`${ORIGIN}/culto/vivo`)
  await waitPopover(page, "Abre el proyector")
  const liveBefore = await liveLabel(page)
  await right(page)
  await waitPopover(page, "Lo que se proyecta")
  check(await liveLabel(page) === liveBefore, "consola en vivo: → mueve el recorrido, no la pantalla al aire")
  await key(page, "b", "KeyB", 66)
  check(await page.evaluate(`!document.querySelector('[role=radio][aria-checked=true]')?.innerText.includes('Negro')`), "y B no pone la pantalla en negro detrás")
  await key(page, "Escape", "Escape", 27)
  check(await closed(page), "Esc lo cierra")
  await right(page)
  check(await liveLabel(page) !== liveBefore, "después, → vuelve a pasar las pantallas")
  await shot(page, "vivo")

  // Both on a small phone: each step in sight, and saying what a finger does there.
  await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 2, mobile: true })
  for (const [tour, url, first, says] of [
    ["culto", "/culto", "Tu culto", ["usa el «+»", "Deslízalo hacia la izquierda", "busca en su texto"]],
    ["vivo", "/culto/vivo", "Abre el proyector", ["corrige este elemento", "deslízalo para eliminarlo", "busca en su texto", "una sola vez"]],
  ]) {
    await page.goto(`${ORIGIN}${url}?guia=${tour}`)
    await waitPopover(page, first)
    const steps = []
    for (let i = 0; i < 12; i++) {
      await sleep(500)
      const step = await page.evaluate("(() => { const e = document.querySelector('.driver-popover'); if (!e) return null; const r = e.getBoundingClientRect(); return { text: e.innerText, title: e.querySelector('.driver-popover-title').innerText, fits: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight } })()")
      if (!step)
        break
      steps.push(step)
      if (step.title === "El orden del culto")
        await shot(page, `telefono-${tour}-orden`)
      await clickPopover(page, "driver-popover-next-btn")
    }
    const all = steps.map(x => x.text).join(" ")
    const out = steps.filter(x => !x.fits).map(x => x.title), missing = says.filter(x => !all.includes(x))
    check(steps.length >= 6 && !out.length && !missing.length, `teléfono: los ${steps.length} pasos de «${tour}» caben y dicen lo de ahora (${JSON.stringify({ out, missing })})`)
  }
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
