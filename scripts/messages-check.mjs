// Messages over the screen, in a real Chrome: in the order of both pages,
// each under its element; in the live console one is written, shown over
// the slide, on the console and on the projector window, leaves after its
// time, comes by itself with the element it is hung on, is taken off with X,
// a countdown counts down, and the black screen hides it.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:messages

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, openMessages, today } from "./lib/check-env.mjs"

const PORT = 3240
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

const PROFILE = "/tmp/pwa-chrome-validation-messages"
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
    messages: [
      { id: "m1", kind: "notice", title: "Hoy", text: "Estudio bíblico a las 19:00", position: "bottom-start", size: "m", font: "theme", animation: "slide", duration: 3 },
      { id: "m2", kind: "congrats", title: "¡Feliz cumpleaños!", text: "Hermana Marta", position: "center", size: "l", font: "literata", animation: "bounce", duration: 0, trigger: { itemId: "b", delay: 0 } },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)

  // Editor: the list, the count on the element, a new message.
  await page.goto(`${ORIGIN}/culto`)
  await page.waitFor("document.querySelectorAll('ol li[data-item-id]').length === 2", 20000)
  const tile = name => page.evaluate(`(() => { const t = [...document.querySelectorAll('[data-add-grid] [data-add-tile]')].find(t => t.innerText.trim().startsWith(${JSON.stringify(name)})); t?.click(); return !!t })()`)
  const stored = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].messages")
  const undo = async () => {
    await page.evaluate("[...document.querySelectorAll('[data-undo-toast] button')].filter(b => b.innerText.trim() === 'Deshacer').at(-1).click()")
    await sleep(500)
  }
  // In the order: a line under its element; without one, in «Mensajes».
  const line = (id, on = page) => on.evaluate(`(() => { const l = document.querySelector('[data-order-message="${id}"]'); return l && { note: l.querySelector('[data-message-note]')?.innerText.trim() ?? '', text: l.innerText, loose: !!l.closest('[data-loose-messages]'), item: l.closest('[data-item-id]')?.dataset.itemId ?? null, onAir: 'onAir' in l.dataset } })()`)
  const m2 = await line("m2")
  const m1 = await line("m1")
  check(m2?.item === "b" && m2.note === "al empezar" && m1?.loose && m1.note === "a mano", `en la edición, cada mensaje va bajo su elemento, o en «Mensajes» (${m2?.note} · ${m1?.note})`)
  await page.evaluate("document.querySelector('[data-order-message=m2] button').click()")
  await page.waitFor("document.querySelector('[role=dialog]')?.innerText.includes('Editar mensaje')", 5000)
  check(await page.evaluate("document.querySelector('[data-message-repeat]').innerText.includes('Una sola vez')"), "al tocarlo se edita, y por defecto sale una sola vez")
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  await page.evaluate("document.querySelector('[data-order-message=m2] [data-message-trash]').click()")
  await sleep(500)
  const without = (await stored()).map(m => m.id).join()
  await undo()
  check(without === "m1" && (await line("m2"))?.item === "b", "su papelera lo elimina, y «Deshacer» lo devuelve a su sitio")
  // «Añadir»: hung on what is chosen.
  await page.evaluate("document.querySelector('[data-item-id=b] [data-order-choose]').click()")
  await sleep(300)
  await key(page, "m", "KeyM")
  await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
  await sleep(300)
  await shot(page, "anadir-mensaje")
  await tile("Pedido de oración")
  await page.waitFor("document.querySelector('[role=dialog] .cmsg--prayer')", 5000)
  check(await page.evaluate("document.querySelector('[role=dialog]').innerText.includes('Al empezar:')"), "M elige un tipo y abre su editor, colgado del elemento elegido")
  await clickText(page, "Guardar", "[role=dialog]")
  await sleep(500)
  const three = await stored()
  check(three.length === 3 && three[2].kind === "prayer" && three[2].trigger?.itemId === "b" && !!await page.evaluate(`document.querySelector('[data-item-id=b] [data-order-message="${three[2].id}"]')?.innerText`), "y al guardarlo queda bajo él en el orden")
  await shot(page, "orden-mensajes")
  await undo()
  check((await stored()).length === 2, "«Deshacer» lo quita")
  await page.evaluate("document.querySelector('[data-item-id=a] .insert-line button').click()")
  await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
  check(await tile("Mensaje"), "el «+» entre elementos también ofrece «Mensaje»")
  await page.waitFor("document.querySelector('[role=dialog]')?.innerText.includes('Mensaje nuevo')", 5000)
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)

  // Live console and projector.
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor(`document.querySelector('#v-live')?.innerText.toUpperCase().includes('NOS ALEGRA')`, 20000)
  const proj = await newPage(`${ORIGIN}/projector`)
  await proj.waitFor(`document.querySelector('.projection-frame')`, 10000)
  await page.send("Page.bringToFront")
  await page.waitFor(`document.body.innerText.includes('Proyector conectado')`, 10000)
  check(!(await cmsg(page)), "sin mensajes al empezar")
  await key(page, "m", "KeyM")
  await page.waitFor(`document.querySelector('[role=dialog]')?.innerText.includes('Mensaje nuevo') && document.querySelector('[role=dialog] .cmsg')`, 5000)
  pass("el editor del mensaje muestra la vista previa sobre la pantalla")
  // Words written first stay when the kind is chosen (tapping «Aviso»,
  // already chosen, or another one).
  await page.evaluate(`(() => { const t = document.querySelector('[role=dialog] textarea'); t.value = 'Auto gris en la entrada'; t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await clickText(page, "Aviso", "[role=dialog]")
  await clickText(page, "Alerta", "[role=dialog]")
  await page.waitFor(`document.querySelector('[role=dialog] .cmsg--alert')`, 5000)
  check(await page.evaluate(`document.querySelector('[role=dialog] textarea').value === 'Auto gris en la entrada'`), "el texto escrito se queda al elegir el tipo")
  await page.waitFor(`[...document.querySelectorAll('[role=dialog] .cmsg')].at(-1)?.innerText.includes('Auto gris')`, 5000)
  check(await page.evaluate(`!!document.querySelector('[role=dialog] .cmsg--band-top .cmsg--alert')`), "la alerta va en una banda arriba, en su color")
  check(await page.evaluate("document.querySelector('[role=dialog]').innerText.includes('Lo muestro yo, desde la consola')"), "y en el vivo se puede colgar de un elemento")
  await shot(page, "mensaje-editor")
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Guardar').click()")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  check((await stored()).length === 3 && !(await cmsg(page)), "guardado sin mostrarlo: el culto tiene 3 mensajes")
  await page.evaluate("document.querySelector('[data-options-button]').click()")
  await page.waitFor("document.querySelector('[role=menuitem]')", 5000)
  check(!await page.evaluate("[...document.querySelectorAll('[role=menuitem]')].some(m => /mensaje/i.test(m.innerText))"), "«Opciones» del vivo ya no lleva «Mensajes»")
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await page.waitFor("!document.querySelector('[role=menu]')", 5000)
  await openMessages(page)
  await page.waitFor(`[...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.startsWith('Mostrar: Hoy'))`, 5000)
  await page.evaluate(`[...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.startsWith('Mostrar: Hoy')).click()`)
  await page.waitFor(`document.querySelector('.cmsg')`, 3000)
  check((await cmsg(page)).includes("Estudio bíblico"), `«Mostrar»: el aviso sale sobre la pantalla de la consola («${await cmsg(page)}»)`)
  await proj.waitFor(`document.querySelector('.cmsg')`, 3000)
  check((await cmsg(proj)).includes("Estudio bíblico"), "y en la ventana del proyector")
  await shot(page, "consola")
  check(await proj.evaluate(`!!document.querySelector('.projection-frame') && !!document.querySelector('.cmsg--bottom-start')`), "abajo a la izquierda, sin quitar la pantalla")
  await proj.send("Page.bringToFront")
  await sleep(800)
  await shot(proj, "mensaje-proyector")
  await page.send("Page.bringToFront")
  await page.waitFor(`!document.querySelector('.cmsg')`, 6000)
  // The projector window is in sight in a real room; a background tab gets
  // no animation frames, so its leave transition would never end.
  await proj.send("Page.bringToFront")
  await proj.waitFor(`!document.querySelector('.cmsg')`, 3000)
  await page.send("Page.bringToFront")
  pass("se quita sola a los 3 s, en la consola y en el proyector")

  await right(page)
  await proj.waitFor(`document.querySelector('.cmsg')?.innerText.includes('Hermana Marta')`, 5000)
  pass("al pasar al himno, aparece sola la felicitación colgada de él")
  await proj.send("Page.bringToFront")
  await sleep(900)
  await shot(proj, "felicitacion")
  await page.send("Page.bringToFront")
  await key(page, "x", "KeyX")
  await proj.send("Page.bringToFront")
  await proj.waitFor(`!document.querySelector('.cmsg')`, 3000)
  await page.send("Page.bringToFront")
  pass("X la quita")
  // Once in the service: it does not come again with its element, unless it says so.
  const left = () => key(page, "ArrowLeft", "ArrowLeft", 37)
  const said = await line("m2")
  await left()
  await right(page)
  await sleep(700)
  check(said.note === "ya salió" && !(await cmsg(page)), `al volver al himno no se repite, y el orden dice «${said.note}»`)
  await shot(page, "vivo-orden-mensajes")
  await page.evaluate("document.querySelector('[data-order-message=m2] button').click()")
  await page.waitFor("document.querySelector('.cmsg')?.innerText.includes('Hermana Marta')", 5000)
  const showing = await line("m2")
  const crosses = () => page.evaluate("(() => { const b = document.querySelector('[data-hide-message]'); const seen = e => !!e && e.getClientRects().length > 0; return [seen(b.querySelector('.iconify')), [...b.querySelectorAll('kbd')].some(seen)].join() })()")
  const wideCross = await crosses()
  await shot(page, "quitar-mensaje")
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(400)
  const narrowCross = await crosses()
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(400)
  check(wideCross === "true,false" && narrowCross === "true,false", `«Quitar mensaje» lleva una sola ✕, la suya, y su tecla va en la ayuda al pasar (${wideCross} · ${narrowCross})`)
  await page.evaluate("document.querySelector('[data-order-message=m2] button').click()")
  await page.waitFor("!document.querySelector('.cmsg')", 5000)
  check(showing.onAir && showing.note === "en pantalla", "tocarlo en el orden lo muestra, y tocarlo otra vez lo quita")
  // «Cada vez que se muestre».
  await page.evaluate("(() => { const c = JSON.parse(localStorage.getItem('cultos')); c[0].messages.find(m => m.id === 'm2').trigger.repeat = true; localStorage.setItem('cultos', JSON.stringify(c)) })()")
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('[data-order-message=m2]')?.innerText.includes('cada vez')", 20000)
  await left()
  await key(page, "x", "KeyX")
  await right(page)
  await page.waitFor("document.querySelector('.cmsg')?.innerText.includes('Hermana Marta')", 5000)
  pass("con «Cada vez», vuelve a salir")
  await page.evaluate("document.querySelector('[data-order-message=m2] [data-message-trash]').click()")
  await page.waitFor("!document.querySelector('.cmsg') && !document.querySelector('[data-order-message=m2]')", 5000)
  await undo()
  check((await line("m2"))?.note.startsWith("cada vez"), "su papelera lo quita de la pantalla y del culto, y se puede deshacer")
  await proj.send("Page.bringToFront")
  await proj.waitFor("!document.querySelector('.cmsg')", 3000)
  await page.send("Page.bringToFront")

  // M: write one now; a countdown counts down.
  await key(page, "m", "KeyM")
  await page.waitFor(`document.querySelector('[role=dialog]')?.innerText.includes('Mensaje nuevo')`, 5000)
  await clickText(page, "Cuenta regresiva", "[role=dialog]")
  await clickText(page, "Guardar y mostrar", "[role=dialog]")
  await proj.waitFor(`/[0-9]:[0-5][0-9]/.test(document.querySelector('.cmsg')?.innerText ?? '')`, 5000)
  const first = await cmsg(proj)
  await sleep(2200)
  const later = await cmsg(proj)
  check(first !== later && /4:5\d/.test(later), `M escribe uno y lo muestra: la cuenta regresiva baja («${first}» → «${later}»)`)
  await page.waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await key(page, "b", "KeyB")
  await proj.send("Page.bringToFront")
  await proj.waitFor(`!document.querySelector('.cmsg')`, 3000)
  await shot(proj, "negro")
  await page.send("Page.bringToFront")
  pass("pantalla en negro: el mensaje no se ve")
  await key(page, "b", "KeyB")
  await proj.waitFor(`document.querySelector('.cmsg')`, 3000)
  pass("al volver, sigue en pantalla")
  check((await page.evaluate(`JSON.parse(localStorage.getItem('cultos'))[0].messages.length`)) === 4, "el mensaje escrito en vivo queda guardado en el culto")

  // «Insertar»: what is typed can go over the screen, and «Mensaje» shows a prepared one or writes another.
  await key(page, "x", "KeyX")
  const slide = await page.evaluate("document.querySelector('#v-live').innerText")
  const order = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items.length")
  const wasOrder = await order()
  await key(page, "i", "KeyI")
  await page.waitFor("document.querySelector('[role=dialog] textarea')", 5000)
  await page.evaluate("document.querySelector('[role=dialog] textarea').focus()")
  await page.send("Input.insertText", { text: "Se cancela la merienda" })
  await page.waitFor("[...document.querySelectorAll('[role=dialog] [role=option]')].some(o => o.innerText.includes('Mensaje'))", 5000)
  await page.evaluate("[...document.querySelectorAll('[role=dialog] [role=option]')].find(o => o.innerText.includes('Mensaje')).click()")
  await sleep(300)
  await shot(page, "insertar-mensaje")
  check(await page.evaluate("!!document.querySelector('[data-insert-over]') && document.querySelector('[role=dialog] [data-cta]').innerText.trim() === 'Mostrar'"), "como mensaje, no pregunta dónde va y el botón dice «Mostrar»")
  await page.evaluate("document.querySelector('[role=dialog] [data-cta]').click()")
  await page.waitFor("!document.querySelector('[role=dialog]') && document.querySelector('.cmsg')?.innerText.includes('merienda')", 5000)
  await sleep(300)
  check(await order() === wasOrder && (await page.evaluate("document.querySelector('#v-live').innerText")).includes(slide.trim().split("\n")[0]) && (await stored()).length === 5, "lo escrito sale encima, sin tocar el orden, y queda guardado")
  await key(page, "i", "KeyI")
  await page.waitFor("document.querySelector('[data-insert-kind=message]')", 5000)
  await page.evaluate("document.querySelector('[data-insert-kind=message]').click()")
  await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
  await sleep(300)
  await shot(page, "insertar-mensaje-tipos")
  await tile("Estudio bíblico")
  await page.waitFor("!document.querySelector('[role=dialog]') && document.querySelector('.cmsg')?.innerText.includes('Estudio bíblico')", 5000)
  pass("«Mensaje» muestra uno ya preparado con un toque")
  await sleep(300)
  await key(page, "i", "KeyI")
  await page.waitFor("document.querySelector('[data-insert-kind=message]')", 5000)
  await page.evaluate("document.querySelector('[data-insert-kind=message]').click()")
  await page.waitFor("document.querySelector('[data-add-grid] [data-add-tile]')", 5000)
  await tile("Alerta")
  await page.waitFor("document.querySelector('[role=dialog] .cmsg--alert') && document.querySelector('[role=dialog]').innerText.includes('Guardar y mostrar')", 5000)
  pass("o abre el editor en el tipo elegido")

  // As Back or a link does, without loading the page again.
  const toEditor = () => page.evaluate("document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/culto').then(() => true)")
  // To the editor and back: the service goes on, and what is projected stays, but not a message.
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  await sleep(300)
  if (!await line("m1").then(l => l.onAir))
    await page.evaluate("document.querySelector('[data-order-message=m1] button').click()")
  await proj.send("Page.bringToFront")
  await proj.waitFor("document.querySelector('.cmsg')?.innerText.includes('Estudio bíblico')", 5000)
  await page.send("Page.bringToFront")
  // On its second slide, to see that it comes back to that one.
  await page.evaluate("document.activeElement.blur?.()")
  await page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }))")
  await page.waitFor("document.querySelector('[data-on-air-title]')?.innerText.includes('Diapositiva 2 de')", 5000)
  const before = await page.evaluate("document.querySelector('[data-on-air-title]')?.innerText ?? document.querySelector('#v-live').innerText")
  const way = await page.evaluate("(() => ({ tile: document.querySelector('#v-live .moment-tile').innerText.trim(), air: /al aire/i.test(document.querySelector('#v-live').innerText), button: !!document.querySelector('header [data-edit-service]') }))()")
  await page.evaluate("document.querySelector('[data-options-button]').click()")
  await page.waitFor("document.querySelector('[role=menuitem][data-end-service]')", 5000)
  check(!way.button && !await page.evaluate("[...document.querySelectorAll('[role=menuitem]')].some(i => /editar/i.test(i.innerText))"), "el vivo no ofrece «Editar el culto», ni en la barra ni en «Opciones»")
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
  await page.waitFor("!document.querySelector('[role=menuitem]')", 5000)
  await page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'E', code: 'KeyE', shiftKey: true, bubbles: true }))")
  await sleep(400)
  check(await page.evaluate("location.pathname === '/culto/vivo'"), "ni con ⇧E")
  await shot(page, "vivo-volver")
  await toEditor()
  await page.waitFor("location.pathname === '/culto' && document.querySelector('[data-guia=culto-iniciar]')?.innerText.includes('Volver al culto en vivo')", 10000)
  await sleep(500)
  await shot(page, "edicion-en-vivo")
  check(!await page.evaluate("!!document.querySelector('[data-live-tag]')"), "la edición ofrece «Volver al culto en vivo», sin otra etiqueta que lo repita")
  await page.evaluate("document.querySelector('[data-item-id=b] [data-order-choose]').click()")
  await sleep(400)
  const heads = [way.tile, await page.evaluate("document.querySelector('[data-screen-manager] header .moment-tile')?.innerText.trim()")]
  await page.evaluate("document.querySelector('[data-item-id=a] [data-order-choose]').click()")
  await sleep(400)
  check(heads.join() === "12,12" && !way.air && await page.evaluate("!!document.querySelector('[data-screen-manager] header .moment-tile .iconify')"), `sobre la diapositiva, el icono y el nombre, igual en las dos páginas (${heads})`)
  await shot(page, "edicion-icono")
  await proj.send("Page.bringToFront")
  await proj.waitFor("!document.querySelector('.cmsg')", 2000)
  check(await proj.evaluate("document.querySelector('.projection-frame')?.innerText.includes('nombre de Dios') ?? false"), "el proyector sigue con su diapositiva, y sin el mensaje")
  await page.send("Page.bringToFront")
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  await page.evaluate("document.querySelector('[data-guia=culto-iniciar]').click()")
  await page.waitFor("location.pathname === '/culto/vivo' && document.querySelector('[data-on-air-title]')", 10000)
  await sleep(500)
  const after = await page.evaluate("document.querySelector('[data-on-air-title]')?.innerText")
  check(after === before, `y se vuelve donde estaba (${after.replace(/\s+/g, " ")})`)
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await sleep(400)
  await toEditor()
  await page.waitFor("location.pathname === '/culto' && document.querySelector('[data-culto-start]')", 10000)
  await sleep(600)
  // On a phone a message has no trash: a finger slides it to the left, as an element.
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
  await sleep(300)
  const touch = (type, x, y) => page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
  const lines = root => page.evaluate(`[...document.querySelectorAll('${root} [data-order-message]')].map(e => e.dataset.orderMessage).join()`)
  const slideLine = async (root, id, by) => {
    const p = await page.evaluate(`(() => { const e = document.querySelector('${root} [data-order-message="${id}"]'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width * 0.85, y: r.top + r.height / 2 } })()`)
    await touch("touchStart", p.x, p.y)
    for (let n = 1; n <= 8; n++) await touch("touchMove", p.x - by * n / 8, p.y)
    await touch("touchEnd")
    await sleep(400)
  }
  const undoLast = () => page.evaluate("[...document.querySelectorAll('button')].filter(b => b.innerText.trim() === 'Deshacer').at(-1).click()")
  const swipes = async (root, where) => {
    const all = await lines(root)
    const id = all.split(",").at(-1)
    check(all && await page.evaluate(`!document.querySelector('${root} [data-message-trash]') && !/desliza un/i.test(document.querySelector('${root}').innerText)`), `${where}, los mensajes no llevan papelera, ni hay un texto que lo explique`)
    await slideLine(root, id, 70)
    await shot(page, `mensaje-deslizar-${where.includes("vivo") ? "vivo" : "edicion"}`)
    const button = `document.querySelector('${root} [data-order-message="${id}"]').parentElement.parentElement.querySelector('[data-order-remove]')`
    check(await lines(root) === all && await page.evaluate(`${button}.parentElement.offsetWidth`) === 88, "deslizar uno un poco deja a la vista «Quitar»")
    await page.evaluate(`${button}.click()`)
    await sleep(400)
    const one = await lines(root)
    await undoLast()
    await sleep(500)
    check(one === all.split(",").slice(0, -1).join() && await lines(root) === all, "al tocarlo se elimina, y «Deshacer» lo devuelve")
    await slideLine(root, id, 260)
    check(await lines(root) === one && !await page.evaluate("!!document.querySelector('[data-message-dialog]')"), "y deslizarlo del todo lo elimina de una vez")
    await undoLast()
    await sleep(500)
    check(await lines(root) === all, "y también se deshace")
  }
  await swipes(".c-order", "en la edición")
  await page.waitFor("document.querySelector('[data-culto-start] [data-guia=culto-iniciar]')", 5000)
  await sleep(400)
  await page.evaluate("document.querySelector('[data-culto-start] [data-guia=culto-iniciar]').click()")
  await page.waitFor("location.pathname === '/culto/vivo' && document.querySelector('[data-order-open]')", 10000)
  await sleep(500)
  await page.evaluate("document.querySelector('[data-order-open]').click()")
  await page.waitFor("document.querySelector('[role=dialog] [data-order-message]')", 5000)
  await sleep(800)
  await swipes("[role=dialog]", "en el vivo")
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
