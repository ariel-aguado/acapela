// SúperBiblia's lectern («el atril», pnpm pwa:check:atril, after pnpm
// generate, with SúperBiblia running: SUPERBIBLIA_ORIGIN, by default its dev
// server at http://[::1]:3001). Acapela as in production (static build,
// the room relay behind /sala) and SúperBiblia, each in a tab of a headless
// Chrome. Before the service, from the editor, the lectern pairs and ties
// its screens (by hand and with «Sugerir»), with Acapela closed; then live:
// its anchors move the console, with precedence; «Anterior», «Tomar el
// control», «Enviar ahora», the slides of a PDF as small pictures, the
// relay refusing other elements and other keys, «Código nuevo», and the
// bar on a phone. Then the audience slides («La cara del auditorio»):
// written in SúperBiblia from the sermon, exported as a .zip with a
// picture, opened here in «Sermón» (again: replaced), and tied to the
// preacher's screens with no one choosing. SHOTS=<folder> keeps screenshots.
import { spawn } from "node:child_process"
import { createReadStream, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer, request } from "node:http"
import os from "node:os"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome } from "./lib/check-env.mjs"

const SHOTS = process.env.SHOTS
const PORT = 3310
const ACAPELA = `http://localhost:${PORT}`
const SB = (process.env.SUPERBIBLIA_ORIGIN ?? "http://[::1]:3001").replace(/\/+$/, "")
const PUBLIC = path.resolve(".output/public")
const RELAY_PORT = PORT + 5
const relayProcess = spawn(process.execPath, ["relay/server.mjs"], { env: { ...process.env, PORT: String(RELAY_PORT) }, stdio: "ignore" })
process.on("exit", () => relayProcess.kill())
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".webp": "image/webp" }

let failures = 0
const pass = m => console.log(`✓ ${m}`)
const fail = (m) => { failures++; console.log(`✗ ${m}`) }
const check = (ok, m) => ok ? pass(m) : fail(m)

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
  const urlPath = decodeURIComponent(new URL(req.url, ACAPELA).pathname)
  let file = path.join(PUBLIC, urlPath)
  if (urlPath.endsWith("/"))
    file = path.join(file, "index.html")
  if (!await stat(file).then(s => s.isFile()).catch(() => false)) {
    if (path.extname(urlPath))
      return res.writeHead(404).end()
    file = path.join(PUBLIC, "200.html")
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" })
  createReadStream(file).pipe(res)
}).listen(PORT)

const PROFILE = path.join(os.tmpdir(), "pwa-chrome-validation-atril")
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome(["--window-size=1280,900", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT + 1}`, "--remote-allow-origins=*", "about:blank"])

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data)
    if (msg.method === "Runtime.exceptionThrown")
      console.log("  [page]", (msg.params.exceptionDetails?.exception?.description ?? "").slice(0, 300))
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
    }
  })
  await new Promise(r => ws.addEventListener("open", r, { once: true }))
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id
    pending.set(msgId, { resolve, reject })
    ws.send(JSON.stringify({ id: msgId, method, params }))
  })
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const waitFor = async (expression, ms = 30000) => {
    const end = Date.now() + ms
    while (Date.now() < end) {
      const v = await evaluate(expression).catch(() => null)
      if (v)
        return v
      await sleep(250)
    }
    throw new Error(`timeout esperando: ${expression}`)
  }
  const goto = async (url) => {
    await send("Page.bringToFront")
    await send("Page.navigate", { url })
    await sleep(600)
    await waitFor("document.readyState === 'complete'", 120000)
  }
  await send("Page.enable")
  await send("Runtime.enable")
  return { send, evaluate, waitFor, goto }
}
async function newPage(url, width = 1440, height = 900) {
  const ctx = await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.json())
  const browser = await connect(ctx.webSocketDebuggerUrl).catch(() => null)
  void browser
  const target = await fetch(`http://localhost:${PORT + 1}/json/new?about:blank`, { method: "PUT" }).then(r => r.json())
  const page = await connect(target.webSocketDebuggerUrl)
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
  await page.goto(url)
  return page
}
async function shot(page, name) {
  if (!SHOTS)
    return
  await page.send("Page.bringToFront")
  await sleep(300)
  const s = await page.send("Page.captureScreenshot", { format: "png" })
  writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(s.data, "base64"))
}
async function key(page, k, code, vk) {
  await page.send("Page.bringToFront")
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk })
  await sleep(500)
}
const right = p => key(p, "ArrowRight", "ArrowRight", 39)
const left = p => key(p, "ArrowLeft", "ArrowLeft", 37)
const live = p => p.evaluate("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ')")

try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.ok).catch(() => false))
      break
    await sleep(250)
  }
  const songs = await fetch(`${ACAPELA}/songs/manifest.json`).then(r => r.json())
  const sb = (songs.songbooks ?? songs)[0]
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  const culto = {
    id: "atril",
    title: "Culto del atril",
    date: today,
    time: "10:00",
    updatedAt: 1000,
    sections: [{ id: "ser", moment: "sermon", title: "Sermón" }],
    items: [
      { id: "h", kind: "hymn", songbookId: sb.id, songId: 12 },
      { id: "w", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "FUERA-DEL-SERMON", body: "", reference: "" },
      { id: "md", kind: "markdown", title: "El nuevo nacimiento", sectionId: "ser", markdown: "# DIAPO-UNO\n\nJuan 3:1-8\n\n---\n\n# DIAPO-DOS\n\nLo que no basta\n\n---\n\n# DIAPO-TRES\n\nDe agua y del Espíritu" },
      // A slide brought from a PDF: its picture stays on this computer.
      { id: "pdf", kind: "slides", title: "Mapa de Judea", sectionId: "ser", pages: ["pdf-1"] },
    ],
  }
  // ------------------------------------------------------------ Acapela
  const pc = await newPage(`${ACAPELA}/`)
  await pc.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'atril'); localStorage.setItem('superbibliaOrigin', ${JSON.stringify(SB)}); localStorage.setItem('cultoTheme', JSON.stringify({ churchName: 'Iglesia de Prueba', background: { kind: 'acapela' }, accent: '#ffffff', font: 'inter' }))`)
  await pc.evaluate(`(async () => {
    const canvas = new OffscreenCanvas(1280, 720)
    const g = canvas.getContext("2d")
    g.fillStyle = "#2d6a4f"; g.fillRect(0, 0, 1280, 720)
    g.fillStyle = "#fff"; g.font = "120px sans-serif"; g.fillText("MAPA", 420, 400)
    const blob = await canvas.convertToBlob({ type: "image/png" })
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open("acapela-media", 1); r.onupgradeneeded = () => r.result.createObjectStore("media", { keyPath: "id" }); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
    await new Promise((resolve, reject) => { const tx = db.transaction("media", "readwrite"); tx.objectStore("media").put({ id: "pdf-1", blob, name: "mapa", createdAt: Date.now() }); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error) })
    db.close()
  })()`)

  // Before the service, from the editor.
  await pc.goto(`${ACAPELA}/culto`)
  await pc.waitFor("document.querySelector('[data-guia=culto-menu]')", 30000)
  await pc.evaluate("document.querySelector('[data-guia=culto-menu]').click()")
  await pc.waitFor("[...document.querySelectorAll('[role=menuitem]')].some(i => i.innerText.includes('Conectar con SúperBiblia'))", 10000)
  await pc.evaluate("[...document.querySelectorAll('[role=menuitem]')].find(i => i.innerText.includes('Conectar con SúperBiblia')).click()")
  const link = await pc.waitFor("document.querySelector('[data-atril-qr]')?.getAttribute('data-atril-link')", 20000)
  check(link.startsWith(`${SB}/atril?sala=`) && link.includes("relay=") && /#k=\S{16,}$/.test(link), `el editor del culto ofrece «Conectar con SúperBiblia»: QR con la sala, el servidor y la clave tras el «#»`)
  check(await pc.evaluate("document.querySelector('[role=dialog]').innerText.includes('4 diapositivas') && !!document.querySelector('[data-atril-before]') && !document.querySelector('[data-atril-pause]')"), "cuenta las 4 diapositivas de la sección «Sermón» y explica que pasan al iniciar el culto")
  await shot(pc, "1-acapela-dialogo")
  const code = /sala=([A-Z2-9]{6})/.exec(link)[1]
  const key32 = /#k=(\S+)$/.exec(link)[1]

  // ------------------------------------------------------------ SúperBiblia
  const sbp = await newPage(`${SB}/`, 1280, 800)
  const sermon = {
    id: "s-atril",
    title: "El nuevo nacimiento",
    template: "expositiva",
    passage: { bookId: 43, chapter: 3, verses: [1, 2, 3, 4, 5, 6, 7, 8] },
    tags: [],
    context: {},
    introduction: { gancho: "Un maestro de Israel llega de noche a ver a Jesús." },
    conclusion: { resumen: "¿Has nacido otra vez?" },
    observations: "",
    subject: "",
    theme: "",
    proposition: "Hay que nacer otra vez",
    propositionKind: null,
    transition: "",
    keyword: "",
    divisions: [
      { id: "d1", title: "Lo que no basta", verses: [1, 2], statement: "La religión no basta.", explanation: "", illustration: "", application: "", notes: [], references: [] },
      { id: "d2", title: "De agua y del Espíritu", verses: [5], statement: "Dios hace la obra.", explanation: "", illustration: "", application: "", notes: [], references: [] },
    ],
    checks: [],
    reviewedStages: [],
    propositionAtDivisions: null,
    createdAt: 1,
    updatedAt: 1,
  }
  await sbp.evaluate(`localStorage.setItem('superbible:sermons', ${JSON.stringify(JSON.stringify([sermon]))})`)
  await sbp.goto(link)
  await sbp.waitFor("document.querySelector('[data-atril-summary]')?.innerText.includes('4 diapositivas')", 30000)
  pass("SúperBiblia abre el enlace y recibe, descifradas, las 4 diapositivas del sermón")
  check(await sbp.evaluate("!location.hash && !location.search"), "la clave sale de la barra de direcciones")
  await shot(sbp, "2-superbiblia-atril")
  await pc.waitFor("document.querySelector('[data-atril-status]')?.innerText.includes('SúperBiblia conectado')", 30000)
  pass("el editor dice «SúperBiblia conectado»")
  // Acapela closed until the service.
  await pc.goto("about:blank")

  // Fuera del sermón: el relay no lo acepta.
  const out = await fetch(`http://127.0.0.1:${RELAY_PORT}/sala/${code}/atril`, { method: "POST", headers: { "authorization": `Bearer ${key32}`, "content-type": "application/json" }, body: JSON.stringify({ cmd: "show", itemId: "w", key: "0" }) })
  check(out.status === 409, "el relay rechaza pedir un elemento fuera de la sección «Sermón» (409)")
  const wrong = await fetch(`http://127.0.0.1:${RELAY_PORT}/sala/${code}/atril`, { method: "POST", headers: { "authorization": `Bearer ${"x".repeat(32)}`, "content-type": "application/json" }, body: JSON.stringify({ cmd: "show", itemId: "md", key: "0" }) })
  check(wrong.status === 403, "y una clave que no es la del atril (403)")

  // ------------------------------------------------------------ presentar
  await sbp.goto(`${SB}/sermones/s-atril?modo=predicar&presentar=1`)
  await sbp.waitFor("document.querySelector('.sp-root [data-acapela-button]')", 60000)
  pass("la presentación muestra «Acapela» en la barra")
  await sbp.evaluate("document.querySelector('[aria-label=Pantallas]').click()")
  await sbp.waitFor("document.querySelectorAll('[data-acapela-anchor]').length > 3", 15000)
  const slideCount = await sbp.evaluate("document.querySelectorAll('[data-acapela-anchor]').length")
  pass(`el gestor muestra «Elegir diapositiva» en las ${slideCount} pantallas`)
  async function anchor(i, label) {
    await sbp.evaluate(`document.querySelectorAll('[data-acapela-anchor]')[${i}].click()`)
    await sbp.waitFor("document.querySelector('[data-acapela-picker] .sp-pick')", 10000)
    await sbp.evaluate(`[...document.querySelectorAll('[data-acapela-picker] .sp-pick')].find(b => b.innerText.includes(${JSON.stringify(label)})).click()`)
    await sleep(300)
  }
  check(await sbp.evaluate("JSON.parse(localStorage.getItem('superbible:acapela-atril-state')).state.items.length === 2"), "las diapositivas quedan guardadas en SúperBiblia: se eligen con Acapela cerrado")
  // «Sugerir», and undo it.
  await sbp.evaluate("document.querySelector('[data-acapela-suggest]').click()")
  const suggested = await sbp.waitFor("document.querySelector('[data-acapela-suggest-note]')?.innerText", 5000)
  const tied = await sbp.evaluate("[...document.querySelectorAll('[data-acapela-anchor]')].map(b => b.innerText.trim())")
  check(/3 diapositivas sugeridas/.test(suggested) && tied.some(t => t.startsWith("D2")) && tied.some(t => t.startsWith("D3")), `«Sugerir diapositivas» propone por el texto: ${tied.filter(t => /^D\d/.test(t)).join(", ")}`)
  await shot(sbp, "3a-superbiblia-sugerir")
  await sbp.evaluate("[...document.querySelectorAll('.sp-overview-bar button')].find(b => b.innerText.trim() === 'Deshacer').click()")
  await sleep(300)
  check(await sbp.evaluate("![...document.querySelectorAll('[data-acapela-anchor]')].some(b => /^D\\d/.test(b.innerText.trim()))"), "«Deshacer» quita lo sugerido")
  await sbp.evaluate("document.querySelectorAll('[data-acapela-anchor]')[0].click()")
  await sbp.waitFor("document.querySelector('[data-acapela-picker] .sp-pick')", 10000)
  check(await sbp.evaluate("document.querySelector('[data-acapela-picker] img.sp-pick-img')?.src.startsWith('data:image/')"), "la diapositiva del PDF llega como miniatura")
  await sbp.evaluate("document.querySelector('[data-acapela-picker] .sp-picker-head button').click()")
  await sleep(200)
  await anchor(0, "DIAPO-UNO")
  await sbp.evaluate("document.querySelectorAll('[data-acapela-anchor]')[2].click()")
  await sbp.waitFor("document.querySelector('[data-acapela-picker] .sp-pick')", 10000)
  await shot(sbp, "3-superbiblia-elegir")
  await sbp.evaluate(`[...document.querySelectorAll('[data-acapela-picker] .sp-pick')].find(b => b.innerText.includes('DIAPO-DOS')).click()`)
  await sleep(300)
  await anchor(slideCount - 1, "DIAPO-TRES")
  check(await sbp.evaluate("document.querySelectorAll('[data-acapela-anchor]')[1].innerText.includes('Sigue D1')"), "una pantalla sin ancla dice qué diapositiva sigue (Sigue D1)")
  await shot(sbp, "4-superbiblia-gestor")
  await sbp.evaluate("[...document.querySelectorAll('.sp-overview-bar button')].find(b => b.innerText.includes('Cerrar')).click()")
  await sleep(400)

  // ------------------------------------------------------------ live
  await pc.goto(`${ACAPELA}/culto/vivo`)
  await pc.waitFor("document.querySelector('[data-atril-button] .rounded-full')", 40000)
  pass("al iniciar el culto, la consola vuelve a emparejar el mismo código y ve a SúperBiblia")
  await sbp.waitFor("JSON.parse(localStorage.getItem('superbible:acapela-atril-state'))?.state.items[0].screens.length === 3", 20000)
  pass("y le publica las diapositivas ya medidas (nunca a medias)")

  check(!(await live(pc)).includes("El nuevo nacimiento"), "elegir diapositivas no mueve Acapela")
  // Primer movimiento: la pantalla 2 sigue al ancla de la 1 → D1.
  await right(sbp)
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ').includes('El nuevo nacimiento · Pantalla 1 de 3')", 10000)
  pass("«Siguiente» en SúperBiblia pone DIAPO-UNO al aire en Acapela")
  await right(sbp)
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ').includes('El nuevo nacimiento · Pantalla 2 de 3')", 10000)
  pass("al llegar a la pantalla con ancla, DIAPO-DOS")
  // El operador se va a otra parte del culto.
  await pc.evaluate("[...document.querySelectorAll('[data-order-item=\"w\"] button, [data-order-item=\"w\"]')].find(Boolean)?.click()")
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ').includes('FUERA-DEL-SERMON')", 10000)
  pass("el operador pasa a otro elemento (fuera del sermón)")
  for (let i = 2; i < slideCount - 1; i++)
    await right(sbp)
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ').includes('El nuevo nacimiento · Pantalla 3 de 3')", 10000)
  pass("el orador tiene precedencia: su ancla lleva Acapela de vuelta al sermón (DIAPO-TRES)")
  await shot(pc, "5-acapela-al-aire")
  await left(sbp)
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ').includes('El nuevo nacimiento · Pantalla 2 de 3')", 10000)
  pass("«Anterior» en SúperBiblia vuelve Acapela a la diapositiva del ancla vigente (DIAPO-DOS)")

  // Tomar el control.
  await pc.evaluate("document.querySelector('[data-atril-button]').click()")
  await pc.waitFor("document.querySelector('[data-atril-pause]')", 10000)
  await pc.evaluate("document.querySelector('[data-atril-pause]').click()")
  await sleep(800)
  await right(sbp)
  await sleep(1500)
  check((await live(pc)).includes("Pantalla 2 de 3"), "con «Tomar el control», SúperBiblia no pasa las diapositivas")
  await sbp.evaluate("document.querySelector('[data-acapela-button]').click()")
  await sbp.waitFor("document.querySelector('[data-acapela-panel]')?.innerText.includes('tomó el control')", 10000)
  pass("la presentación avisa que el operador tomó el control")
  await shot(sbp, "6-superbiblia-panel")
  await pc.evaluate("document.querySelector('[data-atril-pause]').click()")
  await sleep(800)
  await sbp.evaluate("[...document.querySelectorAll('[data-acapela-panel] button')].find(b => b.innerText.includes('Enviar ahora')).click()")
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').replace(/\\s+/g, ' ').includes('El nuevo nacimiento · Pantalla 3 de 3')", 10000)
  pass("devuelto el control, «Enviar ahora» pone la diapositiva vigente (DIAPO-TRES)")

  // Código nuevo: el atril queda desconectado.
  await pc.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.includes('Código nuevo')).click()")
  await sbp.waitFor("document.querySelector('[data-acapela-panel]')?.innerText.includes('otro código')", 15000)
  pass("«Código nuevo» en Acapela desconecta a SúperBiblia")

  // Teléfono: la barra sigue en una fila.
  await sbp.evaluate("[...document.querySelectorAll('[data-acapela-panel] button')].find(b => b.innerText.trim() === 'Cerrar')?.click()")
  await sbp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(1200)
  check(await sbp.evaluate("(() => { const b = document.querySelector('.sp-bar'); const r = [...b.querySelectorAll('button')].map(x => x.getBoundingClientRect()).filter(x => x.width > 0); return r.every(x => x.right <= innerWidth + 1 && x.left >= -1) && Math.max(...r.map(x => x.top + x.height / 2)) - Math.min(...r.map(x => x.top + x.height / 2)) < 3 })()"), "en el teléfono (390 px) la barra cabe en una fila (Acapela, dentro de Ajustes)")
  await shot(sbp, "7-superbiblia-telefono")
  // The preaching mode says it, and opens the presentation.
  await sbp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sbp.goto(`${SB}/sermones/s-atril?modo=predicar`)
  const line = await sbp.waitFor("document.querySelector('[data-acapela-workshop]')?.innerText", 20000)
  check(/3 elegidas a mano/.test(line), `el modo predicación lo dice: «${line.replace(/\\s+/g, " ").trim()}»`)
  await shot(sbp, "8-superbiblia-predicacion")
  // Respaldo: las anclas quedan en los ajustes del sermón.
  check(await sbp.evaluate("Object.keys(JSON.parse(localStorage.getItem('superbible:presentation-overrides'))['s-atril'].acapela).length === 3"), "las 3 anclas quedan guardadas con el sermón (van al respaldo)")

  // ------------------------------------------------------------ audience
  // The preacher writes the audience slides in SúperBiblia, exports them,
  // and Acapela opens them in «Sermón»: each one knows its screen.
  await sbp.evaluate("document.querySelector('[data-acapela-workshop]').click()")
  await sbp.waitFor("document.querySelector('[data-audience-editor]')", 30000)
  pass("«Diapositivas para el auditorio» abre «Pantallas › Auditorio»")
  await sbp.evaluate("document.querySelector('[data-audience-draft]').click()")
  const drafted = await sbp.waitFor("document.querySelector('[data-audience-status]')?.innerText.match(/(\\d+) diapositivas armadas/)?.[1]", 5000)
  const rail = await sbp.evaluate("[...document.querySelectorAll('[data-audience-screen]')].map(b => b.innerText.replace(/\\s+/g, ' ').trim())")
  check(drafted === "6" && rail.filter(t => /D\d · /.test(t)).length === 6, `«Empezar desde el sermón» arma 6 diapositivas, cada una con su pantalla: ${rail.join(" | ")}`)
  await sbp.evaluate("document.querySelector('[data-audience-screen=\"proposition\"]').click()")
  await sbp.waitFor("document.querySelector('[data-audience-preview]')?.innerText.includes('Hay que nacer otra vez')", 5000)
  pass("la vista muestra la diapositiva de la pantalla elegida (la proposición, como cita)")
  // «Ajustes», un solo botón arriba de la vista, abre un panel al lado; la
  // vista queda a la vista, y Escape lo cierra (no al editor).
  {
    const corner = await sbp.evaluate("document.querySelectorAll('.ae-view-head [data-audience-settings=view]').length === 1")
    await sbp.evaluate("document.querySelector('[data-audience-settings=view]').click()")
    await sbp.waitFor("document.querySelector('[data-audience-settings-panel] [data-audience-layout]')", 5000)
    const layout = await sbp.evaluate(`(() => {
      const panel = document.querySelector('[data-audience-settings-panel]').getBoundingClientRect()
      const view = document.querySelector('[data-audience-preview]').getBoundingClientRect()
      const text = document.querySelector('.ae-text').getBoundingClientRect()
      return { apart: view.right <= panel.left + 1, overText: Math.abs(panel.left - text.left) < 2 && Math.abs(panel.width - text.width) < 2, focus: document.activeElement?.id === 'ae-h-settings', inView: !document.querySelector('.ae-view [data-audience-layout]') }
    })()`)
    await sbp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
    await sbp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
    await sleep(200)
    const closed = await sbp.evaluate("!document.querySelector('[data-audience-settings-panel]') && !!document.querySelector('[data-audience-editor]')")
    await sbp.evaluate("document.querySelector('[data-audience-settings=view]').click()")
    const reopened = await sbp.waitFor("!!document.querySelector('[data-audience-settings-panel]') && document.querySelector('[data-audience-settings=view]').getAttribute('aria-expanded') === 'true'", 5000)
    check(corner && layout.apart && layout.overText && layout.focus && layout.inView && closed && reopened, `«Ajustes», solo arriba de la vista, abre el panel al lado del texto, la vista sigue a la vista, y Escape lo cierra ${JSON.stringify({ single: corner, ...layout, closed, reopened })}`)
    await shot(sbp, "8b-superbiblia-ajustes")
  }
  check(await sbp.evaluate("document.querySelector('[data-audience-screen-select]').value === 'proposition'"), "«Va con la diapositiva del orador» muestra la que corresponde")
  // Con el cursor en el texto, un toque real en otra pantalla de la tira
  // la elige a ella (antes quedaba la anterior: el foco leía el cursor viejo).
  {
    await sbp.evaluate("(() => { const t = document.querySelector('[data-audience-text]'); t.focus(); const i = t.value.indexOf('Hay que nacer'); t.setSelectionRange(i, i) })()")
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"reading\"]').scrollIntoView({ block: 'nearest', inline: 'nearest' })")
    const at = await sbp.evaluate("(() => { const q = document.querySelector('[data-audience-screen=\"reading\"]').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } })()")
    await sbp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: at.x, y: at.y, button: "left", clickCount: 1 })
    await sbp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: at.x, y: at.y, button: "left", clickCount: 1 })
    await sleep(500)
    check(await sbp.evaluate("(() => { const t = document.querySelector('[data-audience-text]'); const before = t.value.slice(0, t.selectionStart); return document.querySelector('.ae-pair.ae-on')?.dataset.audienceScreen === 'reading' && /atril: Lectura[^]*$/.test(before) && !/atril: Proposición/.test(before.slice(before.lastIndexOf('atril: Lectura'))) && !!document.querySelector('[data-audience-band]') })()"), "tocar una pantalla en la tira la elige a ella y lleva el cursor (y la franja) a su diapositiva")
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"proposition\"]').click()")
    await sleep(300)
  }
  // La barra: Orador | Auditorio es un interruptor; «Agregar», un botón
  // dividido (lo demás en su menú); la tira, con miniaturas.
  {
    check(await sbp.evaluate("document.querySelectorAll('.ae-rail .ae-thumb .as-slide').length === 6 && !document.querySelector('[data-audience-editor] [data-face-orador]')"), "la tira muestra cada diapositiva en miniatura, y no hay salto a la vista del orador")
    await sbp.evaluate("document.querySelector('[data-audience-add-menu]').click()")
    await sleep(300)
    const items = await sbp.evaluate("[...document.querySelectorAll('.ae-menu [role=menuitem]')].map(b => b.querySelector('b').innerText)")
    const focused = await sbp.evaluate("document.activeElement?.getAttribute('role') === 'menuitem' && document.querySelector('[data-audience-add-menu]').getAttribute('aria-expanded') === 'true'")
    await shot(sbp, "9-superbiblia-agregar")
    await sbp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 })
    const second = await sbp.evaluate("document.activeElement?.hasAttribute('data-audience-add-image')")
    await sbp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
    await sleep(200)
    check(items.join(" | ") === "Nueva diapositiva | Imagen en esta diapositiva | Cita bíblica | Completar desde el sermón" && focused && second && await sbp.evaluate("!document.querySelector('.ae-menu') && document.activeElement?.hasAttribute('data-audience-add-menu')"), `el menú de «Agregar» ofrece ${items.join(", ")}; se recorre con las flechas y Escape lo cierra`)
    await sbp.evaluate("document.querySelector('[data-audience-add-menu]').click()")
    await sleep(200)
    await sbp.evaluate("document.querySelector('[data-audience-complete]').click()")
    await sleep(200)
    check(await sbp.evaluate("!document.querySelector('.ae-menu') && /ya tienen su diapositiva del auditorio/.test(document.querySelector('[data-audience-status]').innerText)"), "«Completar desde el sermón» desde el menú: no hay nada que agregar")
    // La tira muestra cada pantalla del orador tal como se ve, con la
    // diapositiva del auditorio que va con ella en la esquina.
    const strip = await sbp.evaluate(`(() => {
      const item = k => document.querySelector('[data-audience-screen="' + k + '"]')
      const prop = item('proposition')
      return {
        screens: document.querySelectorAll('.ae-rail .ae-pair .st').length === document.querySelectorAll('.ae-rail .ae-pair').length,
        prop: prop.querySelector('.st').innerText.includes('Hay que nacer otra vez') && !!prop.querySelector('.ae-thumb .as-slide'),
        inset: (() => { const s = prop.querySelector('.st').getBoundingClientRect(), t = prop.querySelector('.ae-thumb').getBoundingClientRect(); return t.right <= s.right && t.bottom <= s.bottom && t.width < s.width / 2 })(),
        noPeek: !document.querySelector('[data-audience-speaker]'),
      }
    })()`)
    await shot(sbp, "9d-superbiblia-tira-del-orador")
    const heads = await sbp.evaluate(`(() => {
      const t = k => document.querySelector('[data-audience-head="' + k + '"]')
      const tops = ['rail', 'view', 'text'].map(k => Math.round(t(k).getBoundingClientRect().top))
      return {
        titles: ['rail', 'view', 'text'].map(k => t(k).querySelector('h2').innerText.trim()).join(' | '),
        rail: document.querySelector('[data-audience-count="rail"]').innerText.trim(),
        aligned: Math.max(...tops) - Math.min(...tops) <= 1,
        slides: document.querySelectorAll('.ae-rail .ae-pair').length + '/' + document.querySelectorAll('.ae-rail .ae-thumb').length,
      }
    })()`)
    const [nScreens, nOwn] = heads.slides.split('/')
    check(heads.titles === "La predicación | Vista | Texto" && heads.rail === nScreens && nOwn === "6" && heads.aligned, `las tres partes tienen su título a la misma altura, y la tira cuenta las ${nScreens} pantallas de la predicación, ${nOwn} con la del auditorio ${JSON.stringify(heads)}`)
    check(Object.values(strip).every(Boolean), `la tira muestra cada pantalla del orador, con su diapositiva del auditorio en la esquina ${JSON.stringify(strip)}`)
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"proposition\"]').click()")
    await sleep(300)
  }
  // «Cita bíblica»: se busca y va donde está el cursor, como cita (la de una
  // división); varias, como lectura. Y las dos guías ajustan las columnas.
  {
    await sbp.evaluate("document.querySelector('[data-audience-text]').focus()")
    await sleep(300)
    await sbp.evaluate("(() => { const t = document.querySelector('[data-audience-text]'); const i = t.value.indexOf('Hay que nacer otra vez') + 'Hay que nacer otra vez'.length; t.setSelectionRange(i, i) })()")
    await sbp.evaluate("document.querySelector('[data-audience-verse]').click()")
    await sbp.waitFor("document.activeElement?.hasAttribute('data-audience-verse-input')", 5000)
    await sbp.send("Input.insertText", { text: "jn 3 16" })
    await sbp.waitFor("document.querySelector('[data-audience-verse-preview]')?.innerText.includes('de tal manera')", 20000)
    await shot(sbp, "9b-superbiblia-cita-biblica")
    await sbp.evaluate("document.querySelector('[data-audience-verse-insert]').click()")
    await sleep(400)
    check(await sbp.evaluate("/> Hay que nacer otra vez\\n\\n> Porque de tal manera amó Dios[^\\n]*\\n\\nJuan 3:16 \\(RVR1960\\)\\n/.test(document.querySelector('[data-audience-text]').value) && !document.querySelector('[data-audience-verse-picker]')"), "«Cita bíblica» busca «jn 3 16» y la inserta donde está el cursor, como cita con su referencia")
    await sbp.evaluate("document.querySelector('[data-audience-verse]').click()")
    await sbp.waitFor("document.activeElement?.hasAttribute('data-audience-verse-input')", 5000)
    await sbp.send("Input.insertText", { text: "Romanos 8:28-30" })
    await sbp.waitFor("document.querySelector('[data-audience-verse-preview]')?.innerText.includes('30')", 20000)
    check(await sbp.evaluate("document.querySelector('.avp-kind [aria-pressed=true]').innerText.trim() === 'Lectura'"), "varios versículos se proponen como lectura (versículos numerados)")
    await sbp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })
    await sleep(300)
    check(await sbp.evaluate("!document.querySelector('[data-audience-verse-picker]') && !!document.querySelector('[data-audience-editor]')"), "Escape cierra la cita bíblica, no el editor")
    const widths = () => sbp.evaluate("['.ae-rail', '.ae-text'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().width))")
    const [rail0, text0] = await widths()
    const hs = await sbp.evaluate("[...document.querySelectorAll('[data-resize-handle]')].map(h => { const r = h.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })")
    const drag = async (h, dx) => {
      await sbp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: h.x, y: h.y, button: "left", clickCount: 1 })
      await sbp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: h.x + dx / 2, y: h.y, button: "left" })
      await sbp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: h.x + dx, y: h.y, button: "left" })
      await sbp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: h.x + dx, y: h.y, button: "left", clickCount: 1 })
      await sleep(300)
    }
    await drag(hs[0], 80)
    const [rail1, textMid] = await widths()
    const h2 = await sbp.evaluate("(() => { const r = document.querySelectorAll('[data-resize-handle]')[1].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()")
    await drag(h2, 50)
    const [, text1] = await widths()
    const saved = await sbp.evaluate("JSON.parse(localStorage.getItem('superbible:presentation-settings'))")
    check(rail1 === rail0 + 80 && text1 === textMid - 50 && saved.audienceStrip === rail1 && saved.audienceText === text1, `las dos guías ajustan la tira (${rail0}→${rail1}) y el texto (${textMid}→${text1}), y quedan en los ajustes (van al respaldo)`)
    await sbp.evaluate("document.querySelectorAll('[data-resize-handle]').forEach(h => h.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))")
    await sleep(300)
    const [rail2, text2] = await widths()
    check(rail2 === rail0 && text2 === text0, "doble clic en las guías las vuelve a su lugar")
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"proposition\"]').click()")
    await sleep(300)
  }
  // «Título»: en una diapositiva de texto con título, arriba a la izquierda o
  // junto al texto (heading:), y la vista lo dibuja.
  {
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"div.d1.h\"]').click()")
    await sbp.waitFor("document.querySelector('[data-audience-heading=top]')", 5000)
    await sbp.evaluate("document.querySelector('[data-audience-heading=top]').click()")
    await sleep(300)
    const top = await sbp.evaluate("/atril: División 1\\nheading: top/.test(document.querySelector('[data-audience-text]').value) && document.querySelector('[data-audience-preview]').dataset.heading === 'top' && document.querySelector('[data-audience-heading=top]').getAttribute('aria-checked') === 'true'")
    await sbp.evaluate("document.querySelector('[data-audience-heading=middle]').click()")
    await sleep(300)
    const middle = await sbp.evaluate("/heading: middle/.test(document.querySelector('[data-audience-text]').value) && getComputedStyle(document.querySelector('[data-audience-preview]')).justifyContent === 'center'")
    await shot(sbp, "9c-superbiblia-titulo")
    await sbp.evaluate("document.querySelector('[data-audience-heading=top]').click()")
    await sleep(300)
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"proposition\"]').click()")
    await sleep(300)
    const none = await sbp.evaluate("!document.querySelector('[data-audience-heading]')")
    check(top && middle && none, "«Título» pone el título arriba a la izquierda o junto al texto (heading:), y no aparece donde no hay título (la cita)")
  }
  // «Letras»: fuente, color y tamaño de cada línea, para toda la
  // presentación (arriba, en la primera) o solo para una diapositiva.
  {
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"div.d1.h\"]').click()")
    await sbp.waitFor("document.querySelector('[data-audience-letters]')", 5000)
    await sbp.evaluate("document.querySelector('[data-letters-line=eyebrow]').click()")
    // Una línea que la diapositiva no tiene se marca, y se avisa.
    const absentOk = await sbp.evaluate(`(() => {
      const has = !!document.querySelector('[data-audience-preview] [data-line=eyebrow]')
      const marked = document.querySelector('[data-letters-line=eyebrow]').hasAttribute('data-absent')
      const note = !!document.querySelector('[data-letters-absent]')
      return has ? !marked && !note : marked && note
    })()`)
    check(absentOk, "«Letras» marca y avisa cuando la diapositiva no tiene la línea elegida")
    await sbp.evaluate("document.querySelector('[data-audience-preview] [data-line=title]').click()")
    await sleep(200)
    const picked = await sbp.evaluate("document.querySelector('[data-letters-line=title]').getAttribute('aria-checked') === 'true' && document.querySelector('[data-audience-preview] [data-line=title]').hasAttribute('data-picked')")
    for (const sel of ["[data-letters-font=literata]", "[data-letters-color=gold]", "[data-letters-size=l]"]) {
      await sbp.evaluate(`document.querySelector('${sel}').click()`)
      await sleep(250)
    }
    const deckWide = await sbp.evaluate(`(() => {
      const t = document.querySelector('[data-audience-text]').value
      const title = getComputedStyle(document.querySelector('[data-audience-preview] [data-line=title]'))
      const cover = document.querySelector('.ae-rail .ae-thumb [data-line=title]')
      return /deck-style-title: literata gold l/.test(t) && t.indexOf('deck-style-title') < t.indexOf('atril: División 1')
        && title.fontFamily.includes('Literata') && title.zoom === '1.3' && title.color === 'rgb(232, 196, 106)'
        && !!cover && getComputedStyle(cover).fontFamily.includes('Literata')
    })()`)
    await sbp.evaluate("document.querySelector('[data-letters-scope=slide]').click()")
    await sbp.evaluate("document.querySelector('[data-letters-size=xl]').click()")
    await sleep(300)
    const own = await sbp.evaluate(`(() => {
      const t = document.querySelector('[data-audience-text]').value
      return /atril: División 1[\\s\\S]*?style-title: xl/.test(t) && !/deck-style-title: literata gold xl/.test(t)
        && getComputedStyle(document.querySelector('[data-audience-preview] [data-line=title]')).zoom === '1.65'
        && !!document.querySelector('[data-audience-screen="div.d1.h"] .ae-own-letters')
    })()`)
    await shot(sbp, "9e-superbiblia-letras")
    check(picked && deckWide && own, `«Letras»: el título se elige tocándolo, Literata dorada grande para toda la presentación, y Enorme solo en «I · Lo que no basta» (picked ${picked}, todas ${deckWide}, propia ${own})`)
    await sbp.evaluate("document.querySelector('[data-audience-screen=\"proposition\"]').click()")
    await sleep(300)
  }
  check(await sbp.evaluate("document.querySelector('[data-audience-preview]').dataset.background === 'palabra-lampara' && document.querySelector('[data-audience-text]').value.includes('background: libro-abierto')"), "el borrador propone fondos de la galería de Acapela, por su nombre (la lámpara para la proposición)")
  await sbp.evaluate("document.querySelector('[data-audience-gallery=background] [data-audience-gallery-toggle]').click()")
  await sbp.waitFor("document.querySelectorAll('[data-audience-gallery-item]').length > 20", 5000)
  const firstGroup = await sbp.evaluate("document.querySelector('.ag-group').innerText")
  await shot(sbp, "9a-superbiblia-galeria")
  await sbp.evaluate("document.querySelector('[data-audience-gallery-item=\"vela\"]').click()")
  await sbp.waitFor("document.querySelector('[data-audience-preview]').dataset.background === 'oracion-vela'", 5000)
  check(firstGroup === "Para la predicación y la lectura" && await sbp.evaluate("/atril: Proposición\\nbackground: vela/.test(document.querySelector('[data-audience-text]').value) && getComputedStyle(document.querySelector('[data-audience-preview]')).backgroundImage.includes('oracion-vela.webp')"), "elegir en la galería (primero los de la predicación) escribe solo el nombre y la vista lo dibuja")
  await sbp.evaluate("document.querySelector('[data-audience-gallery=background] [data-audience-gallery-toggle]').click()")
  await sleep(200)
  await sbp.evaluate("document.querySelector('[data-audience-gallery-item=\"\"]').click()")
  await sbp.waitFor("!/atril: Proposición\\nbackground:/.test(document.querySelector('[data-audience-text]').value)", 5000)
  pass("«El de la iglesia» quita el fondo propio")
  await shot(sbp, "9-superbiblia-auditorio")
  const picture = path.join(os.tmpdir(), "atril-foto.png")
  writeFileSync(picture, Buffer.from((await sbp.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 320, height: 180, scale: 1 } })).data, "base64"))
  const files = async (page, selector, list) => {
    const { root } = await page.send("DOM.getDocument", { depth: -1, pierce: true })
    const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector })
    await page.send("DOM.setFileInputFiles", { nodeId, files: list })
  }
  await files(sbp, "[data-audience-editor] input[type=file]", [picture])
  await sbp.waitFor("document.querySelector('[data-audience-text]').value.includes('](media:')", 10000)
  pass("«Agregar imagen» la guarda en este dispositivo y la nombra en el texto (media:)")
  const downloads = path.join(os.tmpdir(), "atril-descargas")
  rmSync(downloads, { recursive: true, force: true })
  mkdirSync(downloads)
  await sbp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloads })
  await sleep(800)
  await sbp.evaluate("document.querySelector('[data-audience-export]').click()")
  let zipName = ""
  for (let i = 0; i < 40 && !zipName; i++) {
    await sleep(250)
    zipName = readdirSync(downloads).find(f => f.endsWith(".zip")) ?? ""
  }
  check(zipName === "El nuevo nacimiento.zip", `«Exportar a Acapela» da un .zip con el texto y su imagen («${zipName}»)`)
  await shot(sbp, "10-superbiblia-exportar")
  await sbp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(1000)
  check(await sbp.evaluate("[...document.querySelectorAll('[data-audience-editor] button, [data-audience-editor] select, [data-audience-status]')].filter(x => !x.closest('.ae-rail')).map(x => x.getBoundingClientRect()).filter(x => x.width > 0).every(x => x.left >= -1 && x.right <= innerWidth + 1)"), "en el teléfono (390 px) el editor cabe a lo ancho (vista o texto, y la barra abajo)")
  check(await sbp.evaluate("(() => { const p = document.querySelector('[data-audience-settings-panel]')?.getBoundingClientRect(); const v = document.querySelector('[data-audience-preview]')?.getBoundingClientRect(); return !!p && !!v && v.height > 0 && v.bottom <= p.top + 1 })()"), "en el teléfono, los ajustes van en una hoja abajo y la vista queda arriba, a la vista")
  await shot(sbp, "10b-superbiblia-auditorio-telefono")
  await sbp.evaluate("document.querySelector('[data-audience-tab=text]').click()")
  await sleep(400)
  await shot(sbp, "10c-superbiblia-auditorio-texto")

  {
    const T = "document.querySelector('[data-audience-text]')"
    const saved = await sbp.evaluate(`${T}.value`)
    const setText = v => sbp.evaluate(`(() => { const t = ${T}; t.value = ${JSON.stringify(v)}; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
    const tab = async (k) => { await sbp.evaluate(`document.querySelector('[data-audience-tab=${k}]').click()`); await sleep(400) }
    const menu = async (name) => {
      await sbp.evaluate("[...document.querySelectorAll('[data-audience-add-menu]')].find(x => x.getBoundingClientRect().width > 0)?.click()")
      await sleep(400)
      return sbp.evaluate(`(() => { const b = [...document.querySelectorAll('.ae-menu [role=menuitem]')].find(x => x.textContent.includes('${name}')); b?.click(); return !!b })()`)
    }
    const state = () => sbp.evaluate(`(() => { const t = ${T}; const i = t.selectionStart; return { i, before: t.value.slice(Math.max(0, i - 30), i), after: t.value.slice(i, i + 30), shown: t.clientHeight, top: t.scrollTop, focus: document.activeElement === t } })()`)
    // Nueva diapositiva desde Vista
    await tab("view")
    const okMenu = await menu("Nueva diapositiva")
    await sleep(500)
    const n = await state()
    console.log("PHONE new", okMenu, JSON.stringify(n))
    check(okMenu && n.shown > 0 && n.before.endsWith("\n## "), "TEL: nueva diapositiva deja el cursor después de «## »")
    // Cita desde Vista, con el cursor en medio de una diapositiva
    await setText(saved); await sleep(300)
    await tab("text")
    const mark = "Hay que nacer otra vez"
    const at = saved.indexOf(mark) + mark.length
    await sbp.evaluate(`(() => { const t = ${T}; t.focus(); t.setSelectionRange(${at}, ${at}); t.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); t.blur() })()`)
    await sleep(300)
    await tab("view")
    const okCite = await menu("Cita bíblica")
    await sleep(500)
    const c = await state()
    console.log("PHONE cite", okCite, at, JSON.stringify(c), await sbp.evaluate("!!document.querySelector('[data-audience-verse-picker]')"))
    check(saved.includes(mark) && okCite && c.i === at && c.shown > 0, "TEL: «Cita bíblica» conserva el cursor")
    await shot(sbp, "10d-tel-cita")
    await sbp.evaluate("document.querySelector('[data-audience-verse-picker]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    await sleep(300)
    // Vista → Texto a mano: sigue yendo a la diapositiva elegida
    await setText(saved); await sleep(300)
    await tab("view"); await tab("text")
    const m = await state()
    console.log("PHONE manual", JSON.stringify(m))
    check(m.shown > 0, "TEL: pasar a Texto a mano muestra el texto")
  }
  await sbp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(400)
  await sbp.evaluate("document.querySelector('[data-audience-editor] [aria-label=Cerrar]').click()")
  await sbp.waitFor("!document.querySelector('.sp-root') && document.querySelector('[data-acapela-workshop]')", 10000)
  check(await sbp.evaluate("!location.search.includes('presentar')"), "cerrar el editor vuelve al modo predicación, sin abrir la presentación del orador")

  // Acapela opens it: in «Sermón», and the same sermon again replaces it.
  await pc.goto(`${ACAPELA}/culto`)
  await pc.waitFor("document.querySelector('[data-guia=culto-menu]')", 30000)
  const importSelector = "input[type=file][accept*='.md'][accept*='pdf']"
  await files(pc, importSelector, [path.join(downloads, zipName)])
  const ours = "JSON.parse(localStorage.getItem('cultos')).find(c => c.id === 'atril').items.filter(i => i.kind === 'markdown' && i.markdown.includes('sermon: s-atril'))"
  await pc.waitFor(`${ours}.length === 1`, 15000)
  check(await pc.evaluate(`${ours}[0].sectionId === 'ser' && ${ours}[0].markdown.includes('](media:') && ${ours}[0].markdown.includes('atril: Proposición') && ${ours}[0].markdown.includes('background: libro-abierto')`), "Acapela lo abre en la sección «Sermón», con su imagen, los fondos de la galería por nombre y la pantalla de cada diapositiva")
  await shot(pc, "11-acapela-importado")
  await files(pc, importSelector, [path.join(downloads, zipName)])
  await pc.waitFor("document.body.innerText.includes('Se reemplazaron las diapositivas')", 15000)
  check(await pc.evaluate(`${ours}.length === 1`), "abrirlo otra vez reemplaza las de ese sermón (con «Deshacer»), no las duplica")

  // Live: the anchors come from the text, with no one choosing.
  await pc.goto(`${ACAPELA}/culto/vivo`)
  await pc.waitFor("document.querySelector('[data-atril-button]')", 30000)
  await pc.evaluate("document.querySelector('[data-atril-button]').click()")
  const link2 = await pc.waitFor("document.querySelector('[data-atril-qr]')?.getAttribute('data-atril-link')", 20000)
  await pc.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await sbp.goto(link2)
  await sbp.waitFor("document.querySelector('[data-atril-summary]')", 30000)
  await sbp.evaluate("(() => { const all = JSON.parse(localStorage.getItem('superbible:presentation-overrides')); delete all['s-atril'].acapela; localStorage.setItem('superbible:presentation-overrides', JSON.stringify(all)) })()")
  await sbp.waitFor("JSON.parse(localStorage.getItem('superbible:acapela-atril-state'))?.state.items.some(i => i.sermon === 's-atril' && i.screens.some(s => s.anchor === 'Proposición'))", 20000)
  pass("la consola publica al atril la pantalla de cada diapositiva (anchor) y el sermón")
  await sbp.goto(`${SB}/sermones/s-atril?modo=predicar&presentar=1`)
  await sbp.waitFor("document.querySelector('.sp-root [data-acapela-button]')", 60000)
  await sbp.evaluate("document.querySelector('[aria-label=Pantallas]').click()")
  await sbp.waitFor("document.querySelectorAll('[data-acapela-anchor]').length > 3", 15000)
  const auto = await sbp.evaluate("[...document.querySelectorAll('[data-acapela-anchor]')].map(b => b.innerText.trim())")
  check(auto.filter(t => /^D\d/.test(t)).length === 6, `sin elegir nada, 6 pantallas ya tienen su diapositiva: ${auto.join(" | ")}`)
  await shot(sbp, "12-superbiblia-anclas-solas")
  await sbp.evaluate("[...document.querySelectorAll('.sp-overview-bar button')].find(b => b.innerText.includes('Cerrar')).click()")
  await sleep(400)
  for (let i = 0; i < 3; i++)
    await right(sbp)
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').includes('Hay que nacer otra vez')", 10000)
  pass("al llegar a la proposición, Acapela proyecta la diapositiva que escribió el predicador")
  await right(sbp)
  await pc.waitFor("(document.getElementById('v-live')?.parentElement?.innerText ?? '').includes('Lo que no basta')", 10000)
  check(await pc.evaluate("!!document.getElementById('v-live')?.parentElement?.querySelector('.page--heading-top .page-title')"), "y en la división, Acapela pone el título arriba a la izquierda, como lo eligió (heading: top)")
  const projected = await pc.evaluate("(() => { const t = document.getElementById('v-live')?.parentElement?.querySelector('.page--heading-top .page-title'); if (!t) return ''; const c = getComputedStyle(t); return [c.fontFamily.includes('Literata'), c.zoom, c.color].join(' ') })()")
  check(projected === "true 1.65 rgb(232, 196, 106)", `y la proyecta con sus letras: Literata, dorada y enorme (${projected})`)
}
catch (err) {
  fail(err.message)
}
finally {
  chrome.kill()
  relayProcess.kill()
  server.close()
  await sleep(1000)
  rmSync(PROFILE, { recursive: true, force: true })
  rmSync(path.join(os.tmpdir(), "atril-descargas"), { recursive: true, force: true })
  rmSync(path.join(os.tmpdir(), "atril-foto.png"), { force: true })
  console.log(failures ? `\n${failures} falla(s)` : "\nTodo bien")
  process.exit(failures ? 1 : 0)
}
